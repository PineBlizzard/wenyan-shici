import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';

import { FEED_COST, FEED_GROWTH, petFormOf } from '@shared/api.interface';
import { fetchPet } from '@/api/wenyan';
import { getStudentSession } from '@/lib/wenyan';
import {
  nearestPetSpot,
  PET_WIDE_MIN_WIDTH,
  petPlacement,
  petSpotCenters,
  readPetSpot,
  writePetSpot,
  type PetSpotMemory,
} from '@/lib/pet-anchor';
import { PET_ART } from '@/lib/pet-art';
import { pickPetLine, PET_FIRST_LINE } from '@/lib/pet-lines';
import { hapticTap } from '@/lib/haptics';
import { STALE_TIME } from '@/lib/query-options';
import PetSheet from './PetSheet';
import './pet.css';

import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';

/** 滚动后多久算「停下」：这段时间内宠物半透明且不接收点击，防止滚动中误触 */
const SCROLL_IDLE_MS = 1500;
/** 首访只提示一次的标记键（沿 R7：设备级一次性） */
const FIRST_SEEN_KEY = 'wy:pet_first_seen';

/* ---- R8-03 手势（§2.3 / 决策 186）：四个数一起改，别只动一个 ---- */
/** 双击窗口：两次 pointerup 间隔 ≤250ms 算双击 */
const DOUBLE_TAP_MS = 250;
/** 单击待定：pointerup 后等 280ms（= 250 + 30 余量）没等到第二击才「摸摸头」 */
const TAP_PENDING_MS = 280;
/** 长按：按下 ≥500ms 且位移 <6px → 开面板 + 震动；pointerup 不再触发单击 */
const LONG_PRESS_MS = 500;
/** 拖拽阈值：位移 ≥6px 进拖动态（跟手），本次手势不再算单击 / 双击 / 长按 */
const DRAG_THRESHOLD = 6;
/** 松手吸附动画 180ms（prefers-reduced-motion 直接跳） */
const SNAP_MS = 180;

/** 不挂宠物的两处：进站页（登录）与后台管理 */
const HIDDEN_PATHS = ['/', '/admin'];
/** 答题页降级：不停留，只短暂探头（方案 5.3） */
const QUIET_PATHS = ['/quiz'];

interface PeekDetail {
  mood?: 'happy' | 'sad';
  float?: string;
}

/** 一次按下 → 抬起之间要记的东西（放 ref 不进 state：跟手拖动时每帧都在变，不该触发重渲染） */
interface PointerTrack {
  pointerId: number;
  startX: number;
  startY: number;
  /** 按下点相对宠物左上角的偏移：拖动时按 clientX − grabDx 跟手，不跳 */
  grabDx: number;
  grabDy: number;
  dragging: boolean;
  /** 长按已经开过面板 → 这次 pointerup 不再算单击 */
  consumed: boolean;
}

