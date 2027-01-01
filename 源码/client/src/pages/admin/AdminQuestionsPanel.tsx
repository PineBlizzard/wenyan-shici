import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { wenyan } from '@client/src/api';
import { WORD_GROUPS, type QuestionFull } from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { scrollOnFocus } from '@/lib/wenyan';
import Panel from '@/components/wenyan/Panel';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import PrimaryButton from '@/components/wenyan/PrimaryButton';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import QuestionChangeHistory from './QuestionChangeHistory';

interface AdminQuestionsPanelProps {
  password: string;
}

interface EditFormState {
  stem: string;
  options: string[];
  answer: string;
  explain: string;
  reason: string;
}

const groupFilters = [
  { value: '', label: '全部' },
  ...WORD_GROUPS.map((group) => ({
    value: String(group.groupNo),
    label: group.name,
  })),
];

const AdminQuestionsPanel = ({ password }: AdminQuestionsPanelProps) => {
  const queryClient = useQueryClient();
  const pageSize = 10;
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [groupNo, setGroupNo] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<QuestionFull | null>(null);
  const [form, setForm] = useState<EditFormState | null>(null);
  const [formError, setFormError] = useState('');

  const questionsQuery = useQuery({
    queryKey: ['admin', 'questions', password, keyword, groupNo, page],
    queryFn: () =>
      wenyan.adminFetchQuestions(password, {
        keyword: keyword || undefined,
        groupNo: groupNo || undefined,
        page,
        pageSize,
      }),
    enabled: !!password,
  });

  const updateMutation = useMutation({
    mutationFn: (payload: { id: number; body: EditFormState }) =>
      wenyan.adminUpdateQuestion(password, payload.id, payload.body),
    retry: false,
    onSuccess: (result, payload) => {
      if (!result.changed) {
        toast.info('内容未变化');
        openCloseDialog();
        return;
      }
      toast.success('题目已保存，下一次答题立即生效');
      openCloseDialog();
      void queryClient.invalidateQueries({ queryKey: ['admin', 'questions'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'questionStats'] });
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'questionChangeLogs', password, payload.id],
      });
    },
    onError: (error: unknown) => {
      setFormError(getApiErrorMessage(error, '保存题目失败，请重试'));
    },
  });

  const openCloseDialog = () => {
    setEditing(null);
    setForm(null);
    setFormError('');
    updateMutation.reset();
  };

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setKeyword(keywordInput.trim());
    setPage(1);
  };

  const handleGroupChange = (value: string) => {
    setGroupNo(value);
    setPage(1);
  };

  const handleOpenEdit = (question: QuestionFull) => {
    setEditing(question);
    setForm({
      stem: question.stem,
      options: [...question.options],
      answer: question.answer,
      explain: question.explain,
      reason: '',
    });
    setFormError('');
  };

  const handleOptionChange = (index: number, value: string) => {
    if (!form) return;
    const oldValue = form.options[index];
    const nextOptions = form.options.map((option, optionIndex) =>
      optionIndex === index ? value : option,
    );
    const nextAnswer = form.answer === oldValue ? value : form.answer;
    setForm({ ...form, options: nextOptions, answer: nextAnswer });
  };

  const handleAddOption = () => {
    if (!form || form.options.length >= 6) return;
    setForm({ ...form, options: [...form.options, ''] });
  };

  const handleRemoveOption = (index: number) => {
    if (!form || form.options.length <= 2) return;
    const removed = form.options[index];
    const nextOptions = form.options.filter((_option, optionIndex) => optionIndex !== index);
    setForm({
      ...form,
      options: nextOptions,
      answer: form.answer === removed ? '' : form.answer,
    });
  };

  const handleSave = () => {
    if (!editing || !form) return;
    const stem = form.stem.trim();
    const explain = form.explain.trim();
    const options = form.options.map((option) => option.trim());
    const answer = form.answer.trim();
    if (!stem) {
      setFormError('题干不能为空');
      return;
    }
    if (!explain) {
      setFormError('解析不能为空');
      return;
    }
    if (options.length < 2 || options.length > 6) {
      setFormError('选项数量必须在 2~6 个之间');
      return;
    }
    if (options.some((option) => !option)) {
      setFormError('选项内容不能为空');
      return;
    }
    if (new Set(options).size !== options.length) {
      setFormError('选项内容不能重复');
      return;
    }
    if (!options.includes(answer)) {
      setFormError('请从选项中选择一个作为正确答案');
      return;
    }
    const reason = form.reason.trim();
    if (!reason) {
      setFormError('请填写修改原因');
      return;
    }
    if (reason.length > 500) {
      setFormError('修改原因最多 500 个字符');
      return;
    }
    const unchanged =
      editing.stem === stem &&
      editing.explain === explain &&
      editing.answer === answer &&
      editing.options.length === options.length &&
      editing.options.every((option, index) => option === options[index]);
    if (unchanged) {
      toast.info('内容未变化');
      openCloseDialog();
      return;
    }
    setFormError('');
    updateMutation.mutate({
      id: editing.id,
      body: { stem, options, answer, explain, reason },
    });
  };

  const total = questionsQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-3">
      <form onSubmit={handleSearch} className="flex gap-2">
        <Input
          value={keywordInput}
          onChange={(event) => setKeywordInput(event.target.value)}
          onFocus={scrollOnFocus}
          placeholder="搜索题目 ID、实词或题干关键词"
          className="wy-input min-w-0 flex-1"
        />
        <button
          type="submit"
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-wy-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-wy-primary-hover"
        >
          <Search className="size-4" />
          搜索
        </button>
      </form>

      <div className="flex flex-wrap gap-2">
        {groupFilters.map((filter) => {
          const active = groupNo === filter.value;
          return (
            <button
              key={filter.value || 'all'}
              type="button"
              onClick={() => handleGroupChange(filter.value)}
              className={`min-h-11 rounded-xl border px-3 text-sm transition-colors ${
                active
                  ? 'border-wy-primary-hover bg-wy-primary text-white'
                  : 'border-white/10 bg-white/5 text-wy-muted hover:bg-white/10 hover:text-white'
              }`}
            >
              {filter.label}
            </button>
          );
        })}
      </div>

      {questionsQuery.isLoading ? <LoadingSkeleton /> : null}
      {questionsQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(questionsQuery.error, '题库加载失败')}
          onRetry={() => questionsQuery.refetch()}
        />
      ) : null}

      {questionsQuery.data ? (
        <>
          <div className="flex items-center justify-between text-xs text-wy-muted">
            <span>共 {total} 题</span>
            <span>
              第 {page} / {totalPages} 页
            </span>
          </div>

          <div className="space-y-3">
            {questionsQuery.data.items.map((question) => (
              <Panel key={question.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tnum rounded-lg bg-white/10 px-2 py-0.5 text-xs text-wy-muted">
                        #{question.id}
                      </span>
                      <span className="rounded-lg bg-wy-primary/40 px-2 py-0.5 text-xs font-semibold">
                        {question.word}
                      </span>
                      <span className="text-xs text-wy-muted">
                        第 {question.groupNo} 组 · {question.optionCount} 个选项
                      </span>
                      {question.patched ? (
                        <span className="rounded-lg bg-wy-warning/20 px-2 py-0.5 text-xs text-wy-warning">
                          已修订
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-2 text-sm leading-relaxed">{question.stem}</p>
                    <p className="mt-1 text-xs text-wy-muted">
                      正确答案：<span className="text-wy-success">{question.answer}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(question)}
                    className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-sm font-medium text-white transition-colors hover:bg-white/10"
                  >
                    <Pencil className="size-4" />
                    编辑
                  </button>
                </div>
                {question.changeLogCount > 0 ? (
                  <div className="mt-3 border-t border-white/10 pt-3">
                    <QuestionChangeHistory
                      password={password}
                      questionId={question.id}
                      count={question.changeLogCount}
                    />
                  </div>
                ) : null}
              </Panel>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              className="min-h-11 rounded-xl border border-white/15 bg-white/5 px-4 text-sm text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              上一页
            </button>
            <span className="tnum text-sm text-wy-muted">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
              className="min-h-11 rounded-xl border border-white/15 bg-white/5 px-4 text-sm text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              下一页
            </button>
          </div>
        </>
      ) : null}

      <Dialog open={!!editing} onOpenChange={(open) => (!open ? openCloseDialog() : null)}>
        <DialogContent className="max-h-[88dvh] max-w-[calc(100%-2rem)] overflow-y-auto border-white/15 bg-wy-card text-white sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>编辑题目 #{editing?.id}</DialogTitle>
            <DialogDescription className="text-wy-muted">
              实词「{editing?.word}」· 保存后立刻对下一次答题生效
            </DialogDescription>
          </DialogHeader>

          {form ? (
            <div className="space-y-4">
              <div>
                <label htmlFor="editStem" className="mb-1.5 block text-sm text-wy-muted">
                  题干
                </label>
                <Textarea
                  id="editStem"
                  value={form.stem}
                  onChange={(event) => setForm({ ...form, stem: event.target.value })}
                  onFocus={scrollOnFocus}
                  className="wy-input min-h-[96px] w-full py-2 text-base leading-relaxed"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <p className="text-sm text-wy-muted">选项（2~6 个）</p>
                  {form.options.length < 6 ? (
                    <button
                      type="button"
                      onClick={handleAddOption}
                      className="flex min-h-11 items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-white transition-colors hover:bg-white/10"
                    >
                      <Plus className="size-4" />
                      添加选项
                    </button>
                  ) : null}
                </div>
                <div className="space-y-2">
                  {form.options.map((option, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <span className="w-5 shrink-0 text-center text-sm font-semibold text-wy-muted">
                        {String.fromCharCode(65 + index)}
                      </span>
                      <Input
                        value={option}
                        onChange={(event) => handleOptionChange(index, event.target.value)}
                        onFocus={scrollOnFocus}
                        className="wy-input min-w-0 flex-1"
                      />
                      <button
                        type="button"
                        aria-label={`删除选项 ${String.fromCharCode(65 + index)}`}
                        disabled={form.options.length <= 2}
                        onClick={() => handleRemoveOption(index)}
                        className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-wy-danger/40 bg-wy-danger/10 text-wy-danger transition-colors hover:bg-wy-danger/20 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-sm text-wy-muted">正确答案（点击选项选择）</p>
                <div className="flex flex-wrap gap-2">
                  {form.options.map((option, index) => {
                    const active = form.answer === option && !!option.trim();
                    return (
                      <button
                        key={index}
                        type="button"
                        disabled={!option.trim()}
                        onClick={() => setForm({ ...form, answer: option })}
                        className={`min-h-11 max-w-full rounded-xl border px-3 py-2 text-left text-sm transition-colors disabled:opacity-40 ${
                          active
                            ? 'border-wy-success bg-wy-success/20 text-white'
                            : 'border-white/15 bg-white/5 text-wy-muted hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {String.fromCharCode(65 + index)}. {option || '（空选项）'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="editExplain" className="mb-1.5 block text-sm text-wy-muted">
                  解析
                </label>
                <Textarea
                  id="editExplain"
                  value={form.explain}
                  onChange={(event) => setForm({ ...form, explain: event.target.value })}
                  onFocus={scrollOnFocus}
                  className="wy-input min-h-[110px] w-full py-2 text-base leading-relaxed"
                />
              </div>

              <div>
                <label htmlFor="editReason" className="mb-1.5 block text-sm text-wy-muted">
                  修改原因（必填）
                </label>
                <Textarea
                  id="editReason"
                  value={form.reason}
                  onChange={(event) =>
                    setForm({ ...form, reason: event.target.value.slice(0, 500) })
                  }
                  onFocus={scrollOnFocus}
                  maxLength={500}
                  rows={2}
                  placeholder="例如：修正解析中的错别字 / 调整错误选项"
                  className="wy-input min-h-[72px] w-full py-2 text-base leading-relaxed"
                />
                <p className="mt-1 text-right text-xs text-wy-muted">
                  {form.reason.length}/500
                </p>
              </div>

              {formError ? (
                <p className="rounded-lg border border-wy-danger/40 bg-wy-danger/10 px-3 py-2 text-sm text-wy-danger">
                  {formError}
                </p>
              ) : null}
            </div>
          ) : null}

          <DialogFooter>
            <PrimaryButton
              tone="secondary"
              className="sm:w-auto"
              onClick={openCloseDialog}
            >
              取消
            </PrimaryButton>
            <PrimaryButton
              className="sm:w-auto"
              disabled={updateMutation.isPending}
              onClick={handleSave}
            >
              {updateMutation.isPending ? '保存中…' : '保存修改'}
            </PrimaryButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminQuestionsPanel;
