import { useMemo } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Play } from 'lucide-react';
import { wenyan } from '@client/src/api';
import type {
  DictionarySense,
  QuestionFull,
  SenseMasteryItem,
} from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { useBackTarget } from '@/lib/back-target';
import { STALE_TIME } from '@/lib/query-options';
import { beginPractice, buildResumeQuizState } from '@/lib/quiz-flow';
import { loadQuizState, saveQuizState } from '@/lib/wenyan';
import { useStudentSession } from '@/hooks/use-student-session';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import PrimaryButton from '@/components/wenyan/PrimaryButton';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import QuestionAccordionCard from '@/components/wenyan/QuestionAccordionCard';

interface PracticeVars {
  studentId: string;
  word: string;
  count: number;
}

const DictionaryWordPage = () => {
  const session = useStudentSession();
  const navigate = useNavigate();
  const params = useParams<{ word: string }>();
  const word = String(params.word ?? '').trim();
  // 从哪进来就回哪去（决策 110）：词典 / 答题抽屉 / 地图 / 统计 / 练习详情 / 错题本
  const backTo = useBackTarget('/dictionary');

  const detailQuery = useQuery({
    queryKey: ['wenyan', 'dictionaryWord', word],
    queryFn: () => wenyan.fetchDictionaryWordDetail(word),
    enabled: !!session && !!word,
    staleTime: STALE_TIME.dictionaryWord,
  });

  const masteryQuery = useQuery({
    queryKey: ['wenyan', 'senseMastery', session?.studentId, word],
    queryFn: () => wenyan.fetchSenseMastery(session?.studentId ?? '', word),
    enabled: !!session && !!word,
    staleTime: STALE_TIME.senseMastery,
  });

  const masteryMap = useMemo(() => {
    const map = new Map<string, SenseMasteryItem>();
    (masteryQuery.data?.items ?? []).forEach((item: SenseMasteryItem) => {
      map.set(item.answer, item);
    });
    return map;
  }, [masteryQuery.data]);

  const wrongSenseCount = masteryMap.size;

  const practiceMutation = useMutation({
    mutationFn: async (vars: PracticeVars) => {
      const activeQuiz = loadQuizState(vars.studentId);
      if (activeQuiz) {
        return { resumed: true };
      }
      const unfinished = await wenyan.fetchUnfinishedPractice(vars.studentId);
      if (unfinished) {
        const state = buildResumeQuizState(unfinished, vars.studentId);
        saveQuizState(state);
        return { resumed: true };
      }
      await beginPractice(vars.studentId, {
        mode: 'word',
        word: vars.word,
        count: vars.count,
      });
      return { resumed: false };
    },
    retry: false,
    onSuccess: (result) => {
      if (result.resumed) {
        toast.info('当前有一次未完成的练习，先把它做完');
      }
      navigate('/quiz');
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '开始练习失败，请重试'));
    },
  });

  if (!session) {
    return <Navigate to="/" replace />;
  }

  const handlePractice = () => {
    const detail = detailQuery.data;
    if (!detail || detail.questionCount === 0 || practiceMutation.isPending) {
      return;
    }
    practiceMutation.mutate({
      studentId: session.studentId,
      word: detail.word,
      count: detail.questionCount,
    });
  };

  return (
    <PageShell
      title="实词详情"
      subtitle={detailQuery.data ? `实词「${detailQuery.data.word}」` : '查看义项与例句'}
      backTo={backTo}
    >
      {detailQuery.isLoading ? <LoadingSkeleton /> : null}

      {detailQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(
            detailQuery.error,
            '实词详情加载失败，请重试',
          )}
          onRetry={() => detailQuery.refetch()}
        />
      ) : null}

      {detailQuery.data ? (
        <div className="space-y-5">
          <Panel className="border-wy-primary-hover/40 bg-wy-primary/20">
            <div className="flex items-start gap-3">
              <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-2xl font-bold text-white">
                {detailQuery.data.word}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-bold tracking-tight">
                    {detailQuery.data.word}
                  </h2>
                  <span className="rounded-lg bg-wy-primary/40 px-2 py-0.5 text-xs font-semibold">
                    {detailQuery.data.groupName} {detailQuery.data.wordRange}
                  </span>
                </div>
                <p className="mt-2 text-sm text-wy-muted">
                  共 {detailQuery.data.senseCount} 个义项 ·{' '}
                  {detailQuery.data.questionCount} 道题
                </p>
                {wrongSenseCount > 0 ? (
                  <p className="mt-1 text-xs font-medium text-wy-danger">
                    其中 {wrongSenseCount} 个义项你曾答错，标红的义项要重点背
                  </p>
                ) : null}
              </div>
            </div>
            <PrimaryButton
              className="mt-4 min-h-12 text-base"
              onClick={handlePractice}
              disabled={
                practiceMutation.isPending || detailQuery.data.questionCount === 0
              }
            >
              <Play className="size-4" />
              {practiceMutation.isPending ? '正在准备题目…' : '练这个字'}
            </PrimaryButton>
          </Panel>

          <div className="space-y-5">
            {detailQuery.data.senses.map((sense: DictionarySense) => {
              const mastery = masteryMap.get(sense.answer.trim());
              return (
              <section key={sense.answer} className="space-y-3">
                <div className="flex items-start justify-between gap-3 px-1">
                  <h2 className="min-w-0 flex-1 break-words text-base font-semibold leading-relaxed text-white">
                    {sense.answer}
                  </h2>
                  <span className="shrink-0 rounded-lg bg-wy-warning/20 px-2 py-0.5 text-xs font-semibold text-wy-warning">
                    考过 {sense.examCount} 次
                  </span>
                </div>
                {mastery && mastery.wrongTimes > 0 ? (
                  <div className="flex flex-wrap items-center gap-2 px-1">
                    <span className="rounded-lg bg-wy-danger/20 px-2 py-0.5 text-xs font-semibold text-wy-danger">
                      这个义项你错过 {mastery.wrongTimes} 次
                    </span>
                    {mastery.correctTimes > 0 ? (
                      <span className="text-xs text-wy-muted">
                        后来答对 {mastery.correctTimes} 次
                      </span>
                    ) : (
                      <span className="text-xs text-wy-muted">还没答对过</span>
                    )}
                  </div>
                ) : null}
                <div className="space-y-3">
                  {sense.questions.map((item: QuestionFull) => (
                    <QuestionAccordionCard
                      key={item.id}
                      header={
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-white/10 px-2 py-0.5 text-xs font-semibold text-wy-muted">
                            题目 ID #{item.id}
                          </span>
                          {mastery?.wrongQuestionIds?.includes(item.id) ? (
                            <span className="rounded-lg bg-wy-danger/15 px-2 py-0.5 text-xs font-semibold text-wy-danger">
                              这道你错过
                            </span>
                          ) : null}
                        </div>
                      }
                      stem={item.stem}
                      options={item.options}
                      answer={item.answer}
                      explain={item.explain}
                    />
                  ))}
                </div>
              </section>
              );
            })}
          </div>
        </div>
      ) : null}
    </PageShell>
  );
};

export default DictionaryWordPage;
