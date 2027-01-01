import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Pencil, Trash2 } from 'lucide-react';

import { wenyan } from '@client/src/api';
import type { AnnouncementItem } from '@shared/api.interface';
import { normalizeTextInput, stripInvisibleChars, truncateGraphemes } from '@shared/text';
import { getApiErrorMessage } from '@/lib/api-error';
import { formatDateTime, scrollOnFocus } from '@/lib/wenyan';
import Panel from '@/components/wenyan/Panel';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import PrimaryButton from '@/components/wenyan/PrimaryButton';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

/** 与服务端 DTO 校验同数（决策 196）：标题 ≤60 字、正文 ≤2000 字 */
const TITLE_MAX = 60;
const BODY_MAX = 2000;

interface AdminAnnouncementsPanelProps {
  password: string;
}

function cleanTitle(value: string): string {
  return truncateGraphemes(stripInvisibleChars(normalizeTextInput(value)), TITLE_MAX);
}

function cleanBody(value: string): string {
  return truncateGraphemes(stripInvisibleChars(normalizeTextInput(value)), BODY_MAX);
}

/**
 * 后台「公告」tab（R8-10 / 决策 196–198）：发布 / 编辑 / 删除本班公告。
 *
 * - 顶部表单：标题（≤60）+ 正文（≤2000）+ 发布；任一为空或提交中 → 按钮禁用；
 * - 列表倒序：日期 · 标题 + 正文摘要（line-clamp-2）+「编辑」（原地变表单 → PATCH）/「删除」（就地二次确认 → DELETE）；
 * - 任何变更成功后 invalidate ['wenyan','announcements']：后台列表与学生端公告栏 / 主菜单首卡共用同一前缀，同浏览器里立刻刷新；
 * - 401（口令被改过）由 getApiErrorMessage 读后端文案展示，不在本组件特判。
 */
