import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Layers, Shuffle, BookText } from 'lucide-react';
import { wenyan } from '@client/src/api';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import { getApiErrorMessage } from '@/lib/api-error';
import { STALE_TIME } from '@/lib/query-options';

const GroupSelectPage = () => {
  const groupsQuery = useQuery({
    queryKey: ['wenyan', 'groups'],
    queryFn: () => wenyan.fetchGroups(),
    staleTime: STALE_TIME.groups,
  });

  return (
    <PageShell title="选择练习范围" subtitle="先选一个分组，再决定本次题量" backTo="/menu">
      {groupsQuery.isLoading ? <LoadingSkeleton /> : null}

      {groupsQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(groupsQuery.error, '分组加载失败，请重试')}
          onRetry={() => groupsQuery.refetch()}
        />
      ) : null}

      {groupsQuery.data ? (
        <div className="space-y-3">
          {groupsQuery.data.map((group) => (
            <Link
              key={group.groupNo}
              to={`/amount?mode=group&groupId=${group.groupNo}`}
              className="flex min-h-[76px] w-full items-center gap-3 rounded-2xl border border-white/10 bg-wy-card p-4 transition-colors hover:border-wy-primary-hover/60 hover:bg-white/5"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-wy-primary/35 text-white">
                <Layers className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold">
                  {group.title}
                </span>
                <span className="mt-0.5 block text-xs text-wy-muted">
                  {group.words.length} 个实词 · {group.questionCount} 题
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-wy-muted" />
            </Link>
          ))}

          <div className="grid grid-cols-1 gap-3 pt-1">
            <Link
              to="/words"
              className="flex min-h-[64px] w-full items-center gap-3 rounded-2xl border border-white/10 bg-wy-card p-4 transition-colors hover:border-wy-info/60 hover:bg-white/5"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-wy-info/20 text-wy-info">
                <BookText className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold">
                  单独选择某个实词
                </span>
                <span className="mt-0.5 block text-xs text-wy-muted">
                  从 120 个实词中挑选
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-wy-muted" />
            </Link>

            <Link
              to="/amount?mode=all"
              className="flex min-h-[64px] w-full items-center gap-3 rounded-2xl border border-white/10 bg-wy-card p-4 transition-colors hover:border-wy-warning/60 hover:bg-white/5"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-wy-warning/20 text-wy-warning">
                <Shuffle className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold">
                  全部实词随机刷题
                </span>
                <span className="mt-0.5 block text-xs text-wy-muted">
                  6 组题库全部打乱抽取
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-wy-muted" />
            </Link>
          </div>

          <Panel className="border-white/5 bg-white/3 p-3">
            <p className="text-xs leading-relaxed text-wy-muted">
              每个分组 20 个实词，题目选项数量按原题库 2~6 个不等。
            </p>
          </Panel>
        </div>
      ) : null}
    </PageShell>
  );
};

export default GroupSelectPage;
