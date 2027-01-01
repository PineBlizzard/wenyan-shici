import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Timer } from 'lucide-react';

export interface QuizTimerHandle {
  /** 加时，返回本次实际加上的秒数（封顶后可能是 0） */
  addTime: (sec: number) => number;
  /** 扣时，返回本次实际扣掉的秒数 */
  cutTime: (sec: number) => number;
  /** 当前剩余秒数（向上取整，不会小于 0） */
  getRemaining: () => number;
}

interface QuizTimerProps {
  /** 基础时长 60 / 120 */
  baseSec: number;
  /**
   * 开局时还剩多少秒。不给就从 baseSec 满格起算。
   * 刷新后重进限时局必须给（按服务端 startTime 反算），否则等于白送一整局时间。
   */
  initialRemainingSec?: number;
  /** 已挣到的加时（刷新后从本地状态恢复，保证加时上限仍按 30 秒算） */
  initialBonusSec?: number;
  /** 一局总加时上限，默认 30 */
  bonusCap?: number;
  /** 归零时回调；只调一次 */
  onExpire: () => void;
  /** 已结束（结算中/已结算）时置 true，停止计时 */
  stopped?: boolean;
}

const TICK_MS = 250;
/** 剩余时间小于等于这个值就变红（C28 最后 10 秒变色） */
const DANGER_SEC = 10;

/**
 * 限时冲刺的倒计时条。
 *
 * 为什么单独拆一个组件：`QuizPage` 已经 25 KB，本轮还要在这里加连击、扣时、
 * 超时结算和 beacon，继续往里堆会变成没人敢改的文件。
 *
 * 计时口径（决策 91，改自决策 80）：
 * - 剩余时间 = 基础 + 累计加时 − 累计扣时 − 已用时间，**每次 tick 只减时间差**，
 *   不做"每帧重算"，避免与扣加时的误差叠在一起越飘越远；
 * - **切后台照算，不暂停**。原先按 visibilitychange 暂停，有两个毛病：
 *   ① 事件不派发（iOS 切应用、部分安卓浏览器）就永久卡在"已暂停"，时间真的停住；
 *   ② 服务端 duration 只按 startTime 算，客户端一暂停就和榜上用时对不上，
 *   等于允许"切走慢慢想"。
 * - 所以计时只认墙钟：没有 paused 状态，也就没有"事件丢了就恢复不了"的状态机。
 * - 刷新后由上层按 startTime 反算 remaining 并回填加时，见 `initialRemainingSec`。
 */