const AdminAnnouncementsPanel = ({ password }: AdminAnnouncementsPanelProps) => {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  /** 正在原地编辑的那一条（null = 没在编辑） */
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  /** 正在二次确认删除的那一条（null = 没在确认） */
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: ['wenyan', 'announcements', 'admin', password],
    queryFn: () => wenyan.adminFetchAnnouncements(password),
    enabled: !!password,
    retry: false,
  });

  const refreshAnnouncements = () => {
    void queryClient.invalidateQueries({ queryKey: ['wenyan', 'announcements'] });
  };

  const createMutation = useMutation({
    mutationFn: (input: { title: string; body: string }) =>
      wenyan.adminCreateAnnouncement(password, input),
    retry: false,
    onSuccess: () => {
      toast.success('公告已发布');
      setTitle('');
      setBody('');
      refreshAnnouncements();
    },
    onError: (error: unknown) => toast.error(getApiErrorMessage(error, '发布公告失败，请稍后重试')),
  });

  const updateMutation = useMutation({
    mutationFn: (input: { id: string; title: string; body: string }) =>
      wenyan.adminUpdateAnnouncement(password, input.id, { title: input.title, body: input.body }),
    retry: false,
    onSuccess: () => {
      toast.success('公告已更新');
      setEditingId(null);
      refreshAnnouncements();
    },
    onError: (error: unknown) => toast.error(getApiErrorMessage(error, '保存公告失败，请稍后重试')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => wenyan.adminDeleteAnnouncement(password, id),
    retry: false,
    onSuccess: () => {
      toast.success('公告已删除');
      setDeletingId(null);
      refreshAnnouncements();
    },
    onError: (error: unknown) => toast.error(getApiErrorMessage(error, '删除公告失败，请稍后重试')),
  });

  const handleCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim() || !body.trim() || createMutation.isPending) return;
    createMutation.mutate({ title: title.trim(), body: body.trim() });
  };

  const startEdit = (item: AnnouncementItem) => {
    setDeletingId(null);
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditBody(item.body);
  };

  const saveEdit = () => {
    if (!editingId || !editTitle.trim() || !editBody.trim() || updateMutation.isPending) return;
    updateMutation.mutate({ id: editingId, title: editTitle.trim(), body: editBody.trim() });
  };

  if (listQuery.isLoading) return <LoadingSkeleton />;
  if (listQuery.isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(listQuery.error, '公告加载失败，请重试')}
        onRetry={() => void listQuery.refetch()}
      />
    );
  }

  const items = listQuery.data?.items ?? [];
  const createDisabled = !title.trim() || !body.trim() || createMutation.isPending;
  const editDisabled = !editTitle.trim() || !editBody.trim() || updateMutation.isPending;

  return (
    <div className="space-y-3">
      <Panel>
        <form className="space-y-4" onSubmit={handleCreate}>
          <h2 className="text-base font-semibold text-white">发布公告</h2>
          <div>
            <label htmlFor="annTitle" className="mb-2 block text-sm text-wy-muted">
              标题（最多 {TITLE_MAX} 字）
            </label>
            <Input
              id="annTitle"
              value={title}
              onChange={(event) => setTitle(cleanTitle(event.target.value))}
              onFocus={scrollOnFocus}
              autoComplete="off"
              placeholder="例如：本周作业与考试范围"
              className="wy-input w-full"
            />
          </div>
          <div>
            <label htmlFor="annBody" className="mb-2 block text-sm text-wy-muted">
              正文（最多 {BODY_MAX} 字，保留换行）
            </label>
            <Textarea
              id="annBody"
              value={body}
              onChange={(event) => setBody(cleanBody(event.target.value))}
              onFocus={scrollOnFocus}
              rows={4}
              placeholder="写清楚时间、范围、要求；学生端按原文换行展示"
              className="wy-input w-full"
            />
          </div>
          <PrimaryButton type="submit" disabled={createDisabled}>
            {createMutation.isPending ? '发布中…' : '发布'}
          </PrimaryButton>
        </form>
      </Panel>

      {items.length === 0 ? (
        <Panel className="py-8 text-center text-sm text-wy-muted">
          还没有公告，发布第一条吧
        </Panel>
      ) : (
        items.map((item) => (
          <Panel key={item.id} className="p-4">
            {editingId === item.id ? (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor={`annEditTitle-${item.id}`}
                    className="mb-2 block text-sm text-wy-muted"
                  >
                    标题（最多 {TITLE_MAX} 字）
                  </label>
                  <Input
                    id={`annEditTitle-${item.id}`}
                    value={editTitle}
                    onChange={(event) => setEditTitle(cleanTitle(event.target.value))}
                    onFocus={scrollOnFocus}
                    autoComplete="off"
                    className="wy-input w-full"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`annEditBody-${item.id}`}
                    className="mb-2 block text-sm text-wy-muted"
                  >
                    正文（最多 {BODY_MAX} 字）
                  </label>
                  <Textarea
                    id={`annEditBody-${item.id}`}
                    value={editBody}
                    onChange={(event) => setEditBody(cleanBody(event.target.value))}
                    onFocus={scrollOnFocus}
                    rows={4}
                    className="wy-input w-full"
                  />
                </div>
                <div className="flex gap-2">
                  <PrimaryButton type="button" disabled={editDisabled} onClick={saveEdit}>
                    {updateMutation.isPending ? '保存中…' : '保存修改'}
                  </PrimaryButton>
                  <PrimaryButton
                    type="button"
                    tone="secondary"
                    disabled={updateMutation.isPending}
                    onClick={() => setEditingId(null)}
                  >
                    取消
                  </PrimaryButton>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-wy-muted">{formatDateTime(item.publishedAt)}</p>
                    <h3 className="mt-1 break-words text-base font-semibold text-white">
                      {item.title}
                    </h3>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="flex min-h-9 items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 text-xs text-white transition-colors hover:bg-white/10"
                    >
                      <Pencil className="size-3.5" />
                      编辑
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingId(item.id)}
                      className="flex min-h-9 items-center gap-1 rounded-lg border border-wy-danger/40 bg-wy-danger/10 px-2.5 text-xs text-wy-danger transition-colors hover:bg-wy-danger/20"
                    >
                      <Trash2 className="size-3.5" />
                      删除
                    </button>
                  </div>
                </div>
                <p className="mt-1.5 line-clamp-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-wy-muted">
                  {item.body}
                </p>
                {deletingId === item.id ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-wy-danger/40 bg-wy-danger/10 px-3 py-2">
                    <p className="min-w-0 flex-1 text-xs leading-relaxed text-white">
                      确定删除「{item.title}」吗？删除后学生端立刻不可见。
                    </p>
                    <button
                      type="button"
                      onClick={() => setDeletingId(null)}
                      disabled={deleteMutation.isPending}
                      className="min-h-9 rounded-lg border border-white/15 bg-white/5 px-3 text-xs text-white"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMutation.mutate(item.id)}
                      disabled={deleteMutation.isPending}
                      className="min-h-9 rounded-lg bg-wy-danger px-3 text-xs font-semibold text-white"
                    >
                      {deleteMutation.isPending ? '删除中…' : '确认删除'}
                    </button>
                  </div>
                ) : null}
              </>
            )}
          </Panel>
        ))
      )}
    </div>
  );
};

export default AdminAnnouncementsPanel;
