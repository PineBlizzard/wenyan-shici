import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Flag, TriangleAlert } from 'lucide-react';
import { wenyan } from '@client/src/api';
import { getApiErrorMessage } from '@/lib/api-error';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import AdminWrongGroupView from './AdminWrongGroupView';
import AdminReportGroupView from './AdminReportGroupView';

interface AdminStatsPanelProps {
  password: string;
}

type StatsViewKey = 'wrong' | 'reports';

const AdminStatsPanel = ({ password }: AdminStatsPanelProps) => {
  const [activeView, setActiveView] = useState<StatsViewKey>('wrong');

  const statsQuery = useQuery({
    queryKey: ['admin', 'questionStats', password],
    queryFn: () => wenyan.adminFetchQuestionStats(password),
    enabled: !!password,
  });
  const reportsQuery = useQuery({
    queryKey: ['admin', 'questionReports', password],
    queryFn: () => wenyan.adminFetchQuestionReports(password),
    enabled: !!password,
  });

  const loading = statsQuery.isLoading || reportsQuery.isLoading;
  const failed = statsQuery.isError || reportsQuery.isError;

  if (loading) return <LoadingSkeleton />;
  if (failed) {
    return (
      <ErrorState
        message={getApiErrorMessage(
          statsQuery.error ?? reportsQuery.error,
          '题目统计加载失败',
        )}
        onRetry={() => {
          void statsQuery.refetch();
          void reportsQuery.refetch();
        }}
      />
    );
  }

  const stats = statsQuery.data ?? [];
  const reports = reportsQuery.data ?? [];

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveView('wrong')}
          className={`flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors ${
            activeView === 'wrong'
              ? 'border-wy-danger/60 bg-wy-danger/20 text-white'
              : 'border-white/10 bg-white/5 text-wy-muted hover:bg-white/10 hover:text-white'
          }`}
        >
          <TriangleAlert className="size-4" />
          错题排行
        </button>
        <button
          type="button"
          onClick={() => setActiveView('reports')}
          className={`flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors ${
            activeView === 'reports'
              ? 'border-wy-warning/60 bg-wy-warning/20 text-white'
              : 'border-white/10 bg-white/5 text-wy-muted hover:bg-white/10 hover:text-white'
          }`}
        >
          <Flag className="size-4" />
          题目报错标记
        </button>
      </div>

      {activeView === 'wrong' ? <AdminWrongGroupView items={stats} /> : null}
      {activeView === 'reports' ? (
        <AdminReportGroupView items={reports} password={password} />
      ) : null}
    </div>
  );
};

export default AdminStatsPanel;