const QuizTimer = forwardRef<QuizTimerHandle, QuizTimerProps>(
  (
    { baseSec, initialRemainingSec, initialBonusSec = 0, bonusCap = 30, onExpire, stopped = false },
    ref,
  ) => {
    // 起点只在挂载时定一次：之后由 tick 和时间差推进，不再读 props
    const startMs = Math.max(
      0,
      Math.round(
        typeof initialRemainingSec === 'number' && Number.isFinite(initialRemainingSec)
          ? initialRemainingSec
          : baseSec,
      ) * 1000,
    );
    const startBonusMs = Math.max(0, Math.round(initialBonusSec * 1000));
    const [remainingMs, setRemainingMs] = useState(startMs);
    const [pulse, setPulse] = useState<{ key: number; text: string } | null>(null);

    const remainingRef = useRef(startMs);
    const lastTickRef = useRef<number | null>(Date.now());
    const bonusMsRef = useRef(Math.min(startBonusMs, bonusCap * 1000));
    const expiredRef = useRef(false);
    const pulseTimerRef = useRef<number | null>(null);
    const onExpireRef = useRef(onExpire);
    onExpireRef.current = onExpire;

    const commit = useCallback((next: number) => {
      remainingRef.current = next;
      setRemainingMs(next);
    }, []);

    const flash = useCallback((text: string) => {
      setPulse({ key: Date.now(), text });
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }
      pulseTimerRef.current = window.setTimeout(() => setPulse(null), 240);
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        addTime: (sec: number) => {
          const want = Math.max(0, Math.round(sec)) * 1000;
          const allowed = Math.max(0, bonusCap * 1000 - bonusMsRef.current);
          const granted = Math.min(want, allowed);
          if (granted <= 0) return 0;
          bonusMsRef.current += granted;
          commit(remainingRef.current + granted);
          flash(`+${Math.round(granted / 1000)}s`);
          return Math.round(granted / 1000);
        },
        cutTime: (sec: number) => {
          const cut = Math.max(0, Math.round(sec)) * 1000;
          if (cut <= 0) return 0;
          commit(remainingRef.current - cut);
          flash(`−${Math.round(cut / 1000)}s`);
          return Math.round(cut / 1000);
        },
        getRemaining: () => Math.max(0, Math.ceil(remainingRef.current / 1000)),
      }),
      [bonusCap, commit, flash],
    );

    // 计时循环：只按墙钟时间差扣减。切后台也照走——
    // 被节流/挂起时 delta 会把整段补上，回到前台第一次 tick 就会归位或直接归零。
    useEffect(() => {
      if (stopped) return;
      const timer = window.setInterval(() => {
        const last = lastTickRef.current;
        if (last === null) {
          lastTickRef.current = Date.now();
          return;
        }
        const now = Date.now();
        const delta = now - last;
        lastTickRef.current = now;
        if (delta <= 0) return;
        commit(remainingRef.current - delta);
      }, TICK_MS);
      return () => window.clearInterval(timer);
    }, [commit, stopped]);

    // 归零：只触发一次，交给上层去结算
    useEffect(() => {
      if (stopped || expiredRef.current) return;
      if (remainingMs > 0) return;
      expiredRef.current = true;
      onExpireRef.current();
    }, [remainingMs, stopped]);

    // 回前台立刻补一次时间差：不等下一个 tick，避免回到前台还显示旧数字
    useEffect(() => {
      if (stopped) return;
      const resync = () => {
        if (document.visibilityState !== 'visible') return;
        const last = lastTickRef.current ?? Date.now();
        const now = Date.now();
        lastTickRef.current = now;
        if (now > last) commit(remainingRef.current - (now - last));
      };
      document.addEventListener('visibilitychange', resync);
      return () => document.removeEventListener('visibilitychange', resync);
    }, [commit, stopped]);

    useEffect(
      () => () => {
        if (pulseTimerRef.current !== null) {
          window.clearTimeout(pulseTimerRef.current);
        }
      },
      [],
    );

    const remainSec = Math.max(0, Math.ceil(remainingMs / 1000));
    const ratio = baseSec > 0 ? Math.min(1, Math.max(0, remainingMs / (baseSec * 1000))) : 0;
    const danger = remainSec <= DANGER_SEC;
    const minutes = Math.floor(remainSec / 60);
    const seconds = remainSec % 60;

    return (
      <div className="mb-3" role="timer" aria-live="off">
        <div className="mb-1 flex items-center justify-between text-sm">
          <span className="flex items-center gap-1.5 font-semibold">
            <Timer className={`size-4 ${danger ? 'text-wy-danger' : 'text-wy-muted'}`} />
            <span className={`tnum ${danger ? 'text-wy-danger' : 'text-white'}`}>
              {minutes}:{String(seconds).padStart(2, '0')}
            </span>
          </span>
          {pulse ? (
            <span
              key={pulse.key}
              className={`tnum text-sm font-bold ${
                pulse.text.startsWith('+') ? 'text-wy-success' : 'text-wy-danger'
              }`}
            >
              {pulse.text}
            </span>
          ) : (
            <span className="text-xs text-wy-muted">答错 −3 秒 · 三连起每题 +2 秒</span>
          )}
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className={`h-full rounded-full transition-[width] duration-200 ${
              danger ? 'bg-wy-danger' : 'bg-wy-primary-hover'
            }`}
            style={{ width: `${ratio * 100}%` }}
          />
        </div>
      </div>
    );
  },
);

QuizTimer.displayName = 'QuizTimer';

export default QuizTimer;
