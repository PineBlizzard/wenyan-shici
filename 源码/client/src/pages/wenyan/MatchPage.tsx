import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowRight, Link2, Shuffle } from 'lucide-react';
import {
  MATCH_PAIRS_PER_SCREEN,
  MATCH_SCREEN_COUNT,
  MATCH_TOTAL_PAIRS,
  getSessionModeLabel,
  type MatchSubmitPair,
} from '@shared/api.interface';
import { wenyan } from '@client/src/api';
import { getApiErrorMessage } from '@/lib/api-error';
import { hapticCorrect, hapticWrong } from '@/lib/haptics';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { saveLastResult } from '@/lib/wenyan';
import {
  clearMatchProgress,
  countLinked,
  loadMatchProgress,
  saveMatchProgress,
  type MatchProgress,
} from '@/lib/match';
import { useStudentSession } from '@/hooks/use-student-session';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import PrimaryButton from '@/components/wenyan/PrimaryButton';
import MatchBoard from '@/components/wenyan/MatchBoard';

/** 提交后「下一屏 / 查看结算」的冷静期（方案 5.2：延迟 2.5s 解禁，防连点） */
const NEXT_UNLOCK_MS = 2500;

/**
 * 冷静期剩余时长的显示（决策 132）。
 *
 * 原来写 `Math.ceil(ms/1000)`：2500ms 第一帧就显示「3s」，比真实等待多报半秒。
 * 这里改成一位小数，起点正好是 2.5s、每次 250ms 递减一位，读数和实际等待一致。
 */
const formatLockLeft = (ms: number): string => `${(Math.max(0, ms) / 1000).toFixed(1)}s`;

/**
 * 义项配对（R6-3，方案第 5 节）。
 *
 * 一局三屏、每屏 5 对，同一屏考同一个词；点左边例句再点右边义项就连一条线，
 * 5 对连满才能提交。**判定只认服务端**（决策 3 / 红线 3）：前端只负责"用户连了谁"，
 * 连完把 5 对一次性交上去，拿回逐对的对错再上色。
 *
 * 和 `QuizPage` 是两条腿而不是同一个壳：配对没有"当前题"这个概念，一次提交 5 对、
 * 一次判定 5 对、一屏一页，塞进 QuizPage 只会变成第二个 1030 行。
 * 结算复用 `ResultPage` 的 `match` 分支（决策 127），所以打完这 3 屏仍然走 `/result`。
 */
