import { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyComboAnswer,
  INITIAL_COMBO_PROGRESS,
  loadComboBest,
  saveComboBest,
  type ComboBest,
  type ComboProgress,
} from '@/lib/combo';
import type { ComboRoundMeta } from '@/lib/wenyan';

interface ComboRoundOptions {
  mode: string | undefined;
  sessionId: string | undefined;
  studentId: string | undefined;
  /** 本地状态里存着的档位；续做局（服务端接回来的）没有 */
  tier: number | undefined;
  progress: number | undefined;
  streak: number | undefined;
  /** 把档位写回本地状态，刷新后不从 D1 重来（A16） */
  onProgressChange: (next: Pick<ComboProgress, 'tier' | 'progress' | 'streak'>) => void;
}

export interface ComboRound {
  state: ComboProgress;
  /** 历史最高档，只在本机（决策 102） */
  best: ComboBest | null;
  /** 已达成 D8，页面该去结算 */
  cleared: boolean;
  /** 续做局：本地状态没了、档位只能从 D1 起算，HUD 要明说 */
  resumed: boolean;
  onAnswer: (isCorrect: boolean) => void;
  /** 结算时写本局成绩 + 刷新历史最高档，返回结算页要的元信息 */
  commitMeta: () => ComboRoundMeta;
}

/**
 * 连击闯关的运行态（决策 97 / 102）。
 *
 * 从 `QuizPage` 里搬出来的，为什么：档位、本档进度、连击、最高档、通关标志、
 * 四个 ref 和两个 effect 全堆在页面组件里，页面因此破千行；状态机本身在
 * `lib/combo.ts`，这里只是"谁持有这些数字、什么时候落盘"。
 *
 * 页面仍然持有 `QuizState`：档位要跟着本地状态一起存，所以这里通过
 * `onProgressChange` 把新的三件套交回去，由页面写进 `quiz`。
 */
export function useComboRound({
  mode,
  sessionId,
  studentId,
  tier,
  progress,
  streak,
  onProgressChange,
}: ComboRoundOptions): ComboRound {
  const [state, setState] = useState<ComboProgress>(INITIAL_COMBO_PROGRESS);
  const [best, setBest] = useState<ComboBest | null>(null);
  const [cleared, setCleared] = useState(false);
  const [resumed, setResumed] = useState(false);

  const stateRef = useRef<ComboProgress>(INITIAL_COMBO_PROGRESS);
  const maxTierRef = useRef(1);
  const maxStreakRef = useRef(0);
  const clearedRef = useRef(false);
  const restoredRef = useRef<string | null>(null);
  const onProgressChangeRef = useRef(onProgressChange);
  onProgressChangeRef.current = onProgressChange;

  // 刷新 / 接着答时把档位从本地状态恢复（A16）：一刷新就回 D1，既冤枉已经打到
  // D5 的人，也等于给"刷新降档"开了口子。
  // 走到这里时 `tier` 还是 undefined 的，只有一种可能：本地状态没了、靠服务端
  // 续做的那条路（`buildResumeQuizState` 不带档位）——那就明说从 D1 起算。
  useEffect(() => {
    if (mode !== 'combo' || !sessionId) return;
    if (restoredRef.current === sessionId) return;
    restoredRef.current = sessionId;
    setResumed(tier === undefined);
    const restored: ComboProgress = {
      tier: tier ?? 1,
      progress: progress ?? 0,
      streak: streak ?? 0,
      cleared: false,
    };
    stateRef.current = restored;
    maxTierRef.current = Math.max(1, restored.tier);
    maxStreakRef.current = Math.max(0, restored.streak);
    setState(restored);
  }, [mode, sessionId, tier, progress, streak]);

  // 历史最高档只在本机（决策 102）
  useEffect(() => {
    if (!studentId) return;
    setBest(loadComboBest(studentId));
  }, [studentId]);

  const onAnswer = useCallback(
    (isCorrect: boolean) => {
      if (mode !== 'combo') return;
      // 档位状态机全在 lib/combo.ts 里，这里只负责搬数字与落盘（决策 97）
      const next = applyComboAnswer(stateRef.current, isCorrect);
      stateRef.current = next;
      setState(next);
      if (next.tier > maxTierRef.current) maxTierRef.current = next.tier;
      if (next.streak > maxStreakRef.current) maxStreakRef.current = next.streak;
      onProgressChangeRef.current({
        tier: next.tier,
        progress: next.progress,
        streak: next.streak,
      });
      // 达成 D8：等这次提交落地就走结算（与"时间到"同一条路径）
      if (next.cleared) {
        clearedRef.current = true;
        setCleared(true);
      }
    },
    [mode],
  );

  const commitMeta = useCallback((): ComboRoundMeta => {
    // 最高档只写本机（决策 102）；结算页那句"历史最好"读的就是它
    const saved = saveComboBest(studentId ?? '', maxTierRef.current, maxStreakRef.current);
    return {
      maxTier: maxTierRef.current,
      maxStreak: maxStreakRef.current,
      cleared: clearedRef.current,
      // 本局刚好刷新纪录时，saved 就是本局这一档，标注上仍算"历史最好"
      bestTier: saved?.tier ?? null,
    };
  }, [studentId]);

  return { state, best, cleared, resumed, onAnswer, commitMeta };
}

export default useComboRound;
