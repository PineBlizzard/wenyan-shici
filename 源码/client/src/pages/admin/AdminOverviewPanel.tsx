import { useQuery } from '@tanstack/react-query';
import { wenyan } from '@client/src/api';
import { getApiErrorMessage } from '@/lib/api-error';
import { formatAccuracy } from '@/lib/wenyan';
import Panel from '@/components/wenyan/Panel';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';

interface AdminOverviewPanelProps {
  password: string;
}

const AdminOverviewPanel = ({ password }: AdminOverviewPanelProps) => {
  const overviewQuery = useQuery({
    queryKey: ['admin', 'overview', password],
    queryFn: () => wenyan.adminFetchOverview(password),
    enabled: !!password,
  });

  if (overviewQuery.isLoading) return <LoadingSkeleton />;
  if (overviewQuery.isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(overviewQuery.error, '概览加载失败，请重试')}
        onRetry={() => overviewQuery.refetch()}
      />
    );
  }

  const data = overviewQuery.data;
  if (!data) return null;

  const items = [
    { label: '班级人数', value: data.studentCount },
    { label: '题库题数', value: data.questionCount },
    { label: '练习次数', value: data.sessionCount },
    { label: '作答明细', value: data.answerCount },
    { label: '全班正确率', value: formatAccuracy(data.accuracy) },
    { label: '错题条目', value: data.wrongQuestionCount },
    { label: '题目标记', value: data.reportCount },
  ];

  return (
    <div className="space-y-3">
      <Panel>
        <p className="text-sm text-wy-muted">当前班级</p>
        <p className="mt-1 text-lg font-semibold">{data.className}</p>
        <p className="mt-1 text-xs text-wy-muted">班级码：{data.classCode}</p>
      </Panel>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map((item) => (
          <Panel key={item.label} className="p-4">
            <p className="text-xs text-wy-muted">{item.label}</p>
            <p className="tnum mt-1 text-2xl font-bold">{item.value}</p>
          </Panel>
        ))}
      </div>
    </div>
  );
};

export default AdminOverviewPanel;
