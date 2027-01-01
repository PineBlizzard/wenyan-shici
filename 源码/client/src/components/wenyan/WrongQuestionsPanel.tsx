import { Link, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import { wenyan } from '@client/src/api';
import type { WrongQuestionItem } from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { backState } from '@/lib/back-target';
import { STALE_TIME } from '@/lib/query-options';
import { formatDateTime } from '@/lib/wenyan';
import { useStudentSession } from '@/hooks/use-student-session';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import EmptyState from '@/components/wenyan/EmptyState';
import PrimaryButton from '@/components/wenyan/PrimaryButton';
import QuestionAccordionCard from '@/components/wenyan/QuestionAccordionCard';

/**
 * 个人错题本主体（决策 118）。
 *
 * 逻辑从原 `WrongQuestionsPage`（116 行）整段搬来，只做两件事的差别：
 * ① 去掉 `PageShell` 外壳——标题与返回由 `WrongBookPage` 统一提供；
 * ② 顶部加一颗「错题重做」，把「看错题」和「练错题」接起来。
 *
 * `queryKey` 与 `staleTime` 原样保留：在个人 / 班级 tab 之间来回切时走缓存，不重拉（R16）。
 */
const WrongQuestionsPanel = () => {
  const session = useStudentSession();
  const location = useLocation();

  const wrongQuery = useQuery({
    queryKey: ['wenyan', 'wrongQuestions', session?.studentId],
    queryFn: () => wenyan.fetchWrongQuestions(session?.studentId ?? ''),
    enabled: !!session,
    staleTime: STALE_TIME.wrongQuestions,
  });

  if (!session) return null;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs text-wy-muted">按累计答错次数从多到少排序</p>
        <Link
          to="/wrong-review"
          className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-wy-primary/45 px-3 text-xs font-semibold text-white transition-colors hover:bg-wy-primary/70"
        >
          <RotateCcw className="size-3.5" />
          错题重做
        </Link>
      </div>

      {wrongQuery.isLoading ? <LoadingSkeleton /> : null}

      {wrongQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(wrongQuery.error, '错题本加载失败，请重试')}
          onRetry={() => wrongQuery.refetch()}
        />
      ) : null}

      {wrongQuery.data && wrongQuery.data.length === 0 ? (
        <EmptyState
          title="还没有错题"
          description="答错的题目会长期保留在这里，答对也不会移出。"
          action={
            <PrimaryButton asChild>
              <Link to="/select">开始刷题</Link>
            </PrimaryButton>
          }
        />
      ) : null}

      {wrongQuery.data && wrongQuery.data.length > 0 ? (
        <div className="space-y-3">
          {wrongQuery.data.map((item: WrongQuestionItem) => (
            <QuestionAccordionCard
              key={item.questionId}
              header={
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/dictionary/${encodeURIComponent(item.word)}`}
                      state={backState(location)}
                      onClick={(event) => event.stopPropagation()}
                      className="inline-flex min-h-11 items-center rounded-lg bg-wy-primary/40 px-2.5 text-xs font-semibold transition-colors hover:bg-wy-primary/60"
                    >
                      {item.word}
                    </Link>
                    <span className="rounded-lg bg-wy-danger/20 px-2 py-0.5 text-xs font-semibold text-wy-danger">
                      错 {item.wrongCount} 次
                    </span>
                    <span className="rounded-lg bg-white/10 px-2 py-0.5 text-xs text-wy-muted">
                      对 {item.correctCount} 次
                    </span>
                    {item.source === 'import' ? (
                      <span className="rounded-lg bg-wy-info/20 px-2 py-0.5 text-xs font-semibold text-wy-info">
                        桌面版导入
                      </span>
                    ) : null}
                    <span className="text-xs text-wy-muted">
                      最近答错：{formatDateTime(item.lastWrongAt)}
                    </span>
                  </div>
                  {/* R5-2：来源小字只是注解，不参与排序。
                      没有来源行时有话直说：导入题标"桌面版导入"，上线前的老错题标"未记录模式"，
                      不猜、不补造。 */}
                  <p className="text-xs text-wy-muted">
                    {item.sources.length > 0
                      ? `来源：${item.sources
                          .map((source) => `${source.modeLabel} ×${source.wrongCount}`)
                          .join(' · ')}`
                      : item.source === 'import'
                        ? '来源：桌面版导入（未记录模式）'
                        : '来源：第五轮上线前的错题，未记录模式'}
                  </p>
                </div>
              }
              stem={item.stem}
              options={item.options}
              answer={item.answer}
              explain={item.explain}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
};

export default WrongQuestionsPanel;
