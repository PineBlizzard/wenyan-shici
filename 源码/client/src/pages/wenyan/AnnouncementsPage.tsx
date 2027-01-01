import { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';

import { fetchAnnouncements } from '@/api/wenyan';
import { getApiErrorMessage } from '@/lib/api-error';
import { markAnnSeen } from '@/lib/announcements';
import { formatDateTime } from '@/lib/wenyan';
import { STALE_TIME } from '@/lib/query-options';
import { useStudentSession } from '@/hooks/use-student-session';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import EmptyState from '@/components/wenyan/EmptyState';

/** 公告栏一页最多拉 50 条（与服务端上限一致）；主菜单那张首卡只拉 30 条 */
const PAGE_LIMIT = 50;

/**
 * 公告栏（R8-09 / 决策 198）：主菜单公告卡点「查看全部 N 条 ›」进来的独立页。
 *
 * - 倒序卡片：标题 + 日期 + 全文（原文换行保留：whitespace-pre-wrap break-words）；
 * - 进页即已读：把 localStorage['wy:ann_seen_v1'] 推到最新一条的 publishedAt，
 *   回主菜单时标题旁的「新」点随之消失（主菜单每次渲染现读该键）；
 * - 无公告 → 空态；拉不到 → 错误态 + 重试；未登录 → 回进站页。
 */
const AnnouncementsPage = () => {
  const session = useStudentSession();
  const studentId = session?.studentId;

  const annQuery = useQuery({
    queryKey: ['wenyan', 'announcements', studentId],
    queryFn: () => fetchAnnouncements(studentId ?? '', PAGE_LIMIT),
    enabled: !!studentId,
    staleTime: STALE_TIME.announcements,
    retry: false,
  });

  const items = annQuery.data?.items ?? [];
  const total = annQuery.data?.total ?? items.length;
  const latestPublishedAt = items[0]?.publishedAt ?? '';

  useEffect(() => {
    if (latestPublishedAt) markAnnSeen(latestPublishedAt);
  }, [latestPublishedAt]);

  if (!session) return <Navigate to="/" replace />;

  return (
    <PageShell
      title="公告栏"
      subtitle={items.length > 0 ? `共 ${total} 条` : undefined}
      backTo="/menu"
    >
      {annQuery.isLoading ? <LoadingSkeleton /> : null}
      {annQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(annQuery.error, '公告加载失败，请重试')}
          onRetry={() => void annQuery.refetch()}
        />
      ) : null}
      {!annQuery.isLoading && !annQuery.isError && items.length === 0 ? (
        <EmptyState title="还没有公告" description="老师发布公告后会出现在这里" />
      ) : null}
      {items.length > 0 ? (
        <div className="space-y-3">
          {items.map((item) => (
            <Panel key={item.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="min-w-0 flex-1 break-words text-base font-semibold text-white">
                  {item.title}
                </h2>
                <time className="shrink-0 text-xs text-wy-muted" dateTime={item.publishedAt}>
                  {formatDateTime(item.publishedAt)}
                </time>
              </div>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-wy-muted">
                {item.body}
              </p>
            </Panel>
          ))}
        </div>
      ) : null}
    </PageShell>
  );
};

export default AnnouncementsPage;
