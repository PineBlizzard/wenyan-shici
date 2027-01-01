import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { wenyan } from '@client/src/api';
import type { ClassWrongQuestion } from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { STALE_TIME } from '@/lib/query-options';
import { useStudentSession } from '@/hooks/use-student-session';
import Panel from '@/components/wenyan/Panel';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import EmptyState from '@/components/wenyan/EmptyState';

/**
 * 班级错题本主体（决策 118）。
 *
 * 从原 `ClassWrongPage`（143 行）整段搬来，只去掉 `PageShell` 外壳；
 * `queryKey` / `staleTime` 原样保留（R16：切 tab 走缓存）。
 */
const ClassWrongPanel = () => {
  const session = useStudentSession();
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const wrongQuery = useQuery({
    queryKey: ['wenyan', 'classWrong', session?.studentId],
    queryFn: () => wenyan.fetchClassWrongQuestions(session?.studentId ?? ''),
    enabled: !!session,
    staleTime: STALE_TIME.classWrong,
  });

  if (!session) return null;

  const handleToggle = (questionId: number) => {
    setExpandedId((prev) => (prev === questionId ? null : questionId));
  };

  return (
    <div>
      <p className="mb-3 text-xs text-wy-muted">
        全班错误作答按题聚合，错的人越多排越前
      </p>

      {wrongQuery.isLoading ? <LoadingSkeleton /> : null}

      {wrongQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(wrongQuery.error, '班级错题加载失败，请重试')}
          onRetry={() => wrongQuery.refetch()}
        />
      ) : null}

      {wrongQuery.data && wrongQuery.data.length === 0 ? (
        <EmptyState
          title="全班还没有错题记录"
          description="出现错误作答后，这里会展示全班错得最多的题目。"
        />
      ) : null}

      {wrongQuery.data && wrongQuery.data.length > 0 ? (
        <div className="space-y-3">
          {wrongQuery.data.map((item: ClassWrongQuestion, index: number) => {
            const expanded = expandedId === item.questionId;
            return (
              <Panel key={item.questionId} className="p-0">
                <button
                  type="button"
                  onClick={() => handleToggle(item.questionId)}
                  aria-expanded={expanded}
                  className="flex min-h-[72px] w-full items-start gap-3 p-4 text-left"
                >
                  <span className="tnum mt-0.5 w-6 shrink-0 text-center text-sm font-bold text-wy-muted">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-wy-primary/40 px-2 py-0.5 text-xs font-semibold">
                        {item.word}
                      </span>
                      <span className="rounded-lg bg-wy-danger/20 px-2 py-0.5 text-xs font-semibold text-wy-danger">
                        错了 {item.wrongPeople} 人
                      </span>
                      <span className="text-xs text-wy-muted">
                        共错 {item.wrongTimes} 次
                      </span>
                    </span>
                    <span
                      className={`mt-2 block text-sm leading-relaxed ${
                        expanded ? '' : 'line-clamp-2 text-wy-muted'
                      }`}
                    >
                      {item.stem}
                    </span>
                  </span>
                  {expanded ? (
                    <ChevronUp className="mt-1 size-5 shrink-0 text-wy-muted" />
                  ) : (
                    <ChevronDown className="mt-1 size-5 shrink-0 text-wy-muted" />
                  )}
                </button>

                {expanded ? (
                  <div className="border-t border-white/10 p-4 pt-3">
                    <p className="text-xs text-wy-muted">选项</p>
                    <div className="mt-2 space-y-2">
                      {item.options.map((option, optionIndex) => {
                        const isCorrect = option === item.answer;
                        return (
                          <div
                            key={option}
                            className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-sm leading-relaxed ${
                              isCorrect
                                ? 'border-wy-success/50 bg-wy-success/10 text-white'
                                : 'border-white/10 bg-white/5 text-wy-muted'
                            }`}
                          >
                            <span className="tnum shrink-0 font-semibold">
                              {String.fromCharCode(65 + optionIndex)}.
                            </span>
                            <span className="min-w-0 flex-1 break-words">{option}</span>
                            {isCorrect ? (
                              <Check className="mt-0.5 size-4 shrink-0 text-wy-success" />
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                    <p className="mt-3 text-sm">
                      正确答案：
                      <span className="font-semibold text-wy-success">{item.answer}</span>
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-wy-muted">
                      解析：{item.explain}
                    </p>
                  </div>
                ) : null}
              </Panel>
            );
          })}
        </div>
      ) : null}
    </div>
  );
};

export default ClassWrongPanel;
