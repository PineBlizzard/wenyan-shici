import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Flag,
  XCircle,
} from 'lucide-react';
import { wenyan } from '@client/src/api';
import {
  COMBO_MAX_TIER,
  getSessionModeLabel,
  isGameMode,
  type UnfinishedPracticeResponse,
} from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { buildResumeQuizState } from '@/lib/quiz-flow';
import { decideBoot } from '@/lib/quiz-bootstrap';
import { hapticCorrect, hapticWrong } from '@/lib/haptics';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import {
  clearQuizState,
  finishBeacon,
  formatDateTime,
  loadQuizState,
  QuizState,
  saveLastResult,
  saveQuizState,
  scrollOnFocus,
} from '@/lib/wenyan';
import { useStudentSession } from '@/hooks/use-student-session';
import { useTimedRound } from '@/hooks/use-timed-round';
import { useComboRound } from '@/hooks/use-combo-round';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import OptionButton from '@/components/wenyan/OptionButton';
import PrimaryButton from '@/components/wenyan/PrimaryButton';
import QuizTimer from '@/components/wenyan/QuizTimer';
import QuizHud from '@/components/wenyan/QuizHud';
import ComboHud from '@/components/wenyan/ComboHud';
import PreviousQuestionPanel from '@/components/wenyan/PreviousQuestionPanel';
import WordSenseDrawer from '@/components/wenyan/WordSenseDrawer';
import EmptyState from '@/components/wenyan/EmptyState';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import { Textarea } from '@/components/ui/textarea';

const REPORT_QUICK_TAGS: string[] = ['答案错误', '解析不通顺', '选项有问题'];

/**
 * 答题页。
 *
 * 这里只留"四张脸 + 提交 + 结算"：加载 / 已结束 / 要不要续做 / 正经答题。
 * 各玩法的运行态已经各自外移，改档位不用再读渲染，改渲染不用再读档位——
 *  - 限时冲刺的连击与加减时：`hooks/use-timed-round.ts`
 *  - 连击闯关的档位与通关：`hooks/use-combo-round.ts`（状态机仍在 `lib/combo.ts`）
 *  - 上一题解析那一大块：`components/wenyan/PreviousQuestionPanel.tsx`
 *  - 开局四种结局的判定：`lib/quiz-bootstrap.ts`
 */
