import { Navigate, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { wenyan } from '@client/src/api';
import type { MasteryGroupNode } from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { STALE_TIME } from '@/lib/query-options';
import { useStudentSession } from '@/hooks/use-student-session';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import GroupRegion from '@/components/wenyan/map/GroupRegion';

const LegendDot = ({ color, label }: { color: string; label: string }) => (
  <span className="flex items-center gap-1.5 text-[11px] text-wy-muted">
    <span
      className="size-2.5 rounded-full"
      style={{ backgroundColor: color }}
      aria-hidden="true"
    />
    {label}
  </span>
);

const MasteryMapPage = () => {
  const session = useStudentSession();
  const navigate = useNavigate();

  const mapQuery = useQuery({
    queryKey: ['wenyan', 'masteryMap', session?.studentId],
    queryFn: () => wenyan.fetchMasteryMap(session?.studentId ?? ''),
    enabled: !!session,
    staleTime: STALE_TIME.senseMastery,
  });

  if (!session) {
    return <Navigate to="/" replace />;
  }

  const data = mapQuery.data;
  const overallRatio =
    data && data.senseTotal > 0 ? data.senseMastered / data.senseTotal : 0;

  return (
    <PageShell
      title="掌握地图"
      subtitle="六个分组，点一块看具体实词"
      backTo="/menu"
    >
      {mapQuery.isLoading ? <LoadingSkeleton /> : null}

      {mapQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(mapQuery.error, '掌握地图加载失败，请重试')}
          onRetry={() => mapQuery.refetch()}
        />
      ) : null}

      {data ? (
        <>
          <Panel className="mb-3 p-4">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-xs text-wy-muted">全库义项掌握</p>
                <p className="tnum mt-1 text-2xl font-bold text-white">
                  {data.senseMastered}
                  <span className="text-base font-semibold text-wy-muted">
                    {' '}
                    / {data.senseTotal}
                  </span>
                </p>
              </div>
              <p className="tnum text-sm font-semibold text-wy-primary-hover">
                {Math.round(overallRatio * 100)}%
              </p>
            </div>
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-wy-primary-hover"
                style={{ width: `${Math.round(overallRatio * 100)}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-wy-muted">
              完整掌握 {data.masteredWordCount}/{data.totalWords} 词（一个字的义项全答对才算掌握）
            </p>
          </Panel>

          <Panel className="mb-3 p-3">
            <svg
              viewBox="0 0 360 452"
              role="group"
              aria-label="六个实词分组地图"
              className="w-full"
            >
              {data.groups.map((group: MasteryGroupNode, index: number) => (
                <GroupRegion
                  key={group.groupNo}
                  group={group}
                  index={index}
                  onSelect={(groupNo: number) => navigate(`/map/${groupNo}`)}
                />
              ))}
            </svg>
          </Panel>

          <Panel className="p-4">
            <p className="mb-2 text-xs font-semibold text-white">色阶说明</p>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              <LegendDot color="rgba(184,197,214,0.35)" label="未开始" />
              <LegendDot color="#E74C3C" label="掌握 < 34%" />
              <LegendDot color="#F39C12" label="34% – 67%" />
              <LegendDot color="#7B4FB8" label="67% – 95%" />
              <LegendDot color="#2ECC71" label="≥ 95%" />
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-wy-muted">
              「掌握」的口径是<b className="text-white">该义项至少答对 1 次</b>
              ；地图只是你作答记录的投影，点开任何一块都不会产生新的作答记录。
            </p>
          </Panel>
        </>
      ) : null}
    </PageShell>
  );
};

export default MasteryMapPage;