const MatchPage = () => {
  const session = useStudentSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [progress, setProgress] = useState<MatchProgress | null>(() =>
    session ? loadMatchProgress(session.studentId) : null,
  );
  const [links, setLinks] = useState<Record<number, string>>({});
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [unlockLeftMs, setUnlockLeftMs] = useState(0);

  const progressRef = useRef<MatchProgress | null>(progress);
  progressRef.current = progress;

  const sessionId = progress?.sessionId ?? null;
  const screenIndex = progress?.currentIndex ?? 0;
  const screen = progress?.screens[screenIndex] ?? null;
  const screenResults = progress?.results[screenIndex] ?? null;
  const submitted = screenResults !== null;

  // 换屏 / 刷新恢复：把这一屏已经连好的线摆回去；已提交的屏不再等冷静期
  useEffect(() => {
    const current = progressRef.current;
    if (!current) return;
    setLinks(current.links[current.currentIndex] ?? {});
    setSelectedLeft(null);
    setUnlockLeftMs(0);
  }, [sessionId, screenIndex]);

  useEffect(() => {
    if (unlockLeftMs <= 0) return;
    const timer = window.setTimeout(
      () => setUnlockLeftMs((value) => Math.max(0, value - 250)),
      250,
    );
    return () => window.clearTimeout(timer);
  }, [unlockLeftMs]);

  const startMutation = useMutation({
    mutationFn: () => wenyan.startMatch(session?.studentId ?? ''),
    retry: false,
    onSuccess: (response) => {
      if (!session) return;
      const state: MatchProgress = {
        studentId: session.studentId,
        sessionId: response.sessionId,
        scopeText: response.scopeText,
        startTime: response.startTime,
        screens: response.screens,
        currentIndex: 0,
        results: {},
        links: {},
        totalAnswered: 0,
        totalCorrect: 0,
      };
      saveMatchProgress(state);
      setProgress(state);
      setNotice(null);
      void queryClient.invalidateQueries({
        queryKey: ['wenyan', 'sessions', session.studentId],
      });
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '开局失败，请重试'));
    },
  });

  const submitMutation = useMutation({
    mutationFn: (pairs: MatchSubmitPair[]) =>
      wenyan.submitMatch(session?.studentId ?? '', sessionId ?? '', { pairs }),
    retry: false,
    onSuccess: (response) => {
      const current = progressRef.current;
      if (!current) return;
      const index = current.currentIndex;
      const next: MatchProgress = {
        ...current,
        results: { ...current.results, [index]: response.results },
        links: { ...current.links, [index]: links },
        totalAnswered: response.totalAnswered,
        totalCorrect: response.totalCorrect,
      };
      saveMatchProgress(next);
      setProgress(next);
      setUnlockLeftMs(NEXT_UNLOCK_MS);
      setNotice(null);
      if (response.results.every((item) => item.isCorrect)) hapticCorrect();
      else hapticWrong();
    },
    onError: (error: unknown) => {
      const message = getApiErrorMessage(error, '提交失败，请重试');
      toast.error(message);
      // 这一局已被别处收走（另一台设备开了新配对局 / 服务端已结算）：
      // 本地那份作废，回到开局页，不留一个"点了提交就报错"的死界面
      if (message.includes('已结束')) {
        clearMatchProgress();
        setProgress(null);
        setNotice('上一局已在别处结算，这台手机上的进度作废了，重新开一局吧');
      }
    },
  });

  const finishMutation = useMutation({
    mutationFn: () => wenyan.finishPractice(session?.studentId ?? '', sessionId ?? ''),
    retry: false,
    onSuccess: (summary) => {
      saveLastResult(summary);
      clearMatchProgress();
      void queryClient.invalidateQueries({ queryKey: ['wenyan'] });
      navigate('/result', { replace: true });
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '结算失败，请重试'));
    },
  });

  const handleLeaved = useCallback(() => {
    clearMatchProgress();
  }, []);

  const { onBack, onHome } = useLeaveGuard({
    mode: progress ? 'match' : undefined,
    sessionId,
    studentId: session?.studentId,
    backTo: '/games',
    onLeaved: handleLeaved,
  });

  const linkedCount = countLinked(links);
  const isLastScreen = progress ? screenIndex >= progress.screens.length - 1 : false;
  const unlocked = unlockLeftMs <= 0;
  const wrongPairs = useMemo(
    () =>
      (screenResults ?? [])
        .map((item) => ({
          item,
          index: screen?.examples.findIndex((example) => example.questionId === item.questionId) ?? -1,
        }))
        .filter(({ item }) => !item.isCorrect),
    [screenResults, screen],
  );

  /**
   * 连线一变就写本地。
   *
   * 只存在内存里的话，A19「中途刷新接着连」就只能接回题面、接不回已经连好的线，
   * 用户以为进度丢了。写一次 localStorage 的代价远低于此。
   */
  const applyLinks = (next: Record<number, string>) => {
    setLinks(next);
    const current = progressRef.current;
    if (!current) return;
    const updated: MatchProgress = {
      ...current,
      links: { ...current.links, [current.currentIndex]: next },
    };
    progressRef.current = updated;
    saveMatchProgress(updated);
    setProgress(updated);
  };

  const handlePickLeft = (index: number) => {
    if (submitted || submitMutation.isPending) return;
    // 点已连的那句 = 取消它这条线，并把它选中（可以直接改连到别的义项）
    if (links[index] !== undefined) {
      const next = { ...links };
      delete next[index];
      applyLinks(next);
      setSelectedLeft(index);
      return;
    }
    setSelectedLeft((prev) => (prev === index ? null : index));
  };

  const handlePickRight = (sense: string) => {
    if (submitted || submitMutation.isPending) return;
    const owner = Object.entries(links).find(([, value]) => value === sense)?.[0];
    if (owner !== undefined) {
      // 一对一：点自己那条线 = 取消；点别人的 = 不改，提示先取消
      if (selectedLeft !== null && Number(owner) === selectedLeft) {
        const next = { ...links };
        delete next[selectedLeft];
        applyLinks(next);
        setSelectedLeft(null);
      } else {
        setNotice('这个义项已经连给别的句子了，点那句例句可以取消');
        window.setTimeout(() => setNotice(null), 1600);
      }
      return;
    }
    if (selectedLeft === null) {
      setNotice('先点左边一句例句，再点义项');
      window.setTimeout(() => setNotice(null), 1600);
      return;
    }
    applyLinks({ ...links, [selectedLeft]: sense });
    setSelectedLeft(null);
  };

  const handleSubmit = () => {
    if (!screen || submitted || submitMutation.isPending) return;
    const pairs: MatchSubmitPair[] = [];
    for (let index = 0; index < screen.examples.length; index += 1) {
      const sense = links[index];
      if (!sense) {
        setNotice('这一屏还有没连的句子');
        return;
      }
      pairs.push({ questionId: screen.examples[index].questionId, selectedSense: sense });
    }
    if (pairs.length !== MATCH_PAIRS_PER_SCREEN) {
      setNotice(`一屏要连满 ${MATCH_PAIRS_PER_SCREEN} 对才能提交`);
      return;
    }
    submitMutation.mutate(pairs);
  };

  const handleAdvance = () => {
    const current = progressRef.current;
    if (!current || !unlocked) return;
    if (isLastScreen) {
      finishMutation.mutate();
      return;
    }
    const next: MatchProgress = { ...current, currentIndex: current.currentIndex + 1 };
    saveMatchProgress(next);
    setProgress(next);
  };

  if (!session) {
    return <Navigate to="/" replace />;
  }

  if (!progress || !screen) {
    return (
      <PageShell title="义项配对" subtitle="把例句和义项连起来" backTo="/games">
        {notice ? (
          <Panel className="mb-3 border-wy-warning/40 bg-wy-warning/10 text-xs leading-relaxed text-wy-warning">
            {notice}
          </Panel>
        ) : null}

        <Panel className="mb-4">
          <div className="flex items-start gap-3">
            <Link2 className="mt-0.5 size-5 shrink-0 text-wy-gold" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white">玩法</p>
              <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-wy-muted">
                <li>
                  · 一局 {MATCH_SCREEN_COUNT} 屏，共 {MATCH_TOTAL_PAIRS} 对；每屏考一个词，
                  一句例句配一个义项
                </li>
                <li>· 先点左边一句例句，再点右边一个义项就连上线；一对一，不能重复占用</li>
                <li>· 一屏连满 5 对才能提交，对错由服务端判，前端不猜</li>
                <li>· 连错的会进错题本；这一局不进排行榜</li>
              </ul>
            </div>
          </div>
        </Panel>

        <Panel className="mb-4 flex items-start gap-2 text-xs leading-relaxed text-wy-muted">
          <Shuffle className="mt-0.5 size-3.5 shrink-0" />
          <span>
            每局随机抽 3 个词、每词 5 对。中途刷新这一页仍能接着连；
            但开新一局会把上一局没打完的配对局作废（各收自己同模式的上一局）。
          </span>
        </Panel>

        <PrimaryButton
          type="button"
          className="min-h-12 text-base"
          disabled={startMutation.isPending}
          onClick={() => startMutation.mutate()}
        >
          <Link2 className="size-4" />
          {startMutation.isPending ? '正在抽题…' : '开始配对'}
        </PrimaryButton>

        <p className="mt-3 text-center text-xs leading-relaxed text-wy-muted">
          中途点返回或回首页，按已提交的屏结算。
          <Link to="/games" className="ml-1 underline underline-offset-2 hover:text-white">
            换个玩法
          </Link>
        </p>
      </PageShell>
    );
  }

  const screenCorrect = (screenResults ?? []).filter((item) => item.isCorrect).length;

  return (
    <PageShell
      title={getSessionModeLabel('match')}
      subtitle={`第 ${screenIndex + 1} 屏 / 共 ${progress.screens.length} 屏`}
      onBack={onBack}
      onHome={onHome}
      right={
        <span className="tnum text-xs text-wy-muted">
          {linkedCount}/{MATCH_PAIRS_PER_SCREEN}
        </span>
      }
    >
      <p className="mb-2 text-xs leading-relaxed text-wy-muted">
        金色高亮的就是这句要考的实词。先点例句，再点义项；点已连的义项可取消。
      </p>

      <MatchBoard
        screen={screen}
        links={links}
        selectedLeft={selectedLeft}
        results={screenResults}
        locked={submitted || submitMutation.isPending}
        onPickLeft={handlePickLeft}
        onPickRight={handlePickRight}
      />

      <div className="mt-3 min-h-[18px] text-xs leading-relaxed">
        {notice ? (
          <span className="text-wy-warning">{notice}</span>
        ) : submitted ? (
          <span className="text-wy-muted">
            本屏连对{' '}
            <span className="font-semibold text-white">
              {screenCorrect} / {screenResults?.length ?? MATCH_PAIRS_PER_SCREEN}
            </span>
            {wrongPairs.length === 0 ? '，全对。' : '，连错的已标红，每句该连的义项看下方。'}
          </span>
        ) : (
          <span className="text-wy-muted">
            {linkedCount === MATCH_PAIRS_PER_SCREEN
              ? '连满了，可以提交'
              : `还需要连 ${MATCH_PAIRS_PER_SCREEN - linkedCount} 对`}
          </span>
        )}
      </div>

      {submitted && wrongPairs.length > 0 ? (
        <Panel className="mt-3 space-y-1 text-xs leading-relaxed text-wy-muted">
          {wrongPairs.map(({ item, index }) => (
            <p key={item.questionId}>
              第 {index + 1} 句应连「
              <span className="text-white">{item.correctSense}</span>」
            </p>
          ))}
        </Panel>
      ) : null}

      <div className="mt-4">
        {submitted ? (
          <PrimaryButton
            type="button"
            className="min-h-12 text-base"
            disabled={!unlocked || finishMutation.isPending}
            onClick={handleAdvance}
          >
            {finishMutation.isPending ? (
              '正在结算…'
            ) : unlocked ? (
              isLastScreen ? (
                '查看结算'
              ) : (
                '下一屏'
              )
            ) : (
              `${isLastScreen ? '查看结算' : '下一屏'}（${formatLockLeft(unlockLeftMs)}）`
            )}
            <ArrowRight className="size-4" />
          </PrimaryButton>
        ) : (
          <PrimaryButton
            type="button"
            className="min-h-12 text-base"
            disabled={linkedCount !== MATCH_PAIRS_PER_SCREEN || submitMutation.isPending}
            onClick={handleSubmit}
          >
            {submitMutation.isPending ? '正在判定…' : '提交这一屏'}
          </PrimaryButton>
        )}
      </div>

      <p className="mt-3 text-center text-[11px] leading-relaxed text-wy-muted">
        总进度 {progress.totalAnswered} / {MATCH_TOTAL_PAIRS} 对 · 这一局不进排行榜
      </p>
    </PageShell>
  );
};

export default MatchPage;
