import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ChevronRight } from 'lucide-react';
import { wenyan } from '@client/src/api';
import {
  getSessionModeLabel,
} from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { STALE_TIME } from '@/lib/query-options';
import {
  formatAccuracy,
  formatDateTime,
  formatDuration,
} from '@/lib/wenyan';
import { resumePracticeSession } from '@/lib/quiz-flow';
import { useStudentSession } from '@/hooks/use-student-session';
import PageShell from '@/components/wenyan/PageShell';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import EmptyState from '@/components/wenyan/EmptyState';
import PrimaryButton from '@/components/wenyan/PrimaryButton';

/**
 * 全部练习记录（决策 117）。
 *
 * 原来这一页顶上的 3 格统计卡和「我的错题本」入口卡都撤了：
 * 统计卡在「我的统计」里逐字重复，错题本已升为独立入口 `/wrong-book`。
 * 它现在是「我的统计」的子页，所以标题改成「全部练习记录」、返回目标改 `/stats`。
 *
 * `/records` 这条路由**不清**：`/records/:sessionId` 的返回目标仍指着它，
 * `RecordDetailPage` 的 `backTo` 与分页都不用动。
 */
const RecordsPage = () => {
  const session = useStudentSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const sessionsQuery = useQuery({
    queryKey: ['wenyan', 'sessions', session?.studentId],
    queryFn: () => wenyan.fetchStudentSessions(session?.studentId ?? ''),
    enabled: !!session,
    staleTime: STALE_TIME.sessions,
  });

  const resumeMutation = useMutation({
    // 决策 228：列表里的「继续作答」同样是用户显式续某一局，游戏局也要能查到（主菜单默认查询不受影响）
    mutationFn: (sessionId: string) =>
      resumePracticeSession(session?.studentId ?? '', sessionId, true),
    retry: false,
    onSuccess: (state) => {
      if (state) {
        navigate('/quiz');
        return;
      }
      toast.error('这次练习已结束');
      void queryClient.invalidateQueries({
        queryKey: ['wenyan', 'sessions', session?.studentId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['wenyan', 'unfinished', session?.studentId],
      });
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '继续练习失败，请重试'));
    },
  });

  if (!session) {
    return <Navigate to="/" replace />;
  }

  const loading = sessionsQuery.isLoading;

  const retry = () => {
    void sessionsQuery.refetch();
  };

  return (
    <PageShell
      title="全部练习记录"
      subtitle={`${session.nickname} · 从新到旧`}
      backTo="/stats"
    >
      {loading ? <LoadingSkeleton /> : null}

      {!loading && sessionsQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(
            sessionsQuery.error,
            '记录加载失败，请重试',
          )}
          onRetry={retry}
        />
      ) : null}

      {!loading && !sessionsQuery.isError ? (
        <div className="space-y-4">
          <div>
            <h2 className="mb-2 text-base font-semibold">历次练习</h2>
            {sessionsQuery.data && sessionsQuery.data.length > 0 ? (
              <div className="space-y-3">
                {sessionsQuery.data.map((item) => {
                  const inProgress = !item.endTime;
                  const unfinished = !inProgress && item.totalAnswered === 0;
                  const cardClass = inProgress
                    ? 'border-wy-info/40 bg-wy-card'
                    : unfinished
                      ? 'border-white/5 bg-wy-card/60 opacity-70'
                      : 'border-white/10 bg-wy-card';
                  return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-4 transition-colors ${cardClass}`}
                  >
                    <Link
                      to={`/records/${item.id}`}
                      className="flex min-h-[56px] w-full items-center gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-wy-primary/40 px-2 py-0.5 text-xs font-medium">
                            {getSessionModeLabel(item.mode)}
                          </span>
                          {inProgress ? (
                            <span className="rounded-lg border border-wy-info/40 bg-wy-info/15 px-2 py-0.5 text-xs font-semibold text-wy-info">
                              进行中
                            </span>
                          ) : null}
                          {unfinished ? (
                            <span className="rounded-lg border border-wy-warning/40 bg-wy-warning/15 px-2 py-0.5 text-xs font-semibold text-wy-warning">
                              未完成
                            </span>
                          ) : null}
                          <span className="text-sm font-semibold">
                            {item.scopeText}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-wy-muted">
                          {formatDateTime(item.startTime)} · {formatDuration(item.durationSeconds)}
                        </p>
                        <p className="tnum mt-1 text-xs text-wy-muted">
                          答对 {item.correctCount} / {item.totalAnswered} · 正确率{' '}
                          {formatAccuracy(item.accuracy)}
                        </p>
                      </div>
                      <ChevronRight className="size-5 shrink-0 text-wy-muted" />
                    </Link>
                    {inProgress ? (
                      <button
                        type="button"
                        onClick={() => resumeMutation.mutate(item.id)}
                        disabled={resumeMutation.isPending}
                        className="mt-3 flex min-h-11 w-full items-center justify-center rounded-xl bg-wy-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-wy-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {resumeMutation.isPending ? '正在准备…' : '继续作答'}
                      </button>
                    ) : null}
                  </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                title="还没有练习记录"
                description="完成一次刷题后，这里会保存每次练习的答对情况。"
                action={
                  <PrimaryButton asChild>
                    <Link to="/select">开始刷题</Link>
                  </PrimaryButton>
                }
              />
            )}
          </div>
        </div>
      ) : null}
    </PageShell>
  );
};

export default RecordsPage;
