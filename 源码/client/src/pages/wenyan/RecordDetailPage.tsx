import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, X } from 'lucide-react';
import { wenyan } from '@client/src/api';
import {
  getSessionModeLabel,
  type AnswerRecordItem,
} from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { backState } from '@/lib/back-target';
import { STALE_TIME } from '@/lib/query-options';
import {
  formatAccuracy,
  formatDateTime,
  formatDuration,
} from '@/lib/wenyan';
import { resumePracticeSession } from '@/lib/quiz-flow';
import { useStudentSession } from '@/hooks/use-student-session';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import EmptyState from '@/components/wenyan/EmptyState';
import PrimaryButton from '@/components/wenyan/PrimaryButton';

const RecordDetailPage = () => {
  const session = useStudentSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const location = useLocation();
  const { sessionId } = useParams<{ sessionId: string }>();

  const detailQuery = useQuery({
    queryKey: ['wenyan', 'sessionDetail', sessionId],
    queryFn: () =>
      wenyan.fetchStudentSessionDetail(session?.studentId ?? '', sessionId ?? ''),
    enabled: !!session && !!sessionId,
    staleTime: STALE_TIME.sessionDetail,
  });

  const resumeMutation = useMutation({
    // 决策 228：记录详情续的是用户点开的这一局，游戏局（combo / timed / match）也要能续
    mutationFn: () =>
      resumePracticeSession(session?.studentId ?? '', sessionId ?? '', true),
    retry: false,
    onSuccess: (state) => {
      if (state) {
        navigate('/quiz');
        return;
      }
      toast.error('这次练习已结束');
      void detailQuery.refetch();
      void queryClient.invalidateQueries({
        queryKey: ['wenyan', 'sessions', session?.studentId],
      });
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '继续练习失败，请重试'));
    },
  });

  const abandonMutation = useMutation({
    mutationFn: () =>
      wenyan.finishPractice(session?.studentId ?? '', sessionId ?? ''),
    retry: false,
    onSuccess: () => {
      toast.success('已放弃这次练习');
      void detailQuery.refetch();
      void queryClient.invalidateQueries({
        queryKey: ['wenyan', 'sessions', session?.studentId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['wenyan', 'unfinished', session?.studentId],
      });
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '放弃练习失败，请重试'));
    },
  });

  if (!session) {
    return <Navigate to="/" replace />;
  }

  const detail = detailQuery.data;
  const inProgress = !!detail && !detail.endTime;
  const unfinished = !!detail && !inProgress && detail.totalAnswered === 0;

  return (
    <PageShell title="练习详情" subtitle={detail?.scopeText} backTo="/records">
      {detailQuery.isLoading ? <LoadingSkeleton /> : null}

      {detailQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(detailQuery.error, '练习详情加载失败，请重试')}
          onRetry={() => detailQuery.refetch()}
        />
      ) : null}

      {detailQuery.data ? (
        <div className="space-y-3">
          <Panel>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-wy-primary/40 px-2 py-0.5 text-xs font-medium">
                {getSessionModeLabel(detailQuery.data.mode)}
              </span>
              {inProgress ? (
                <span className="rounded-lg border border-wy-info/40 bg-wy-info/15 px-2 py-0.5 text-xs font-semibold text-wy-info">
                  进行中
                </span>
              ) : null}
              {unfinished ? (
                <span className="rounded-lg border border-wy-warning/40 bg-wy-warning/15 px-2 py-0.5 text-xs font-semibold text-wy-warning">
                  未完成
                </span>
              ) : null}
              <span className="text-sm font-semibold">
                {detailQuery.data.scopeText}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-white/5 py-2">
                <p className="text-xs text-wy-muted">正确率</p>
                <p className="tnum mt-0.5 text-lg font-bold text-wy-success">
                  {formatAccuracy(detailQuery.data.accuracy)}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 py-2">
                <p className="text-xs text-wy-muted">答对 / 总题数</p>
                <p className="tnum mt-0.5 text-lg font-bold">
                  {detailQuery.data.correctCount} / {detailQuery.data.totalAnswered}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 py-2">
                <p className="text-xs text-wy-muted">耗时</p>
                <p className="tnum mt-0.5 text-lg font-bold">
                  {formatDuration(detailQuery.data.durationSeconds)}
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs text-wy-muted">
              开始时间：{formatDateTime(detailQuery.data.startTime)}
            </p>
            {inProgress ? (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <PrimaryButton
                  className="min-h-12 w-full text-base"
                  onClick={() => resumeMutation.mutate()}
                  disabled={resumeMutation.isPending || abandonMutation.isPending}
                >
                  {resumeMutation.isPending ? '正在准备…' : '继续作答'}
                </PrimaryButton>
                <PrimaryButton
                  tone="secondary"
                  className="min-h-12 w-full text-base"
                  onClick={() => abandonMutation.mutate()}
                  disabled={resumeMutation.isPending || abandonMutation.isPending}
                >
                  {abandonMutation.isPending ? '正在放弃…' : '放弃这次练习'}
                </PrimaryButton>
              </div>
            ) : null}
          </Panel>

          {detailQuery.data.answers.length === 0 ? (
            <EmptyState
              title={inProgress ? '这次练习还没有作答' : '这次练习没有作答明细'}
              description={
                inProgress
                  ? '继续完成这次练习，已答内容会保留。'
                  : '可能还没有开始答题。'
              }
              action={
                inProgress ? (
                  <PrimaryButton
                    onClick={() => resumeMutation.mutate()}
                    disabled={resumeMutation.isPending}
                  >
                    {resumeMutation.isPending ? '正在准备…' : '继续作答'}
                  </PrimaryButton>
                ) : (
                  <PrimaryButton asChild>
                    <Link to="/select">去刷题</Link>
                  </PrimaryButton>
                )
              }
            />
          ) : (
            detailQuery.data.answers.map((answer: AnswerRecordItem, index: number) => (
              <Panel key={answer.questionId} className="p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-wy-muted">第 {index + 1} 题</span>
                    <Link
                      to={`/dictionary/${encodeURIComponent(answer.word)}`}
                      state={backState(location)}
                      onClick={(event) => event.stopPropagation()}
                      className="inline-flex min-h-11 items-center rounded-lg bg-wy-primary/40 px-2.5 text-xs font-semibold transition-colors hover:bg-wy-primary/60"
                    >
                      {answer.word}
                    </Link>
                  </div>
                  <span
                    className={`flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold ${
                      answer.isCorrect
                        ? 'bg-wy-success/20 text-wy-success'
                        : 'bg-wy-danger/20 text-wy-danger'
                    }`}
                  >
                    {answer.isCorrect ? (
                      <Check className="size-3.5" />
                    ) : (
                      <X className="size-3.5" />
                    )}
                    {answer.isCorrect ? '正确' : '错误'}
                  </span>
                </div>

                <p className="text-sm font-medium leading-6">{answer.stem}</p>

                <div className="mt-2 space-y-1.5">
                  {answer.options.map((option, optionIndex) => {
                    const isCorrectOption = option === answer.correctAnswer;
                    const isSelectedWrong =
                      option === answer.selectedOption && !answer.isCorrect;
                    return (
                      <div
                        key={option}
                        className={`rounded-lg border px-3 py-2 text-sm leading-relaxed ${
                          isCorrectOption
                            ? 'border-wy-success/50 bg-wy-success/10 text-white'
                            : isSelectedWrong
                              ? 'border-wy-danger/50 bg-wy-danger/10 text-white'
                              : 'border-white/10 bg-white/5 text-wy-muted'
                        }`}
                      >
                        {String.fromCharCode(65 + optionIndex)}. {option}
                        {isCorrectOption ? '（正确答案）' : ''}
                      </div>
                    );
                  })}
                </div>

                <p className="mt-2 text-xs text-wy-muted">
                  你的选择：
                  <span className={answer.isCorrect ? 'text-wy-success' : 'text-wy-danger'}>
                    {answer.selectedOption}
                  </span>
                </p>
                <p className="mt-1 text-xs leading-relaxed text-wy-muted">
                  解析：{answer.explain}
                </p>
                <p className="mt-1 text-xs text-wy-muted">
                  作答时间：{formatDateTime(answer.answeredAt)}
                </p>
              </Panel>
            ))
          )}
        </div>
      ) : null}
    </PageShell>
  );
};

export default RecordDetailPage;
