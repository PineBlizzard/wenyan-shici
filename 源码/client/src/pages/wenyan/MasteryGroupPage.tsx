import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { wenyan } from '@client/src/api';
import type { MasteryGroupNode, MasteryWordNode } from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { backState } from '@/lib/back-target';
import { STALE_TIME } from '@/lib/query-options';
import { useStudentSession } from '@/hooks/use-student-session';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import EmptyState from '@/components/wenyan/EmptyState';
import PrimaryButton from '@/components/wenyan/PrimaryButton';
import WordNode from '@/components/wenyan/map/WordNode';

/** 环半径与画布（360×360），20 个节点等分圆周 → 相邻间距约 45 单位 */
const RING_RADIUS = 143;
const CANVAS = 360;

/** 动画只在该组"第一次进入"时播：用 localStorage 记住播过的组，返回不重播 */
const ANIMATED_KEY = 'wenyan.map.animatedGroups';

const hasAnimated = (groupNo: string): boolean => {
  try {
    const raw = window.localStorage.getItem(ANIMATED_KEY);
    if (!raw) return false;
    return raw.split(',').includes(groupNo);
  } catch {
    return false;
  }
};

const markAnimated = (groupNo: string): void => {
  try {
    const raw = window.localStorage.getItem(ANIMATED_KEY) ?? '';
    const list = raw ? raw.split(',') : [];
    if (!list.includes(groupNo)) {
      list.push(groupNo);
      window.localStorage.setItem(ANIMATED_KEY, list.join(','));
    }
  } catch {
    // localStorage 不可用时静默：动画多播一次没有副作用
  }
};

const nodePositions = (count: number): { x: number; y: number }[] => {
  const center = CANVAS / 2;
  return Array.from({ length: count }).map((_, index) => {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
    return {
      x: center + Math.cos(angle) * RING_RADIUS,
      y: center + Math.sin(angle) * RING_RADIUS,
    };
  });
};