const QuizPage = () => {
  const session = useStudentSession();
  const navigate = useNavigate();
  const [quiz, setQuiz] = useState<QuizState | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [endedSessionId, setEndedSessionId] = useState<string | null>(null);
  const [endedMode, setEndedMode] = useState<string | null>(null);
  const [resumeChoice, setResumeChoice] = useState<UnfinishedPracticeResponse | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportNote, setReportNote] = useState('');
  const [previousOpen, setPreviousOpen] = useState(false);
  const [senseWord, setSenseWord] = useState<string | null>(null);

  const finishedRef = useRef(false);
  const autoFinishRef = useRef(false);
  const nextRef = useRef<() => boolean>(() => false);

  const initialLocalQuiz = useMemo(
    () => (session ? loadQuizState(session.studentId) : null),
    [session],
  );

  // 限时局的倒计时从服务端开局时间反算（决策 90 + 91）：
  // 剩余 = base − 实际流逝 + 已挣加时 − 已扣时间。刷新后如果这一局还开着
  // （beacon 没发出去），时间不会重给满，扣掉的秒数也不会白还。
  const timedAdjMs = (quiz?.timedBonusMs ?? 0) - (quiz?.timedPenaltyMs ?? 0);
  const timedInitialRemainingSec = useMemo(() => {
    if (!quiz || quiz.mode !== 'timed') return undefined;
    const startMs = Date.parse(quiz.startTime);
    if (!Number.isFinite(startMs)) return undefined;
    const baseMs = (quiz.timedBaseSec ?? 60) * 1000;
    return Math.max(0, Math.ceil((baseMs - (Date.now() - startMs) + timedAdjMs) / 1000));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz?.sessionId, quiz?.mode, quiz?.startTime, quiz?.timedBaseSec, timedAdjMs]);

  // 决策 115：三个游戏模式在答题页都看得见自己这一局；主菜单仍看不见
  const isLocalGame = initialLocalQuiz ? isGameMode(initialLocalQuiz.mode) : false;

  // 限时局的连击 / 加减时 / 时间到：只在 timed 局里生效，别的模式里是空转
  const timedRound = useTimedRound({
    mode: quiz?.mode,
    onDelta: (delta) =>
      setQuiz((prev) =>
        prev
          ? {
              ...prev,
              timedBonusMs:
                delta.bonusMs === undefined ? prev.timedBonusMs : (prev.timedBonusMs ?? 0) + delta.bonusMs,
              timedPenaltyMs:
                delta.penaltyMs === undefined
                  ? prev.timedPenaltyMs
                  : (prev.timedPenaltyMs ?? 0) + delta.penaltyMs,
            }
          : prev,
      ),
  });

  // 连击闯关的档位 / 通关：档位要跟着本地状态一起落盘，所以写回 quiz 由这里给
  const comboRound = useComboRound({
    mode: quiz?.mode,
    sessionId: quiz?.sessionId,
    studentId: session?.studentId,
    tier: quiz?.comboTier,
    progress: quiz?.comboProgress,
    streak: quiz?.comboStreak,
    onProgressChange: (next) =>
      setQuiz((prev) =>
        prev
          ? {
              ...prev,
              comboTier: next.tier,
              comboProgress: next.progress,
              comboStreak: next.streak,
            }
          : prev,
      ),
  });

  // 离场统一走 guard（决策 111）：游戏局先结算再走，老四样保留续做卡
  const { onBack, onHome } = useLeaveGuard({
    mode: quiz?.mode,
    sessionId: quiz?.sessionId,
    studentId: session?.studentId,
  });

  const unfinishedQuery = useQuery({
    queryKey: [
      'wenyan',
      'unfinished',
      session?.studentId,
      initialLocalQuiz?.sessionId ?? 'latest',
      isLocalGame ? 'withGames' : 'default',
    ],
    queryFn: () =>
      wenyan.fetchUnfinishedPractice(
        session?.studentId ?? '',
        initialLocalQuiz?.sessionId,
        // 游戏局只有答题页自己看得见（决策 90 / 115）；主菜单仍按决策 83 排除
        isLocalGame,
      ),
    enabled: !!session,
    retry: false,
  });

  useEffect(() => {
    if (!session || initialized || !unfinishedQuery.isSuccess) return;
    const decision = decideBoot(loadQuizState(session.studentId), unfinishedQuery.data ?? null);
    if (decision.kind === 'ready') {
      setQuiz(decision.quiz);
    } else if (decision.kind === 'ended') {
      // 服务端说这局已经不在了（已结算 / beacon 已收 / 被 onlyMode 收尾）
      clearQuizState();
      setEndedMode(decision.mode);
      setEndedSessionId(decision.sessionId);
    } else if (decision.kind === 'ask') {
      setResumeChoice(decision.server);
    }
    setInitialized(true);
  }, [session, initialized, unfinishedQuery.isSuccess, unfinishedQuery.data]);

  useEffect(() => {
    if (quiz) saveQuizState(quiz);
  }, [quiz]);

  const total = quiz?.questions.length ?? 0;
  const currentQuestion = useMemo(
    () => (quiz ? quiz.questions[quiz.currentIndex] : undefined),
    [quiz],
  );
  const currentAnswer = useMemo(
    () => (quiz && currentQuestion ? quiz.answers[String(currentQuestion.id)] : undefined),
    [quiz, currentQuestion],
  );
  const previousQuestion = useMemo(
    () =>
      quiz && quiz.currentIndex > 0
        ? quiz.questions[quiz.currentIndex - 1]
        : undefined,
    [quiz],
  );
  const previousAnswer = useMemo(
    () =>
      quiz && previousQuestion
        ? quiz.answers[String(previousQuestion.id)]
        : undefined,
    [quiz, previousQuestion],
  );

  useEffect(() => {
    setReportOpen(false);
    setReportNote('');
    setPreviousOpen(false);
  }, [currentQuestion?.id]);
  const correctCount = useMemo(
    () => (quiz ? Object.values(quiz.answers).filter((item) => item.isCorrect).length : 0),
    [quiz],
  );

  const answerMutation = useMutation({
    mutationFn: (payload: { questionId: number; selectedOption: string }) =>
      wenyan.submitAnswer(
        session?.studentId ?? '',
        quiz?.sessionId ?? '',
        payload,
      ),
    retry: false,
    onSuccess: (result, variables) => {
      // 触感紧跟判分结果，不做 30ms 以上长振（决策 112）
      if (result.isCorrect) {
        hapticCorrect();
      } else {
        hapticWrong();
      }
      // 小文探头（方案 5.3）：答对蹦一下、答错歪头不说话；
      // 只有真入账（creditGained === 1）才飘「+1 学分」，重复题不飘（决策 179）
      window.dispatchEvent(
        new CustomEvent('wy-pet-peek', {
          detail: result.isCorrect
            ? { mood: 'happy', float: result.creditGained === 1 ? '+1 学分' : '' }
            : { mood: 'sad' },
        }),
      );
      setQuiz((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          answers: {
            ...prev.answers,
            [String(variables.questionId)]: {
              selectedOption: variables.selectedOption,
              isCorrect: result.isCorrect,
              wrongCount: result.wrongCount,
              correctAnswer: result.correctAnswer,
              explain: result.explain,
              creditGained: result.creditGained,
              creditReason: result.creditReason,
              alreadyAnswered: result.alreadyAnswered,
            },
          },
        };
      });
      // 限时局：连击、加减时、写回本地状态；连击局：升档回档、通关标志
      timedRound.onAnswer(result.isCorrect);
      comboRound.onAnswer(result.isCorrect);
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '提交答案失败，请重试'));
    },
  });

  const reportMutation = useMutation({
    mutationFn: (payload: { questionId: number; note: string }) =>
      wenyan.reportQuestion(
        session?.studentId ?? '',
        payload.questionId,
        payload.note,
      ),
    retry: false,
    onSuccess: (result, payload) => {
      setQuiz((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          reported: { ...prev.reported, [String(payload.questionId)]: true },
          reportNotes: {
            ...(prev.reportNotes ?? {}),
            [String(payload.questionId)]: result.note,
          },
        };
      });
      setReportOpen(false);
      setReportNote('');
      toast.success('已提交反馈，管理端会看到这道题');
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '标记失败，请重试'));
    },
  });

  const finishMutation = useMutation({
    mutationFn: () =>
      wenyan.finishPractice(session?.studentId ?? '', quiz?.sessionId ?? ''),
    retry: false,
    onSuccess: (summary) => {
      finishedRef.current = true;
      if (quiz?.mode === 'timed') {
        saveLastResult(summary, { timed: timedRound.commitMeta() });
      } else if (quiz?.mode === 'combo') {
        saveLastResult(summary, { combo: comboRound.commitMeta() });
      } else {
        saveLastResult(summary);
      }
      clearQuizState();
      navigate('/result', { replace: true });
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '结算失败，请重试'));
    },
  });

  // 时间到：先等在途的那次提交落地，再结算（未提交的题不计入，以服务端收到为准）
  useEffect(() => {
    if (!timedRound.timeUp) return;
    if (answerMutation.isPending) return;
    if (autoFinishRef.current || finishedRef.current || finishMutation.isPending) return;
    autoFinishRef.current = true;
    finishMutation.mutate();
  }, [timedRound.timeUp, answerMutation.isPending, finishMutation.isPending]);

  // 达成 D8（连击闯关通关）：同样等提交落地再结算，不然最后一题会漏记
  useEffect(() => {
    if (!comboRound.cleared) return;
    if (answerMutation.isPending) return;
    if (autoFinishRef.current || finishedRef.current || finishMutation.isPending) return;
    autoFinishRef.current = true;
    finishMutation.mutate();
  }, [comboRound.cleared, answerMutation.isPending, finishMutation.isPending]);

  // 关页面/崩溃兜底：beacon 走 query 传 studentId（sendBeacon 设不了请求头）。
  // **只对限时局**（决策 122）：pagehide 分不出"真关页"和"F5 刷新"，
  // 挂到连击局就等于"刷新即结算"（A16 实测就是这么挂的）。
  // 连击局关页靠"开新局收同模式上一局"兜底，代价是最坏留一条 end_time 为 NULL
  // 的未结束记录——决策 116 已明确接受（风险 R13）。
  useEffect(() => {
    if (!quiz || quiz.mode !== 'timed' || !session) return;
    const handlePageHide = () => {
      if (finishedRef.current) return;
      finishBeacon(quiz.sessionId, session.studentId);
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => window.removeEventListener('pagehide', handlePageHide);
  }, [quiz, session]);

  const abandonMutation = useMutation({
    mutationFn: () =>
      wenyan.finishPractice(
        session?.studentId ?? '',
        resumeChoice?.sessionId ?? '',
      ),
    retry: false,
    onSuccess: () => {
      clearQuizState();
      setResumeChoice(null);
      toast.success('已放弃这次练习');
      navigate('/menu', { replace: true });
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '放弃练习失败，请重试'));
    },
  });

  const handleResume = () => {
    if (!resumeChoice || !session) return;
    const state = buildResumeQuizState(resumeChoice, session.studentId);
    saveQuizState(state);
    setResumeChoice(null);
    setQuiz(state);
  };

  nextRef.current = () => {
    if (!quiz || !currentQuestion || !currentAnswer) return false;
    if (finishMutation.isPending) return false;
    if (quiz.currentIndex < quiz.questions.length - 1) {
      setQuiz({ ...quiz, currentIndex: quiz.currentIndex + 1 });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return true;
    }
    // 题池答完（不是时间到）：结算页要说明"本轮题目已答完"（决策 84）
    if (quiz.mode === 'timed') timedRound.markExhausted();
    finishMutation.mutate();
    return true;
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' && event.key !== ' ') return;
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
        return;
      }
      if (nextRef.current()) {
        event.preventDefault();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (!session) {
    return <Navigate to="/" replace />;
  }

  if (unfinishedQuery.isLoading) {
    return (
      <PageShell title="答题" backTo="/menu">
        <LoadingSkeleton />
      </PageShell>
    );
  }

  if (unfinishedQuery.isError) {
    return (
      <PageShell title="答题" backTo="/menu">
        <ErrorState
          message={getApiErrorMessage(
            unfinishedQuery.error,
            '练习状态加载失败，请重试',
          )}
          onRetry={() => unfinishedQuery.refetch()}
        />
      </PageShell>
    );
  }

  if (!initialized) {
    return (
      <PageShell title="答题" backTo="/menu">
        <LoadingSkeleton />
      </PageShell>
    );
  }

  if (endedSessionId) {
    const endedGame = endedMode !== null && isGameMode(endedMode);
    const endedLabel = endedMode ? getSessionModeLabel(endedMode) : '练习';
    return (
      <PageShell title="答题" backTo="/menu">
        <Panel className="p-4 text-center">
          <p className="text-base font-semibold">
            {endedGame ? `这一局${endedLabel}已结算` : '上次练习已结束'}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-wy-muted">
            {endedMode === 'timed'
              ? '限时局不留断点：刷新页面、切走或返回都会立刻结算，不能靠刷新重来。想再来一局请回游戏模式重新开。'
              : endedGame
                ? '这一局已经被收尾了（比如你在别处又开了一局连击闯关，上一局会被收掉）。想再打请回游戏模式重新开。'
                : '这次练习已经结算或已超时收尾，不能继续作答。'}
          </p>
          <div className="mt-4 space-y-2">
            <PrimaryButton asChild>
              <Link to={`/records/${endedSessionId}`}>查看那次练习详情</Link>
            </PrimaryButton>
            {endedGame ? (
              <PrimaryButton asChild>
                <Link to="/games">再开一局</Link>
              </PrimaryButton>
            ) : null}
            <PrimaryButton tone="secondary" asChild>
              <Link to="/menu">返回主菜单</Link>
            </PrimaryButton>
          </div>
        </Panel>
      </PageShell>
    );
  }

  if (resumeChoice) {
    return (
      <PageShell title="答题" backTo="/menu">
        <Panel className="p-4">
          <h2 className="text-base font-semibold">发现一次未完成的练习</h2>
          <p className="mt-1 text-sm text-wy-muted">
            是否继续上次未完成的练习？
          </p>
          <div className="mt-3 space-y-1.5 text-sm">
            <p>范围：{resumeChoice.scopeText}</p>
            <p className="text-wy-muted">
              开始时间：{formatDateTime(resumeChoice.startTime)}
            </p>
            <p className="tnum text-wy-muted">
              已答 {resumeChoice.answered.length} 道 / 共{' '}
              {resumeChoice.plannedCount} 道
            </p>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <PrimaryButton
              onClick={handleResume}
              disabled={abandonMutation.isPending}
            >
              继续这次练习
            </PrimaryButton>
            <PrimaryButton
              tone="secondary"
              disabled={abandonMutation.isPending}
              onClick={() => abandonMutation.mutate()}
            >
              {abandonMutation.isPending ? '正在放弃…' : '放弃这次练习'}
            </PrimaryButton>
          </div>
        </Panel>
      </PageShell>
    );
  }

  if (!quiz || !currentQuestion) {
    return (
      <PageShell title="答题" backTo="/menu">
        <EmptyState
          title="当前没有进行中的练习"
          description="回到首页选择练习范围，开始一组新的题目。"
          action={
            <Link
              to="/menu"
              className="flex min-h-11 w-full items-center justify-center rounded-xl bg-wy-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-wy-primary-hover"
            >
              返回主菜单
            </Link>
          }
        />
      </PageShell>
    );
  }

  const isLast = quiz.currentIndex >= quiz.questions.length - 1;
  const isTimed = quiz.mode === 'timed';
  const isCombo = quiz.mode === 'combo';
  const timeUp = timedRound.timeUp;
  const comboCleared = comboRound.cleared;
  const reported = !!quiz.reported[String(currentQuestion.id)];
  const submittedNote = quiz.reportNotes?.[String(currentQuestion.id)] ?? '';

  const handleSelect = (option: string) => {
    // 通关那一题提交后到结算之间，别让人继续点（否则会撞"已结束"）
    if (currentAnswer || answerMutation.isPending || timeUp || comboCleared) return;
    answerMutation.mutate({
      questionId: currentQuestion.id,
      selectedOption: option,
    });
  };

  const handleOpenReport = () => {
    if (reported || reportMutation.isPending) return;
    setReportOpen(true);
  };

  const handleQuickTag = (tag: string) => {
    setReportNote((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return tag;
      if (trimmed.includes(tag)) return prev;
      return `${trimmed}；${tag}`.slice(0, 200);
    });
  };

  const handleSubmitReport = () => {
    if (reported || reportMutation.isPending) return;
    reportMutation.mutate({
      questionId: currentQuestion.id,
      note: reportNote.trim(),
    });
  };

  const handleNext = () => {
    nextRef.current();
  };

  const getOptionState = (option: string): 'idle' | 'correct' | 'wrong' | 'muted' => {
    if (!currentAnswer) return 'idle';
    if (option === currentAnswer.correctAnswer) return 'correct';
    if (option === currentAnswer.selectedOption && !currentAnswer.isCorrect) return 'wrong';
    return 'muted';
  };

  return (
    <PageShell
      title={quiz.scopeText || '答题'}
      subtitle={`共 ${total} 题`}
      onBack={onBack}
      onHome={onHome}
    >
      {isTimed ? (
        <QuizTimer
          ref={timedRound.timerRef}
          baseSec={quiz.timedBaseSec ?? 60}
          initialRemainingSec={timedInitialRemainingSec}
          initialBonusSec={Math.max(0, (quiz.timedBonusMs ?? 0) / 1000)}
          stopped={timeUp || finishMutation.isPending}
          onExpire={timedRound.expire}
        />
      ) : null}

      {isCombo ? (
        <ComboHud progress={comboRound.state} best={comboRound.best} resumed={comboRound.resumed} />
      ) : null}

      {timeUp ? (
        <Panel className="mb-3 border-wy-warning/40 bg-wy-warning/10">
          <p className="text-sm font-semibold text-wy-warning">时间到，正在结算…</p>
          <p className="mt-1 text-xs leading-relaxed text-wy-muted">
            已提交的题都算数；还没提交的那道题不计入，也不会倒扣时间。
          </p>
        </Panel>
      ) : null}

      {comboCleared ? (
        <Panel className="mb-3 border-wy-success/40 bg-wy-success/10">
          <p className="text-sm font-semibold text-wy-success">
            已达成 D{COMBO_MAX_TIER}，正在结算…
          </p>
          <p className="mt-1 text-xs leading-relaxed text-wy-muted">
            这一题已经计入，剩下的题不用答了。
          </p>
        </Panel>
      ) : null}

      {previousQuestion && previousAnswer ? (
        <PreviousQuestionPanel
          index={quiz.currentIndex}
          question={previousQuestion}
          answer={previousAnswer}
          open={previousOpen}
          onToggle={() => setPreviousOpen((open) => !open)}
        />
      ) : null}

      <QuizHud
        current={quiz.currentIndex + 1}
        total={total}
        correctCount={correctCount}
        combo={isTimed ? timedRound.combo : undefined}
      />

      <Panel className="mb-3">
        <div className="mb-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSenseWord(currentQuestion.word)}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-wy-primary/45 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-wy-primary/70"
            aria-label={`速查「${currentQuestion.word}」义项`}
          >
            {currentQuestion.word}
            <span className="text-[10px] font-normal text-white/70">查义项</span>
          </button>
          <span className="text-xs text-wy-muted">
            第 {currentQuestion.groupNo} 组
          </span>
          {/* 有篇目的题才给「看原文」；11 道无篇目题 workId 为 null（不是空串） */}
          {currentQuestion.workId ? (
            <Link
              to={`/works/${currentQuestion.workId}?qid=${currentQuestion.id}`}
              state={{ backTo: '/quiz' }}
              className="ml-auto inline-flex min-h-11 items-center gap-1 rounded-lg bg-white/8 px-2.5 text-xs font-medium text-wy-muted transition-colors hover:bg-white/14 hover:text-white"
            >
              <BookOpen className="size-3.5" />
              看原文
            </Link>
          ) : null}
        </div>
        <h2 className="text-base font-medium leading-7">
          {currentQuestion.stem}
        </h2>
      </Panel>

      <div className="mb-3 space-y-3">
        {currentQuestion.shuffledOptions.map((option, index) => (
          <OptionButton
            key={option}
            index={index}
            text={option}
            state={getOptionState(option)}
            disabled={!!currentAnswer || answerMutation.isPending || timeUp || comboCleared}
            onClick={() => handleSelect(option)}
          />
        ))}
      </div>

      {answerMutation.isPending ? (
        <p className="mb-3 text-center text-xs text-wy-muted">正在判分…</p>
      ) : null}

      {answerMutation.isError ? (
        <Panel className="mb-3 border-wy-danger/40 bg-wy-danger/10">
          <p className="text-sm text-wy-danger">
            {getApiErrorMessage(answerMutation.error, '答案提交失败，请重试')}
          </p>
          {answerMutation.variables ? (
            <button
              type="button"
              onClick={() => {
                if (answerMutation.variables) {
                  answerMutation.mutate(answerMutation.variables);
                }
              }}
              className="mt-2 min-h-11 rounded-xl bg-wy-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-wy-primary-hover"
            >
              重试
            </button>
          ) : null}
        </Panel>
      ) : null}

      {currentAnswer ? (
        <div className="space-y-3">
          <Panel
            className={`border ${
              currentAnswer.isCorrect
                ? 'border-wy-success/40 bg-wy-success/10'
                : 'border-wy-danger/40 bg-wy-danger/10'
            }`}
          >
            <div className="flex items-center gap-2">
              {currentAnswer.isCorrect ? (
                <CheckCircle2 className="size-5 text-wy-success" />
              ) : (
                <XCircle className="size-5 text-wy-danger" />
              )}
              <p
                className={`text-base font-semibold ${
                  currentAnswer.isCorrect ? 'text-wy-success' : 'text-wy-danger'
                }`}
              >
                {currentAnswer.isCorrect ? '回答正确' : '回答错误'}
              </p>
            </div>

            {!currentAnswer.isCorrect ? (
              <p className="mt-2 text-sm">
                正确答案：
                <span className="font-semibold text-wy-success">
                  {currentAnswer.correctAnswer}
                </span>
              </p>
            ) : null}

            <p className="mt-2 text-sm leading-relaxed text-wy-muted">
              解析：{currentAnswer.explain}
            </p>

            {/* 答对但没入账：按服务端给的原因分两种说法，别让学生以为是 bug */}
            {currentAnswer.isCorrect && currentAnswer.creditGained === 0 ? (
              <p className="mt-2 text-[11px] leading-relaxed text-wy-muted">
                {currentAnswer.creditReason === 'daily_cap'
                  ? '今天的学分已到上限（200），明日再答会重新计分（答对仍计入本局成绩）。'
                  : '本题今天已计过 1 学分，这一次不再加分（答对仍计入本局成绩）。'}
              </p>
            ) : null}

            <p className="mt-3 flex items-center gap-1.5 text-xs text-wy-warning">
              <AlertTriangle className="size-4" />
              本题你已错 {currentAnswer.wrongCount} 次
            </p>

            {reported ? (
              <div className="mt-3 rounded-xl border border-wy-success/30 bg-wy-success/10 p-3">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-wy-success">
                  <Flag className="size-4" />
                  已标记，感谢反馈
                </p>
                <p className="mt-1.5 break-words text-xs leading-relaxed text-wy-muted">
                  你的备注：{submittedNote || '未填备注'}
                </p>
              </div>
            ) : reportOpen ? (
              <div className="mt-3 rounded-xl border border-white/10 bg-white/5 p-3">
                <p className="text-sm font-semibold text-white">这道题哪里有问题？</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {REPORT_QUICK_TAGS.map((tag: string) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleQuickTag(tag)}
                      className="min-h-11 rounded-xl border border-white/15 bg-white/5 px-3 text-sm text-wy-muted transition-colors hover:border-wy-primary-hover/60 hover:bg-white/10 hover:text-white"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
                <div className="mt-2">
                  <Textarea
                    id="reportNote"
                    value={reportNote}
                    onChange={(event) =>
                      setReportNote(event.target.value.slice(0, 200))
                    }
                    onFocus={scrollOnFocus}
                    maxLength={200}
                    rows={3}
                    placeholder="可以补充具体问题，选填"
                    className="wy-input min-h-[96px] w-full resize-none !py-2"
                  />
                  <div className="mt-1 flex items-center justify-between text-xs text-wy-muted">
                    <label htmlFor="reportNote">备注（选填）</label>
                    <span className="tnum">{reportNote.length}/200</span>
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <PrimaryButton
                    type="button"
                    tone="secondary"
                    onClick={() => {
                      setReportOpen(false);
                      setReportNote('');
                    }}
                    disabled={reportMutation.isPending}
                  >
                    取消
                  </PrimaryButton>
                  <PrimaryButton
                    type="button"
                    onClick={handleSubmitReport}
                    disabled={reportMutation.isPending}
                  >
                    {reportMutation.isPending ? '正在提交…' : '提交反馈'}
                  </PrimaryButton>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleOpenReport}
                className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-sm text-wy-muted transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Flag className="size-4" />
                标记本题题库存在错误
              </button>
            )}
          </Panel>

          <PrimaryButton
            className="min-h-12 text-base"
            onClick={handleNext}
            disabled={finishMutation.isPending || timeUp}
          >
            {finishMutation.isPending
              ? '正在结算…'
              : timeUp
                ? '时间到'
                : isLast
                  ? isTimed || isCombo
                    ? '结束本局'
                    : '查看结果'
                  : '下一题'}
          </PrimaryButton>
        </div>
      ) : null}

      <WordSenseDrawer
        word={senseWord}
        studentId={session?.studentId ?? ''}
        onClose={() => setSenseWord(null)}
      />
    </PageShell>
  );
};

export default QuizPage;
