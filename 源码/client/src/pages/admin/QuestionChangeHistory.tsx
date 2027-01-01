import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, History } from 'lucide-react';
import { wenyan } from '@client/src/api';
import {
  QUESTION_CHANGE_FIELD_LABELS,
  type AdminQuestionChangeLogItem,
  type QuestionChangeField,
} from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { formatDateTime } from '@/lib/wenyan';
import { Skeleton } from '@client/src/components/ui/skeleton';

interface QuestionChangeHistoryProps {
  password: string;
  questionId: number;
  count: number;
}

interface ChangeFieldCompareProps {
  label: string;
  before: string | null;
  after: string;
  changed: boolean;
}

const formatOptions = (options: string[] | null): string | null => {
  if (options === null) return null;
  return options
    .map((option, index) => `${String.fromCharCode(65 + index)}. ${option}`)
    .join('\n');
};

const ChangeFieldCompare = ({
  label,
  before,
  after,
  changed,
}: ChangeFieldCompareProps) => {
  return (
    <div className="rounded-xl border border-white/10 bg-wy-card p-2.5">
      <p className="flex items-center gap-2 text-xs font-semibold text-wy-muted">
        {label}
        {changed ? (
          <span className="rounded-lg bg-wy-warning/15 px-1.5 py-0.5 text-[11px] text-wy-warning">
            已修改
          </span>
        ) : null}
      </p>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="min-w-0 rounded-lg border border-white/5 bg-white/5 p-2">
          <p className="text-[11px] text-wy-muted">改动前</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-white">
            {before === null || before === '' ? '（无）' : before}
          </p>
        </div>
        <div
          className={`min-w-0 rounded-lg border p-2 ${
            changed
              ? 'border-wy-warning/30 bg-wy-warning/5'
              : 'border-white/5 bg-white/5'
          }`}
        >
          <p className="text-[11px] text-wy-muted">改动后</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-white">
            {after === '' ? '（无）' : after}
          </p>
        </div>
      </div>
    </div>
  );
};

const QuestionChangeHistory = ({
  password,
  questionId,
  count,
}: QuestionChangeHistoryProps) => {
  const [open, setOpen] = useState(false);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const logsQuery = useQuery({
    queryKey: ['admin', 'questionChangeLogs', password, questionId],
    queryFn: () => wenyan.adminFetchQuestionChangeLogs(password, questionId),
    enabled: !!password && open,
    retry: false,
  });

  const handleToggleLog = (logId: string) => {
    setExpandedLogId((current) => (current === logId ? null : logId));
  };

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 text-xs text-wy-muted transition-colors hover:border-wy-primary-hover/60 hover:bg-white/10 hover:text-white"
      >
        <span className="flex items-center gap-1.5">
          <History className="size-4" />
          变更历史（{count} 次）
        </span>
        {open ? (
          <ChevronUp className="size-4 shrink-0" />
        ) : (
          <ChevronDown className="size-4 shrink-0" />
        )}
      </button>

      {open ? (
        <div className="mt-2">
          {logsQuery.isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 2 }).map((_item, index) => (
                <Skeleton key={index} className="h-20 rounded-xl bg-white/10" />
              ))}
            </div>
          ) : null}

          {logsQuery.isError ? (
            <div className="rounded-xl border border-wy-danger/30 bg-wy-danger/10 px-3 py-2 text-xs text-wy-danger">
              <p>
                {getApiErrorMessage(logsQuery.error, '变更历史加载失败，请重试')}
              </p>
              <button
                type="button"
                onClick={() => logsQuery.refetch()}
                className="mt-2 min-h-11 rounded-xl border border-wy-danger/40 px-3 text-xs font-semibold text-wy-danger"
              >
                重试
              </button>
            </div>
          ) : null}

          {logsQuery.data && logsQuery.data.length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-wy-muted">
              暂无变更记录
            </p>
          ) : null}

          {logsQuery.data && logsQuery.data.length > 0 ? (
            <div className="space-y-2">
              {logsQuery.data.map((log: AdminQuestionChangeLogItem) => {
                const expanded = expandedLogId === log.id;
                const changedFields = log.changedFields;
                const beforeOptions = formatOptions(log.beforeOptions);
                const afterOptions = formatOptions(log.afterOptions);
                const hasField = (field: QuestionChangeField): boolean =>
                  changedFields.includes(field);
                return (
                  <div
                    key={log.id}
                    className="rounded-xl border border-white/10 bg-white/5"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleLog(log.id)}
                      aria-expanded={expanded}
                      className="flex min-h-11 w-full items-start justify-between gap-2 px-3 py-2 text-left"
                    >
                      <span className="min-w-0 flex-1 space-y-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-white">
                            {formatDateTime(log.createdAt)}
                          </span>
                          <span className="rounded-lg bg-white/10 px-2 py-0.5 text-[11px] text-wy-muted">
                            {log.operatorName}
                          </span>
                        </span>
                        <span className="block break-words text-xs leading-relaxed text-wy-muted">
                          原因：{log.reason}
                        </span>
                        <span className="flex flex-wrap gap-1.5">
                          {changedFields.map((field) => (
                            <span
                              key={field}
                              className="rounded-lg bg-wy-primary/35 px-2 py-0.5 text-[11px] font-semibold text-white"
                            >
                              {QUESTION_CHANGE_FIELD_LABELS[field]}
                            </span>
                          ))}
                        </span>
                      </span>
                      {expanded ? (
                        <ChevronUp className="mt-0.5 size-4 shrink-0 text-wy-muted" />
                      ) : (
                        <ChevronDown className="mt-0.5 size-4 shrink-0 text-wy-muted" />
                      )}
                    </button>

                    {expanded ? (
                      <div className="space-y-2 border-t border-white/10 p-3">
                        {log.beforeStem === null ? (
                          <p className="rounded-lg border border-wy-info/30 bg-wy-info/10 px-3 py-2 text-xs text-wy-info">
                            新增题目，无改动前内容
                          </p>
                        ) : null}
                        <ChangeFieldCompare
                          label="题干"
                          before={log.beforeStem}
                          after={log.afterStem}
                          changed={hasField('stem')}
                        />
                        <ChangeFieldCompare
                          label="选项"
                          before={beforeOptions}
                          after={afterOptions ?? ''}
                          changed={hasField('options')}
                        />
                        <ChangeFieldCompare
                          label="答案"
                          before={log.beforeAnswer}
                          after={log.afterAnswer}
                          changed={hasField('answer')}
                        />
                        <ChangeFieldCompare
                          label="解析"
                          before={log.beforeExplain}
                          after={log.afterExplain}
                          changed={hasField('explain')}
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

export default QuestionChangeHistory;
