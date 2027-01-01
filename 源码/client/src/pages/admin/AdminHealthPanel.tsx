import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';
import { wenyan } from '@client/src/api';
import type { AdminHealthMetric } from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import Panel from '@/components/wenyan/Panel';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import PrimaryButton from '@/components/wenyan/PrimaryButton';

interface AdminHealthPanelProps {
  password: string;
}

const STATUS_STYLE: Record<AdminHealthMetric['status'], string> = {
  ok: 'border-wy-success/30 bg-wy-success/10 text-wy-success',
  warn: 'border-wy-warning/30 bg-wy-warning/10 text-wy-warning',
  error: 'border-wy-danger/40 bg-wy-danger/10 text-wy-danger',
};

const STATUS_LABEL: Record<AdminHealthMetric['status'], string> = {
  ok: '正常',
  warn: '注意',
  error: '有问题',
};

const AdminHealthPanel = ({ password }: AdminHealthPanelProps) => {
  const healthQuery = useQuery({
    queryKey: ['wenyan', 'adminHealth', password],
    queryFn: () => wenyan.adminFetchHealth(password),
    enabled: !!password,
    retry: false,
  });

  const metricClass = (status: AdminHealthMetric['status']) =>
    `rounded-xl border px-3 py-2 ${STATUS_STYLE[status]}`;

  return (
    <div className="space-y-4">
      <Panel>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <ShieldCheck className="size-4 text-wy-primary" />
              数据健康自检
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-wy-muted">
              一屏看完口径类问题：未结束练习、零作答记录、重名学生、题量口径、孤儿行、改题留痕。
              只读检查，不会改动任何数据。
            </p>
          </div>
          <PrimaryButton
            type="button"
            tone="secondary"
            className="shrink-0"
            onClick={() => healthQuery.refetch()}
            disabled={healthQuery.isFetching}
          >
            <RefreshCw className={`size-4 ${healthQuery.isFetching ? 'animate-spin' : ''}`} />
            重新检查
          </PrimaryButton>
        </div>

        {healthQuery.data ? (
          <p className="mt-2 text-[11px] text-wy-muted">
            检查时间：{new Date(healthQuery.data.generatedAt).toLocaleString('zh-CN')}
          </p>
        ) : null}
      </Panel>

      {healthQuery.isLoading ? <LoadingSkeleton /> : null}

      {healthQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(healthQuery.error, '自检数据加载失败，请重试')}
          onRetry={() => healthQuery.refetch()}
        />
      ) : null}

      {healthQuery.data ? (
        <>
          <Panel
            className={
              healthQuery.data.issues.length === 0
                ? 'border-wy-success/30 bg-wy-success/10'
                : 'border-wy-danger/40 bg-wy-danger/10'
            }
          >
            <div className="flex items-start gap-2">
              {healthQuery.data.issues.length === 0 ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-wy-success" />
              ) : (
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-wy-danger" />
              )}
              <div className="min-w-0">
                <p
                  className={`text-sm font-semibold ${
                    healthQuery.data.issues.length === 0 ? 'text-wy-success' : 'text-wy-danger'
                  }`}
                >
                  {healthQuery.data.issues.length === 0
                    ? '没有发现需要处理的问题'
                    : `发现 ${healthQuery.data.issues.length} 个问题`}
                </p>
                {healthQuery.data.issues.length > 0 ? (
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-relaxed text-wy-danger">
                    {healthQuery.data.issues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          </Panel>

          <div className="space-y-3">
            {healthQuery.data.metrics.map((metric) => (
              <div key={metric.key} className={metricClass(metric.status)}>
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold">{metric.label}</p>
                  <span className="shrink-0 rounded-lg bg-black/20 px-2 py-0.5 text-[11px] font-semibold">
                    {STATUS_LABEL[metric.status]}
                  </span>
                </div>
                <p className="tnum mt-1 text-sm">{metric.value}</p>
                <p className="mt-1 text-[11px] opacity-80">期望：{metric.expected}</p>
                <p className="mt-1 text-xs leading-relaxed text-wy-muted">{metric.hint}</p>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
};

export default AdminHealthPanel;