interface Point {
  left: number;
  top: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * 小文浮层本体（第八轮 R8-02 / R8-03 / R8-04，决策 184–190）
 *
 * - 全站只挂一次，挂载点在 `Layout`；这里自己按路由决定隐藏（`/`、`/admin`）/ 降级（`/quiz`）。
 * - 落位：固定栖位表 + 可拖拽吸附 + localStorage 记忆（`lib/pet-anchor` 是唯一真源），
 *   桌面 d0–d3（默认 d3 右·58%），手机 m0–m1（默认 m0 右下），答题页 quiet 只在右下一点。
 * - 手势（QQ 式）：单击 = 摸摸头（待定 280ms）；双击（≤250ms）= 开面板；长按（≥500ms 不动）= 开面板；
 *   拖动（≥6px）= 跟手 + 松手吸附最近栖位并记盘。拖拽中不触发单击 / 双击 / 长按。
 * - 点宠物不再一步开面板：面板（`PetSheet`）是底部抽屉，五块内容见那边。
 * - 宠物数据走 react-query（queryKey 带 studentId：换账号即换 key，不串号），
 *   喂养 / 签到成功后由 PetSheet setQueryData + invalidate(['wenyan','pet'])，主菜单签到条读同一份缓存。
 */
const PetCompanion = () => {
  const location = useLocation();
  // 每次渲染现读：不缓存整局，切换账号后立刻拿到新人（R7-P15）
  const session = getStudentSession();
  const studentId = session?.studentId;

  const [wide, setWide] = useState(() => window.innerWidth >= PET_WIDE_MIN_WIDTH);
  const [spot, setSpot] = useState<PetSpotMemory>(() => readPetSpot());
  const [sheetOpen, setSheetOpen] = useState(false);
  const [mood, setMood] = useState<'base' | 'happy'>('base');
  const [bubble, setBubble] = useState('');
  const [float, setFloat] = useState('');
  const [peek, setPeek] = useState(false);
  const [motion, setMotion] = useState('');
  // 滚动中：宠物变淡且不吃点击（固定定位盖不住滚动内容，只能让它「让开手」）
  const [drifting, setDrifting] = useState(false);
  // 拖拽（R8-02）：dragPos = 跟手位置（left/top px）；snapping = 松手后 180ms 吸附动画窗口
  const [dragPos, setDragPos] = useState<Point | null>(null);
  const [snapping, setSnapping] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const driftTimer = useRef<number | null>(null);
  const bubbleTimer = useRef<number | null>(null);
  const floatTimer = useRef<number | null>(null);
  const motionTimer = useRef<number | null>(null);
  const moodTimer = useRef<number | null>(null);
  const peekTimer = useRef<number | null>(null);
  // 手势（R8-03）
  const pointerRef = useRef<PointerTrack | null>(null);
  const lastTapUpRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  // 拖拽（R8-02）
  const dragPosRef = useRef<Point | null>(null);
  const draggingRef = useRef(false);
  const snapTimerRef = useRef<number | null>(null);
  const sheetOpenRef = useRef(false);

  const hidden = HIDDEN_PATHS.includes(location.pathname);
  const quiet = QUIET_PATHS.includes(location.pathname);
  sheetOpenRef.current = sheetOpen;

  /* ---------- 快照：queryKey 必须带 studentId（换人即换 key，不串号） ---------- */
  const petQuery = useQuery({
    queryKey: ['wenyan', 'pet', studentId],
    queryFn: () => fetchPet(studentId ?? ''),
    enabled: !!studentId && !hidden,
    staleTime: STALE_TIME.pet,
    retry: false,
  });
  const pet = petQuery.data ?? null;

  // 断点：≥880 桌面 4 点 / <880 手机 2 点
  useEffect(() => {
    const onResize = () => setWide(window.innerWidth >= PET_WIDE_MIN_WIDTH);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // 换人：清面板 / 气泡 / 探头 / 未完成的手势与拖拽（缓存侧由 queryKey 换 key 兜底）
  const lastStudentRef = useRef<string | null>(studentId ?? null);
  useEffect(() => {
    const id = studentId ?? null;
    if (lastStudentRef.current === id) return;
    lastStudentRef.current = id;
    if (tapTimerRef.current) {
      window.clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
    }
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (snapTimerRef.current) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
    pointerRef.current = null;
    lastTapUpRef.current = 0;
    draggingRef.current = false;
    dragPosRef.current = null;
    setSheetOpen(false);
    setBubble('');
    setPeek(false);
    setDragPos(null);
    setSnapping(false);
  }, [studentId]);

  const playMotion = useCallback((name: string, ms: number) => {
    setMotion(name);
    if (motionTimer.current) window.clearTimeout(motionTimer.current);
    motionTimer.current = window.setTimeout(() => setMotion(''), ms);
  }, []);

  const showBubble = useCallback((text: string, ms = 3000) => {
    setBubble(text);
    if (bubbleTimer.current) window.clearTimeout(bubbleTimer.current);
    bubbleTimer.current = window.setTimeout(() => setBubble(''), ms);
  }, []);

  const showFloat = useCallback((text: string) => {
    setFloat(text);
    if (floatTimer.current) window.clearTimeout(floatTimer.current);
    floatTimer.current = window.setTimeout(() => setFloat(''), 760);
  }, []);

  /** 开面板（双击 / 长按 / 键盘 Enter 同一条）：震动 + 开心帧 + pet-pop；台词由抽屉 ① 名牌自己抽 */
  const openSheet = useCallback(() => {
    if (sheetOpenRef.current) return;
    hapticTap();
    setMood('happy');
    playMotion('pet-pop', 180);
    setSheetOpen(true);
    if (moodTimer.current) window.clearTimeout(moodTimer.current);
    moodTimer.current = window.setTimeout(() => setMood('base'), 1200);
  }, [playMotion]);

  // 答题页探头：答对 / 答错 / 学分入账都由 QuizPage 发事件（不靠 DOM 观察）
  useEffect(() => {
    const onPeek = (event: Event) => {
      const detail = (event as CustomEvent<PeekDetail>).detail ?? {};
      setPeek(true);
      setMood(detail.mood === 'sad' ? 'base' : 'happy');
      playMotion(detail.mood === 'sad' ? 'pet-idle-tilt' : 'pet-credit', 220);
      if (detail.float) showFloat(detail.float);
      if (peekTimer.current) window.clearTimeout(peekTimer.current);
      peekTimer.current = window.setTimeout(() => {
        setPeek(false);
        setMood('base');
      }, 1200);
    };
    window.addEventListener('wy-pet-peek', onPeek as EventListener);
    return () => window.removeEventListener('wy-pet-peek', onPeek as EventListener);
  }, [playMotion, showFloat]);

  // 待机小动作：每 8–15s 抽一次（减少动效时由 CSS 关掉）
  useEffect(() => {
    if (!studentId || hidden) return;
    let timeout: number;
    const schedule = () => {
      timeout = window.setTimeout(() => {
        const moves = ['pet-idle-tilt', 'pet-idle-hop', 'pet-idle-tail'];
        playMotion(moves[Math.floor(Math.random() * moves.length)], 320);
        schedule();
      }, 8000 + Math.random() * 7000);
    };
    schedule();
    return () => window.clearTimeout(timeout);
  }, [studentId, hidden, playMotion]);

  // 滚动中让开手：进入半透明 + pointer-events:none，停 1.5s 恢复（面板开着 / 拖拽中不打断）
  useEffect(() => {
    if (!studentId || hidden) return;
    const onScroll = () => {
      if (sheetOpenRef.current || draggingRef.current) return;
      setDrifting(true);
      if (driftTimer.current) window.clearTimeout(driftTimer.current);
      driftTimer.current = window.setTimeout(() => setDrifting(false), SCROLL_IDLE_MS);
    };
    // capture 是为了同时抓文档滚动和页面内部滚动容器
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true });
      if (driftTimer.current) window.clearTimeout(driftTimer.current);
    };
  }, [studentId, hidden]);