const MasteryGroupPage = () => {
  const session = useStudentSession();
  const navigate = useNavigate();
  const location = useLocation();
  const params = useParams<{ group: string }>();
  const groupNo = Number(params.group ?? '');

  const mapQuery = useQuery({
    queryKey: ['wenyan', 'masteryMap', session?.studentId],
    queryFn: () => wenyan.fetchMasteryMap(session?.studentId ?? ''),
    enabled: !!session,
    staleTime: STALE_TIME.senseMastery,
  });

  const group: MasteryGroupNode | undefined = useMemo(
    () => mapQuery.data?.groups.find((item) => item.groupNo === groupNo),
    [mapQuery.data, groupNo],
  );

  const [showProgress, setShowProgress] = useState(false);

  useEffect(() => {
    if (!group) return;
    const key = String(group.groupNo);
    if (hasAnimated(key)) {
      setShowProgress(true);
      return;
    }
    // 先画 0，再切到真值，进度环才有生长过程；双 rAF 保证首帧先落地
    let second = 0;
    const first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(() => {
        setShowProgress(true);
        markAnimated(key);
      });
    });
    return () => {
      window.cancelAnimationFrame(first);
      if (second) window.cancelAnimationFrame(second);
    };
  }, [group]);

  if (!session) {
    return <Navigate to="/" replace />;
  }

  if (mapQuery.isLoading) {
    return (
      <PageShell title="掌握地图" subtitle="正在读取这一组" backTo="/map">
        <LoadingSkeleton />
      </PageShell>
    );
  }

  if (mapQuery.isError) {
    return (
      <PageShell title="掌握地图" backTo="/map">
        <ErrorState
          message={getApiErrorMessage(mapQuery.error, '这一组加载失败，请重试')}
          onRetry={() => mapQuery.refetch()}
        />
      </PageShell>
    );
  }

  if (!group) {
    return (
      <PageShell title="掌握地图" backTo="/map">
        <EmptyState
          title="没有这个分组"
          description="本题库只有第 1–6 组，回地图重新选一块。"
          action={
            <PrimaryButton asChild>
              <Link to="/map">返回地图</Link>
            </PrimaryButton>
          }
        />
      </PageShell>
    );
  }

  const positions = nodePositions(group.words.length);
  const ratio = group.senseTotal > 0 ? group.senseMastered / group.senseTotal : 0;

  return (
    <PageShell
      title={`第 ${group.groupNo} 组 · ${group.name}`}
      subtitle={`${group.wordRange} · 掌握 ${group.masteredWordCount}/${group.wordCount} 词`}
      backTo="/map"
    >
      <Panel className="mb-3 p-3">
        <div className="relative">
          <svg
            viewBox={`0 0 ${CANVAS} ${CANVAS}`}
            role="group"
            aria-label={`第 ${group.groupNo} 组 ${group.wordCount} 个实词的掌握度`}
            className="w-full"
          >
            <circle
              cx={CANVAS / 2}
              cy={CANVAS / 2}
              r={RING_RADIUS}
              fill="none"
              stroke="rgba(255,255,255,0.06)"
              strokeWidth={1}
              strokeDasharray="2 6"
            />
            {group.words.map((word: MasteryWordNode, index: number) => {
              const position = positions[index] ?? { x: CANVAS / 2, y: CANVAS / 2 };
              return (
                <WordNode
                  key={word.word}
                  word={word}
                  x={position.x}
                  y={position.y}
                  showProgress={showProgress}
                  onSelect={(target: string) =>
                    navigate(`/dictionary/${encodeURIComponent(target)}`, {
                      state: backState(location),
                    })
                  }
                />
              );
            })}
            <text
              x={CANVAS / 2}
              y={CANVAS / 2 - 26}
              textAnchor="middle"
              fontSize={11.5}
              fill="#B8C5D6"
            >
              义项掌握
            </text>
            <text
              x={CANVAS / 2}
              y={CANVAS / 2 + 2}
              textAnchor="middle"
              fontSize={24}
              fontWeight={700}
              fill="#FFFFFF"
            >
              {Math.round(ratio * 100)}%
            </text>
            <text
              x={CANVAS / 2}
              y={CANVAS / 2 + 24}
              textAnchor="middle"
              fontSize={11}
              fill="#B8C5D6"
            >
              {group.senseMastered}/{group.senseTotal} 义项
            </text>
            <text
              x={CANVAS / 2}
              y={CANVAS / 2 + 42}
              textAnchor="middle"
              fontSize={10.5}
              fill="rgba(184,197,214,0.75)"
            >
              外环 = 该字已掌握义项
            </text>
          </svg>
        </div>
      </Panel>

      <Panel className="p-4">
        <p className="mb-2 text-xs font-semibold text-white">
          这一组最该补的 5 个词
        </p>
        <div className="space-y-1">
          {[...group.words]
            .sort(
              (a: MasteryWordNode, b: MasteryWordNode) =>
                a.senseMastered / Math.max(1, a.senseTotal) -
                  b.senseMastered / Math.max(1, b.senseTotal) ||
                b.wrongTimes - a.wrongTimes,
            )
            .slice(0, 5)
            .map((word: MasteryWordNode) => (
              <Link
                key={word.word}
                to={`/dictionary/${encodeURIComponent(word.word)}`}
                state={backState(location)}
                className="flex min-h-11 items-center gap-3 rounded-lg px-2 text-sm text-white hover:bg-white/5"
              >
                <span className="w-6 shrink-0 text-center text-base font-semibold">
                  {word.word}
                </span>
                <span className="tnum flex-1 text-xs text-wy-muted">
                  义项 {word.senseMastered}/{word.senseTotal}
                  {word.wrongTimes > 0 ? ` · 错 ${word.wrongTimes} 次` : ''}
                </span>
                <ChevronRight className="size-4 shrink-0 text-wy-muted" />
              </Link>
            ))}
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-wy-muted">
          点节点或上面任一个词，都会进入词条页看义项和例句；地图本身不会产生作答记录。
        </p>
      </Panel>
    </PageShell>
  );
};

export default MasteryGroupPage;
