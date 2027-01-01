import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Timer, Trophy } from 'lucide-react';
import { wenyan } from '@client/src/api';
import type { LeaderboardEntry, TimedBoardEntry } from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { STALE_TIME } from '@/lib/query-options';
import { formatAccuracy, formatDuration } from '@/lib/wenyan';
import { useStudentSession } from '@/hooks/use-student-session';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';

const rankColor = (rank: number): string => {
  if (rank === 1) return 'text-wy-warning';
  if (rank === 2) return 'text-wy-info';
  if (rank === 3) return 'text-wy-muted';
  return 'text-wy-muted';
};

/** 两层选择：先选榜（默认刷题 / 限时冲刺），再选榜内指标 */
type BoardLayer = 'default' | 'timed';
type DefaultMetric = 'volume' | 'accuracy';
type TimedMetric = 'best' | 'total';

interface SegmentedProps {
  value: string;
  onChange: (next: string) => void;
  options: { key: string; label: string }[];
  ariaLabel: string;
}

const Segmented = ({ value, onChange, options, ariaLabel }: SegmentedProps) => (
  <div
    role="tablist"
    aria-label={ariaLabel}
    className="flex gap-1 rounded-xl border border-white/10 bg-white/5 p-1"
  >
    {options.map((option) => {
      const active = option.key === value;
      return (
        <button
          key={option.key}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => onChange(option.key)}
          className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-medium transition-colors ${
            active
              ? 'bg-wy-primary text-white shadow-sm'
              : 'text-wy-muted hover:bg-white/10 hover:text-white'
          }`}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);

interface BoardRowProps {
  rank: number;
  nickname: string;
  isMe: boolean;
  secondary: string;
  right: string;
  rightClassName?: string;
}

const BoardRow = ({
  rank,
  nickname,
  isMe,
  secondary,
  right,
  rightClassName = 'text-white',
}: BoardRowProps) => (
  <div
    className={`flex items-center gap-3 px-4 py-3 ${isMe ? 'bg-wy-primary/15' : ''} ${
      rank > 1 ? 'border-t border-white/5' : ''
    }`}
  >
    <span className={`tnum w-6 shrink-0 text-center text-base font-bold ${rankColor(rank)}`}>
      {rank}
    </span>
    <div className="min-w-0 flex-1">
      <p className="flex items-center gap-2 truncate text-sm font-semibold">
        {nickname}
        {isMe ? (
          <span className="rounded bg-wy-primary px-1.5 py-0.5 text-[10px] font-medium text-white">
            我
          </span>
        ) : null}
      </p>
      <p className="tnum text-xs text-wy-muted">{secondary}</p>
    </div>
    <span className={`tnum shrink-0 text-base font-bold ${rightClassName}`}>{right}</span>
  </div>
);

const LeaderboardPage = () => {
  const session = useStudentSession();
  const [layer, setLayer] = useState<BoardLayer>('default');
  const [defaultMetric, setDefaultMetric] = useState<DefaultMetric>('volume');
  const [timedMetric, setTimedMetric] = useState<TimedMetric>('best');

  const boardQuery = useQuery({
    queryKey: ['wenyan', 'leaderboard', session?.studentId],
    queryFn: () => wenyan.fetchLeaderboard(session?.studentId ?? ''),
    enabled: !!session,
    staleTime: STALE_TIME.leaderboard,
  });

  if (!session) {
    return <Navigate to="/" replace />;
  }

  const data = boardQuery.data;
  const myId = session.studentId;

  const defaultList: LeaderboardEntry[] =
    defaultMetric === 'volume' ? (data?.boards.default.volume ?? []) : (data?.boards.default.accuracy ?? []);
  const timedList: TimedBoardEntry[] =
    timedMetric === 'best' ? (data?.boards.timed.best ?? []) : (data?.boards.timed.total ?? []);

  const emptyText =
    layer === 'default'
      ? defaultMetric === 'volume'
        ? '还没有同学作答，快去抢占第一名。'
        : '暂无满足 30 道作答的同学，继续加油。'
      : '还没有人跑过限时冲刺，去挑战一局占个位。';

  return (
    <PageShell title="排行榜" subtitle="只统计本班同学" backTo="/menu">
      {boardQuery.isLoading ? <LoadingSkeleton /> : null}

      {boardQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(boardQuery.error, '排行榜加载失败，请重试')}
          onRetry={() => boardQuery.refetch()}
        />
      ) : null}

      {data ? (
        <div className="space-y-4">
          <Segmented
            ariaLabel="选择榜单"
            value={layer}
            onChange={(next) => setLayer(next as BoardLayer)}
            options={[
              { key: 'default', label: '默认刷题' },
              { key: 'timed', label: '限时冲刺' },
            ]}
          />

          {/* 我的数据：跟着当前这层榜走，口径与榜一致，不另算一套 */}
          <Panel className="border-wy-primary-hover/40 bg-wy-primary/20">
            <p className="text-xs text-wy-muted">我的数据 · {layer === 'default' ? '默认刷题' : '限时冲刺'}</p>
            {layer === 'default' ? (
              <>
                <p className="tnum mt-1 text-sm text-white">
                  累计作答{' '}
                  <span className="text-lg font-bold">{data.mine.default.totalAnswered}</span> 道
                  {' · '}正确率{' '}
                  <span className="text-lg font-bold text-wy-success">
                    {formatAccuracy(data.mine.default.accuracy)}
                  </span>
                </p>
                <p className="tnum mt-1 text-xs text-wy-muted">
                  题量榜{' '}
                  {data.mine.default.volumeRank ? `第 ${data.mine.default.volumeRank} 名` : '暂未进前 50'}
                  {' · '}正确率榜{' '}
                  {data.mine.default.accuracyRank
                    ? `第 ${data.mine.default.accuracyRank} 名`
                    : data.mine.default.totalAnswered < 30
                      ? '还差 ' + (30 - data.mine.default.totalAnswered) + ' 道入榜'
                      : '暂未进前 50'}
                </p>
              </>
            ) : (
              <>
                <p className="tnum mt-1 text-sm text-white">
                  单场最佳{' '}
                  <span className="text-lg font-bold">{data.mine.timed.bestCorrect}</span> 题
                  {' · '}错 <span className="font-bold">{data.mine.timed.bestWrong}</span> 题
                  {' · '}用时{' '}
                  <span className="font-bold">
                    {formatDuration(data.mine.timed.bestDurationSeconds)}
                  </span>
                </p>
                <p className="tnum mt-1 text-xs text-wy-muted">
                  累计答对 {data.mine.timed.totalCorrect} 题 · 答错 {data.mine.timed.totalWrong} 题 · 跑了{' '}
                  {data.mine.timed.sessionCount} 局
                  {data.mine.timed.bestRank ? ` · 最佳榜第 ${data.mine.timed.bestRank} 名` : ''}
                </p>
              </>
            )}
          </Panel>

          <Segmented
            ariaLabel="选择榜单指标"
            value={layer === 'default' ? defaultMetric : timedMetric}
            onChange={(next) => {
              if (layer === 'default') setDefaultMetric(next as DefaultMetric);
              else setTimedMetric(next as TimedMetric);
            }}
            options={
              layer === 'default'
                ? [
                    { key: 'volume', label: '题量榜' },
                    { key: 'accuracy', label: '正确率榜' },
                  ]
                : [
                    { key: 'best', label: '单场最佳' },
                    { key: 'total', label: '累计' },
                  ]
            }
          />

          <section>
            <div className="mb-2 flex items-center gap-2">
              {layer === 'default' ? (
                <Trophy className="size-5 text-wy-warning" />
              ) : (
                <Timer className="size-5 text-wy-warning" />
              )}
              <h2 className="text-base font-semibold">
                {layer === 'default'
                  ? defaultMetric === 'volume'
                    ? '题量榜'
                    : '正确率榜'
                  : timedMetric === 'best'
                    ? '单场最佳'
                    : '累计榜'}
              </h2>
            </div>
            <p className="mb-2 text-xs text-wy-muted">
              {layer === 'default'
                ? defaultMetric === 'volume'
                  ? '按本班作答明细总条数排序（含错题重做），取前 50'
                  : '累计作答满 30 道才进榜；正确率相同则作答数多的在前'
                : timedMetric === 'best'
                  ? '答对数多者在前；同分比错误数少；再同分比用时更长（提前退场不加分）'
                  : '累计答对多者在前；同分比答错少；再同分比场次多'}
            </p>
            <Panel className="p-0">
              {(layer === 'default' ? defaultList.length : timedList.length) === 0 ? (
                <p className="p-4 text-center text-sm text-wy-muted">{emptyText}</p>
              ) : layer === 'default' ? (
                (defaultList as LeaderboardEntry[]).map((entry) => (
                  <BoardRow
                    key={entry.studentId}
                    rank={entry.rank}
                    nickname={entry.nickname}
                    isMe={entry.studentId === myId}
                    secondary={
                      defaultMetric === 'volume'
                        ? `正确率 ${formatAccuracy(entry.accuracy)}`
                        : `已答 ${entry.totalAnswered} 题 · 答对 ${entry.correctCount} 题`
                    }
                    right={
                      defaultMetric === 'volume'
                        ? `${entry.totalAnswered} 题`
                        : formatAccuracy(entry.accuracy)
                    }
                    rightClassName={defaultMetric === 'volume' ? 'text-white' : 'text-wy-success'}
                  />
                ))
              ) : (
                (timedList as TimedBoardEntry[]).map((entry) => (
                  <BoardRow
                    key={entry.studentId}
                    rank={entry.rank}
                    nickname={entry.nickname}
                    isMe={entry.studentId === myId}
                    secondary={
                      timedMetric === 'best'
                        ? `错 ${entry.bestWrong} 题 · 用时 ${formatDuration(entry.bestDurationSeconds)}`
                        : `答错 ${entry.totalWrong} 题 · ${entry.sessionCount} 局`
                    }
                    right={
                      timedMetric === 'best' ? `${entry.bestCorrect} 题` : `${entry.totalCorrect} 题`
                    }
                    rightClassName="text-white"
                  />
                ))
              )}
            </Panel>
          </section>

          {data.resetAt ? (
            <p className="text-xs text-wy-muted">
              本榜统计窗口从 {data.resetAt.slice(0, 10)} 之后开始（老师重置过榜单）
            </p>
          ) : null}
        </div>
      ) : null}
    </PageShell>
  );
};

export default LeaderboardPage;
