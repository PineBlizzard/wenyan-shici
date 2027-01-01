import { useEffect } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { wenyan } from '@client/src/api';
import {
  getSessionModeLabel,
  type PracticeSessionListItem,
  type StudentStatsResponse,
  type StudentWordMistakeStat,
} from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { backState } from '@/lib/back-target';
import { STALE_TIME } from '@/lib/query-options';
import { formatAccuracy, formatDateTime } from '@/lib/wenyan';
import { useStudentSession } from '@/hooks/use-student-session';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import EmptyState from '@/components/wenyan/EmptyState';
import PrimaryButton from '@/components/wenyan/PrimaryButton';

const MyStatsPage = () => {
  const session = useStudentSession();
  const location = useLocation();

  const statsQuery = useQuery({
    queryKey: ['wenyan', 'myStats', session?.studentId],
    queryFn: () => wenyan.fetchMyStats(session?.studentId ?? ''),
    enabled: !!session,
    staleTime: STALE_TIME.myStats,
  });

  // 决策 117：「全部练习记录」成了本页的子页，趁本页停留的空闲把那个分包取下来，
  // 点「查看全部记录」时不再等一次下载。idle 不可用时（旧 WebView）干脆不预取，别占带宽。
  useEffect(() => {
    const idleHost = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof idleHost.requestIdleCallback !== 'function') return;
    const handle = idleHost.requestIdleCallback(
      () => {
        void import('@client/src/pages/wenyan/RecordsPage');
      },
      { timeout: 2000 },
    );
    return () => {
      const canceller = (window as Window & { cancelIdleCallback?: (id: number) => void })
        .cancelIdleCallback;
      canceller?.(handle);
    };
  }, []);

  if (!session) {
    return <Navigate to="/" replace />;
  }

  const data: StudentStatsResponse | undefined = statsQuery.data;
  const isEmpty =
    !!data &&
    data.totalAnswered === 0 &&
    data.topWrongWords.length === 0 &&
    data.recentSessions.length === 0;

  return (
    <PageShell title="我的统计" subtitle={session.nickname} backTo="/menu">
      {statsQuery.isLoading ? <LoadingSkeleton /> : null}

      {statsQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(
            statsQuery.error,
            '学习统计加载失败，请重试',
          )}
          onRetry={() => statsQuery.refetch()}
        />
      ) : null}

      {data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Panel className="p-3 text-center">
              <p className="text-xs text-wy-muted">累计作答</p>
              <p className="tnum mt-1 text-2xl font-bold">
                {data.totalAnswered}
              </p>
            </Panel>
            <Panel className="p-3 text-center">
              <p className="text-xs text-wy-muted">总正确率</p>
              <p className="tnum mt-1 text-2xl font-bold text-wy-success">
                {formatAccuracy(data.accuracy)}
              </p>
            </Panel>
            <Link to="/wrong-book" className="block">
              <Panel className="h-full p-3 text-center transition-colors hover:border-wy-primary-hover/60 hover:bg-white/5">
                <p className="text-xs text-wy-muted">错题总数</p>
                <p className="tnum mt-1 text-2xl font-bold text-wy-warning">
                  {data.wrongQuestionCount}
                </p>
                <p className="mt-0.5 text-[10px] text-wy-muted">点这儿看错题本</p>
              </Panel>
            </Link>
          </div>

          {isEmpty ? (
            <EmptyState
              title="还没有学习统计"
              description="完成一次刷题后，这里会生成你的实词错题排行和最近练习记录。"
              action={
                <PrimaryButton asChild>
                  <Link to="/select">开始刷题</Link>
                </PrimaryButton>
              }
            />
          ) : (
            <>
              <section>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold">
                    做错最多的实词 TOP10
                  </h2>
                  <span className="shrink-0 text-xs text-wy-muted">
                    按累计答错次数
                  </span>
                </div>
                {data.topWrongWords.length > 0 ? (
                  <div className="space-y-3">
                    {data.topWrongWords.map((item: StudentWordMistakeStat) => (
                      <Link
                        key={`${item.groupNo}-${item.word}`}
                        to={`/dictionary/${encodeURIComponent(item.word)}`}
                        state={backState(location)}
                        className="flex min-h-[72px] w-full items-center gap-3 rounded-2xl border border-white/10 bg-wy-card p-4 transition-colors hover:border-wy-primary-hover/60 hover:bg-white/5"
                      >
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-wy-primary/40 text-lg font-semibold text-white">
                          {item.word}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-semibold">
                              {item.word}
                            </span>
                            <span className="rounded-lg bg-white/10 px-2 py-0.5 text-xs text-wy-muted">
                              {item.groupName}
                            </span>
                          </span>
                          <span className="mt-1 block text-xs text-wy-muted">
                            累计答错{' '}
                            <span className="tnum font-semibold text-wy-warning">
                              {item.wrongCount}
                            </span>{' '}
                            次 · 涉及 {item.questionCount} 道题
                          </span>
                        </span>
                        <ChevronRight className="size-5 shrink-0 text-wy-muted" />
                      </Link>
                    ))}
                  </div>
                ) : (
                  <Panel className="py-6 text-center text-sm text-wy-muted">
                    还没有做错的实词，继续保持。
                  </Panel>
                )}
              </section>

              <section>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold">历史刷题记录</h2>
                  <span className="shrink-0 text-xs text-wy-muted">
                    最近 10 次
                  </span>
                </div>
                {data.recentSessions.length > 0 ? (
                  <div className="space-y-3">
                    {data.recentSessions.map(
                      (item: PracticeSessionListItem) => (
                        <Link
                          key={item.id}
                          to={`/records/${item.id}`}
                          className="flex min-h-[80px] w-full items-center gap-3 rounded-2xl border border-white/10 bg-wy-card p-4 transition-colors hover:border-wy-primary-hover/60 hover:bg-white/5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-lg bg-wy-primary/40 px-2 py-0.5 text-xs font-medium">
                                {getSessionModeLabel(item.mode)}
                              </span>
                              <span className="text-sm font-semibold">
                                {item.scopeText}
                              </span>
                            </div>
                            <p className="mt-1.5 text-xs text-wy-muted">
                              {formatDateTime(item.startTime)}
                            </p>
                            <p className="tnum mt-1 text-xs text-wy-muted">
                              答对 {item.correctCount} / {item.totalAnswered} ·
                              正确率 {formatAccuracy(item.accuracy)}
                            </p>
                          </div>
                          <ChevronRight className="size-5 shrink-0 text-wy-muted" />
                        </Link>
                      ),
                    )}
                  </div>
                ) : (
                  <Panel className="py-6 text-center text-sm text-wy-muted">
                    还没有练习记录，先去刷一组题吧。
                  </Panel>
                )}
                <Link
                  to="/records"
                  className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                >
                  查看全部记录
                  <ChevronRight className="size-4" />
                </Link>
              </section>
            </>
          )}
        </div>
      ) : null}
    </PageShell>
  );
};

export default MyStatsPage;