  // 首访台词：只提示一次（wy:pet_first_seen）。说「双击或长按我，能打开面板；拖我也行～」
  const firstSeenRef = useRef(false);
  useEffect(() => {
    if (!pet || hidden || quiet || firstSeenRef.current) return;
    firstSeenRef.current = true;
    let first = false;
    try {
      first = window.localStorage.getItem(FIRST_SEEN_KEY) !== '1';
      if (first) window.localStorage.setItem(FIRST_SEEN_KEY, '1');
    } catch {
      first = false; // 隐私模式写不了就按老用户处理
    }
    if (first) showBubble(PET_FIRST_LINE, 4500);
  }, [pet, hidden, quiet, showBubble]);

  // 卸载清掉所有计时器
  useEffect(
    () => () => {
      [
        bubbleTimer,
        floatTimer,
        motionTimer,
        moodTimer,
        peekTimer,
        driftTimer,
        tapTimerRef,
        longPressTimerRef,
        snapTimerRef,
      ].forEach((ref) => {
        if (ref.current) window.clearTimeout(ref.current);
      });
    },
    [],
  );

  // 换页必须关面板，并把没走完的手势 / 拖拽收掉（答题页整组件会因 quiet 卸载）
  useEffect(() => {
    setSheetOpen(false);
    if (tapTimerRef.current) {
      window.clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
    }
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (snapTimerRef.current) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
    pointerRef.current = null;
    lastTapUpRef.current = 0;
    draggingRef.current = false;
    dragPosRef.current = null;
    setDragPos(null);
    setSnapping(false);
  }, [location.pathname]);

  // 落位是纯函数（quiet → 一点；wide → d0–d3；否则 m0–m1），放早返回之前算好（hooks 不许条件调用）
  const placement = petPlacement(quiet, wide, wide ? spot.d : spot.m);
  const size = placement.size;

  if (!studentId || hidden) return null;
  // 答题页：平时不渲染，只在 1.2s 探头窗口里出现（方案 5.3）
  if (quiet && !peek) return null;

