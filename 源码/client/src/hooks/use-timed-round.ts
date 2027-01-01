import { useCallback, useRef, useState } from 'react';
import {
  TIMED_BONUS_MIN_COMBO,
  TIMED_BONUS_SECONDS,
  TIMED_PENALTY_SECONDS,
} from '@shared/api.interface';
import type { QuizTimerHandle } from '@/components/wenyan/QuizTimer';
import type { TimedRoundMeta } from '@/lib/wenyan';

interface TimedRoundOptions {
  mode: string | undefined;
  /**
   * 加时 / 扣时的修正量同步进本地状态（决策 91）：
   * 服务端不知道也不关心这 2、3 秒怎么来的，但刷新后不能白还回去。
   */
  onDelta: (delta: { bonusMs?: number; penaltyMs?: number }) => void;
}

export interface TimedRound {
  /** 交给 `<QuizTimer ref>`，加时/扣时都打在这个句柄上 */
  timerRef: React.MutableRefObject<QuizTimerHandle | null>;
  /** 当前连击（只影响加减时，不落库） */
  combo: number;
  maxCombo: number;
  timeUp: boolean;
  /** 计时器归零时由 `onExpire` 调 */
  expire: () => void;
  /** 题池答完（不是时间到），结算页要说"本轮题目已答完"（决策 84） */
  markExhausted: () => void;
  onAnswer: (isCorrect: boolean) => void;
  /** 结算时写本局连击 / 加时 / 扣时 / 是否答完 */
  commitMeta: () => TimedRoundMeta;
}

/**
 * 限时冲刺的运行态（决策 80 / 90 / 91）。
 *
 * 从 `QuizPage` 里搬出来的原因：连击、加减时、时间到、答完四个状态加五个 ref
 * 混在页面里，页面因此破千行；计时本身在 `<QuizTimer>`，这里只管"答对答错怎么改时间"。
 */
export function useTimedRound({ mode, onDelta }: TimedRoundOptions): TimedRound {
  const timerRef = useRef<QuizTimerHandle | null>(null);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [timeUp, setTimeUp] = useState(false);

  const comboRef = useRef(0);
  const maxComboRef = useRef(0);
  const bonusSecRef = useRef(0);
  const penaltySecRef = useRef(0);
  const exhaustedRef = useRef(false);
  const onDeltaRef = useRef(onDelta);
  onDeltaRef.current = onDelta;

  const expire = useCallback(() => setTimeUp(true), []);
  const markExhausted = useCallback(() => {
    exhaustedRef.current = true;
  }, []);

  const onAnswer = useCallback(
    (isCorrect: boolean) => {
      if (mode !== 'timed') return;
      if (isCorrect) {
        const nextCombo = comboRef.current + 1;
        comboRef.current = nextCombo;
        setCombo(nextCombo);
        if (nextCombo > maxComboRef.current) {
          maxComboRef.current = nextCombo;
          setMaxCombo(nextCombo);
        }
        if (nextCombo >= TIMED_BONUS_MIN_COMBO) {
          const granted = timerRef.current?.addTime(TIMED_BONUS_SECONDS) ?? 0;
          bonusSecRef.current += granted;
          if (granted > 0) onDeltaRef.current({ bonusMs: granted * 1000 });
        }
      } else {
        comboRef.current = 0;
        setCombo(0);
        const cut = timerRef.current?.cutTime(TIMED_PENALTY_SECONDS) ?? 0;
        penaltySecRef.current += cut;
        if (cut > 0) onDeltaRef.current({ penaltyMs: cut * 1000 });
      }
    },
    [mode],
  );

  const commitMeta = useCallback(
    (): TimedRoundMeta => ({
      maxCombo: maxComboRef.current,
      bonusSec: bonusSecRef.current,
      penaltySec: penaltySecRef.current,
      exhausted: exhaustedRef.current,
    }),
    [],
  );

  return { timerRef, combo, maxCombo, timeUp, expire, markExhausted, onAnswer, commitMeta };
}

export default useTimedRound;