  const level = pet?.level ?? 1;
  const formIndex = pet ? pet.formIndex : petFormOf(level);
  const art = PET_ART[formIndex] ?? PET_ART[0];
  const source = mood === 'happy' ? art.happy : art.base;

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const clearTapTimer = () => {
    if (tapTimerRef.current) {
      window.clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
    }
  };

  /** 单击 = 摸摸头：开心帧 1.2s + pet-pop + 随机台词 3s + 轻震动；不开面板 */
  const runSingleTap = () => {
    hapticTap();
    setMood('happy');
    playMotion('pet-pop', 180);
    showBubble(pickPetLine(pet?.level ?? 1), 3000);
    if (moodTimer.current) window.clearTimeout(moodTimer.current);
    moodTimer.current = window.setTimeout(() => setMood('base'), 1200);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (quiet || sheetOpenRef.current) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // 吸附动画还没走完就又按下：先把动画收尾（按落定的栖位起算，不卡在中间态）
    if (snapTimerRef.current) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
      dragPosRef.current = null;
      setDragPos(null);
      setSnapping(false);
    }
    const rect = bodyRef.current?.getBoundingClientRect();
    if (!rect) return;
    // 拖动期间不挂气泡（气泡会把 root 撑宽、跟手坐标会偏）；按下即收掉
    setBubble('');
    pointerRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      grabDx: event.clientX - rect.left,
      grabDy: event.clientY - rect.top,
      dragging: false,
      consumed: false,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // 个别内嵌浏览器不支持 pointer capture：move / up 仍会派发到同一元素，不影响
    }
    clearLongPress();
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      const track = pointerRef.current;
      if (!track || track.dragging || track.consumed) return;
      // 长按 ≥500ms 且位移 <6px（一动就进拖动态并清掉本计时）→ 开面板 + 震动
      track.consumed = true;
      openSheet();
    }, LONG_PRESS_MS);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const track = pointerRef.current;
    if (!track || track.pointerId !== event.pointerId || track.consumed) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!track.dragging) {
      const dist = Math.hypot(event.clientX - track.startX, event.clientY - track.startY);
      if (dist < DRAG_THRESHOLD) return;
      // 位移 ≥6px → 进拖动态：取消长按计时，本次手势不再算单击 / 双击
      clearLongPress();
      clearTapTimer();
      lastTapUpRef.current = 0;
      track.dragging = true;
      draggingRef.current = true;
      if (driftTimer.current) window.clearTimeout(driftTimer.current);
      setDrifting(false);
      // 以「进入拖动态这一刻」的宠物位置算抓取偏移：气泡刚好收掉、宠物可能挪过几像素，这里对齐不跳
      const rect = bodyRef.current?.getBoundingClientRect();
      if (rect) {
        track.grabDx = event.clientX - rect.left;
        track.grabDy = event.clientY - rect.top;
      }
    }
    const next: Point = {
      left: clamp(event.clientX - track.grabDx, 0, vw - size),
      top: clamp(event.clientY - track.grabDy, 0, vh - size),
    };
    dragPosRef.current = next;
    setDragPos(next);
  };

  /** 松手吸附：写记忆 → 找最近候选位 → 180ms 吸附动画 → 切回栖位样式 */
  const finishDrag = (index: number) => {
    const nextSpot = writePetSpot(wide, index);
    setSpot(nextSpot);
    const centers = petSpotCenters(wide);
    const target = centers.find((item) => item.index === index) ?? centers[0];
    const targetPos: Point = {
      left: Math.round(target.cx - size / 2),
      top: Math.round(target.cy - size / 2),
    };
    if (prefersReducedMotion()) {
      dragPosRef.current = null;
      setDragPos(null);
      setSnapping(false);
      return;
    }
    dragPosRef.current = targetPos;
    setDragPos(targetPos);
    setSnapping(true);
    if (snapTimerRef.current) window.clearTimeout(snapTimerRef.current);
    snapTimerRef.current = window.setTimeout(() => {
      snapTimerRef.current = null;
      dragPosRef.current = null;
      setDragPos(null);
      setSnapping(false);
    }, SNAP_MS);
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const track = pointerRef.current;
    if (!track || track.pointerId !== event.pointerId) return;
    clearLongPress();
    pointerRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // 没 capture 成功过，忽略
    }
    if (track.consumed) {
      // 长按已经开过面板：这次抬起已消化，不再算单击
      lastTapUpRef.current = 0;
      return;
    }
    if (track.dragging) {
      draggingRef.current = false;
      lastTapUpRef.current = 0;
      const pos = dragPosRef.current;
      const cx = (pos?.left ?? 0) + size / 2;
      const cy = (pos?.top ?? 0) + size / 2;
      finishDrag(nearestPetSpot(wide, cx, cy));
      return;
    }
    // 没拖、没长按 → 抬起即「单击候选」：280ms 内没等到第二击才执行摸摸头
    const now = performance.now();
    clearTapTimer();
    if (now - lastTapUpRef.current <= DOUBLE_TAP_MS) {
      // 双击（第二击距第一击 ≤250ms）：立即取消待定单击 → 开面板 + 震动
      lastTapUpRef.current = 0;
      openSheet();
      return;
    }
    lastTapUpRef.current = now;
    tapTimerRef.current = window.setTimeout(() => {
      tapTimerRef.current = null;
      lastTapUpRef.current = 0;
      runSingleTap();
    }, TAP_PENDING_MS);
  };

  const handlePointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    const track = pointerRef.current;
    if (!track || track.pointerId !== event.pointerId) return;
    clearLongPress();
    pointerRef.current = null;
    if (track.dragging) {
      // 被系统打断（来电话 / 手势被抢）：放弃本次拖拽，回到记忆栖位
      draggingRef.current = false;
      dragPosRef.current = null;
      setDragPos(null);
      setSnapping(false);
    }
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openSheet();
    }
  };

  const rootStyle: CSSProperties = dragPos
    ? { left: dragPos.left, top: dragPos.top }
    : placement.style;
  const spotLabel = quiet ? 'quiet' : `${wide ? 'd' : 'm'}${wide ? spot.d : spot.m}`;

  return (
    <>
      <div
        ref={rootRef}
        className={`pet-root${drifting ? ' is-drifting' : ''}${snapping ? ' is-snapping' : ''}`}
        style={rootStyle}
        data-pet={quiet ? 'quiet' : 'normal'}
        data-spot={spotLabel}
      >
        {bubble ? <div className="pet-bubble">{bubble}</div> : null}
        <div
          ref={bodyRef}
          role="button"
          tabIndex={quiet ? -1 : 0}
          aria-label={`小文 Lv${level}，双击或长按打开养成面板`}
          className="pet-body relative block cursor-pointer"
          style={{ width: placement.size, height: placement.size }}
          onPointerDown={quiet ? undefined : handlePointerDown}
          onPointerMove={quiet ? undefined : handlePointerMove}
          onPointerUp={quiet ? undefined : handlePointerUp}
          onPointerCancel={quiet ? undefined : handlePointerCancel}
          onContextMenu={quiet ? undefined : (event) => event.preventDefault()}
          onKeyDown={quiet ? undefined : handleKeyDown}
        >
          {float ? <span className="pet-float">{float}</span> : null}
          <img
            src={source}
            alt=""
            draggable={false}
            className={`size-full select-none object-contain pet-breathe ${motion}`}
            style={{ filter: 'drop-shadow(0 6px 10px rgb(0 0 0 / 0.35))' }}
          />
        </div>
      </div>

      {sheetOpen ? (
        <PetSheet
          pet={pet}
          studentId={studentId}
          onClose={() => setSheetOpen(false)}
          onFed={(_next, line, leveledUp) => {
            // 快照由 PetSheet 写回缓存；这里只做桌宠侧的表现（开心帧 / 动作 / 气泡 / 飘字）
            setMood('happy');
            playMotion(leveledUp ? 'pet-level' : 'pet-feed', 480);
            showBubble(line, 3200);
            showFloat(`+${FEED_GROWTH} 成长 · −${FEED_COST} 学分`);
            if (moodTimer.current) window.clearTimeout(moodTimer.current);
            moodTimer.current = window.setTimeout(() => setMood('base'), 1400);
          }}
          onCheckedIn={(next, line) => {
            setMood('happy');
            playMotion('pet-pop', 180);
            showBubble(line, 3200);
            if (next.gained > 0) showFloat(`+${next.gained} 学分`);
            if (moodTimer.current) window.clearTimeout(moodTimer.current);
            moodTimer.current = window.setTimeout(() => setMood('base'), 1400);
          }}
        />
      ) : null}
    </>
  );
};

export default PetCompanion;
