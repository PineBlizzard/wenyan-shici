/**
 * 小文浮层落位（第八轮 R8-02 / 决策 184、185）
 *
 * 从第七轮的「进站随机抽点、刷新重抽」改成「固定栖位 + 可拖拽吸附 + localStorage 记忆」：
 * - 桌面（窗口宽 ≥ 880）：4 个候选栖位 d0–d3（内容列左右两侧 × 20% / 58% 两个高度），默认 d3（右 · 58%）；
 * - 手机（窗口宽 < 880）：2 个候选栖位 m0 / m1（右下 / 左下，64px 贴底），默认 m0 右下；
 * - 记忆键 `wy:pet_spot_v1` = `{"d":0..3,"m":0..1}`：按断点各存一位（旋屏 / 改窗口宽度不错位）；
 *   缺省 / 非法 / 读不了 → 一律回默认 `{d:3, m:0}`；
 * - 答题页 quiet：仍然只有右下 1 点（72px，right:10 / bottom:88），不可拖、不接手势。
 *
 * 本模块只有纯函数与 localStorage 读写，不依赖 React（方便验收脚本直接 import 验证栖位表）。
 *
 * 栖位编号表（§2.2 唯一真源）：
 * | 档 / 编号 | 位置        | 样式                                                | 默认 |
 * | 桌面 d0   | 左 · 20% 高 | left: max(8px, calc(50% - 404px)); top: 20%          |      |
 * | 桌面 d1   | 右 · 20% 高 | right: max(8px, calc(50% - 404px)); top: 20%         |      |
 * | 桌面 d2   | 左 · 58% 高 | left: max(8px, calc(50% - 404px)); top: 58%          |      |
 * | 桌面 d3   | 右 · 58% 高 | right: max(8px, calc(50% - 404px)); top: 58%         | ✅   |
 * | 手机 m0   | 右下        | right: 10; bottom: 12                                | ✅   |
 * | 手机 m1   | 左下        | left: 10; bottom: 12                                 |      |
 */
import type { CSSProperties } from 'react';

export interface PetPlacement {
  /** 宠物显示边长（px）：手机 64 / 桌面 128 / 答题页 72 */
  size: number;
  style: CSSProperties;
  /** 桌宠相对内容列的一侧（保留给调试 / 验收读数） */
  side: 'left' | 'right';
}

/** 内容列宽 520 的一半 */
const COLUMN = 260;
/** 桌面宠物与内容列的间距 */
const GAP = 16;
const DESKTOP_SIZE = 128;

/**
 * 「桌面 4 点」门槛：520（列宽）+ 2×(128 宠物 + 16 间距) + 2×8 边距 = 824px，
 * 取 880 多留 56px 兜滚动条；≥880 时 `calc(50% - 404px)` ≥ 36px，不会出负坐标。
 */
export const PET_WIDE_MIN_WIDTH = 880;

/** 手机档宠物边长与贴底距离 */
export const PET_MOBILE_SIZE = 64;
const MOBILE_BOTTOM = 12;
const MOBILE_SIDE = 10;

/** 手机档要留的底部安全带 = 宠物边长 + 贴底 + 4px 呼吸位（Layout 的 .pet-safe 用） */
export const PET_SAFE_PAD = PET_MOBILE_SIZE + MOBILE_BOTTOM + 4;

/** 候选栖位个数 */
export const PET_DESKTOP_SPOT_COUNT = 4;
export const PET_MOBILE_SPOT_COUNT = 2;

/** 栖位记忆（按断点各存一位） */
export interface PetSpotMemory {
  d: number;
  m: number;
}

export const PET_SPOT_STORAGE_KEY = 'wy:pet_spot_v1';
/** 默认栖位：桌面 d3（右 · 58% 高）/ 手机 m0（右下） */
export const PET_DEFAULT_SPOT: PetSpotMemory = { d: 3, m: 0 };

function normalizeSpot(value: unknown, count: number, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < count
    ? value
    : fallback;
}

/** 读栖位记忆：缺省 / 非法 / 隐私模式读不了 → 默认 {d:3, m:0} */
export function readPetSpot(): PetSpotMemory {
  try {
    const raw = window.localStorage.getItem(PET_SPOT_STORAGE_KEY);
    if (!raw) return { ...PET_DEFAULT_SPOT };
    const parsed = JSON.parse(raw) as Partial<PetSpotMemory> | null;
    return {
      d: normalizeSpot(parsed?.d, PET_DESKTOP_SPOT_COUNT, PET_DEFAULT_SPOT.d),
      m: normalizeSpot(parsed?.m, PET_MOBILE_SPOT_COUNT, PET_DEFAULT_SPOT.m),
    };
  } catch {
    return { ...PET_DEFAULT_SPOT };
  }
}

/** 写栖位记忆：只改当前断点那一位，另一位保持原样（先读回校验再落盘） */
export function writePetSpot(wide: boolean, index: number): PetSpotMemory {
  const current = readPetSpot();
  const next: PetSpotMemory = wide
    ? { ...current, d: normalizeSpot(index, PET_DESKTOP_SPOT_COUNT, PET_DEFAULT_SPOT.d) }
    : { ...current, m: normalizeSpot(index, PET_MOBILE_SPOT_COUNT, PET_DEFAULT_SPOT.m) };
  try {
    window.localStorage.setItem(PET_SPOT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 隐私模式写不了就只在内存里换位：本次会话照常吸附，刷新回默认
  }
  return next;
}

/** 桌面 / 手机候选栖位的视口中心点：拖拽松手时按「离哪个候选位最近」吸附 */
export function petSpotCenters(wide: boolean): { index: number; cx: number; cy: number }[] {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (wide) {
    const offset = Math.max(8, vw / 2 - (COLUMN + DESKTOP_SIZE + GAP));
    const leftCx = offset + DESKTOP_SIZE / 2;
    const rightCx = vw - offset - DESKTOP_SIZE / 2;
    const topCy = vh * 0.2 + DESKTOP_SIZE / 2;
    const lowCy = vh * 0.58 + DESKTOP_SIZE / 2;
    return [
      { index: 0, cx: leftCx, cy: topCy },
      { index: 1, cx: rightCx, cy: topCy },
      { index: 2, cx: leftCx, cy: lowCy },
      { index: 3, cx: rightCx, cy: lowCy },
    ];
  }
  const cy = vh - MOBILE_BOTTOM - PET_MOBILE_SIZE / 2;
  return [
    { index: 0, cx: vw - MOBILE_SIDE - PET_MOBILE_SIZE / 2, cy },
    { index: 1, cx: MOBILE_SIDE + PET_MOBILE_SIZE / 2, cy },
  ];
}

/** 离 (cx, cy) 最近的候选栖位编号 */
export function nearestPetSpot(wide: boolean, cx: number, cy: number): number {
  let best = wide ? PET_DEFAULT_SPOT.d : PET_DEFAULT_SPOT.m;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const spot of petSpotCenters(wide)) {
    const dist = (spot.cx - cx) ** 2 + (spot.cy - cy) ** 2;
    if (dist < bestDist) {
      bestDist = dist;
      best = spot.index;
    }
  }
  return best;
}

/** 桌面：index % 2 === 0 → 左，index < 2 → 20% 高（0=左20 / 1=右20 / 2=左58 / 3=右58） */
function desktopSpot(index: number): PetPlacement {
  const offset = `max(8px, calc(50% - ${COLUMN + DESKTOP_SIZE + GAP}px))`;
  const side: 'left' | 'right' = index % 2 === 0 ? 'left' : 'right';
  const top = index < 2 ? '20%' : '58%';
  return {
    size: DESKTOP_SIZE,
    side,
    style: side === 'left' ? { left: offset, top } : { right: offset, top },
  };
}

/** 手机：0 = 右下 / 1 = 左下，64px 贴底，靠 Layout 的底部安全带让位 */
function mobileSpot(index: number): PetPlacement {
  return index === 1
    ? { size: PET_MOBILE_SIZE, side: 'left', style: { left: MOBILE_SIDE, bottom: MOBILE_BOTTOM } }
    : { size: PET_MOBILE_SIZE, side: 'right', style: { right: MOBILE_SIDE, bottom: MOBILE_BOTTOM } };
}

/**
 * 答题页降级：只在右下角一点、72px。
 * 保留 bottom 88：答题页底部是「下一题」吸底条，探头窗口只有 1.2s，实测 0 重叠。
 */
function quizSpot(): PetPlacement {
  return { size: 72, side: 'right', style: { right: 10, bottom: 88 } };
}

/** 纯函数：quiet → 答题页一点；wide → 桌面 d0–d3；否则手机 m0–m1（越界回默认栖位） */
export function petPlacement(quiet: boolean, wide: boolean, spotIndex: number): PetPlacement {
  if (quiet) return quizSpot();
  if (wide) {
    return desktopSpot(normalizeSpot(spotIndex, PET_DESKTOP_SPOT_COUNT, PET_DEFAULT_SPOT.d));
  }
  return mobileSpot(normalizeSpot(spotIndex, PET_MOBILE_SPOT_COUNT, PET_DEFAULT_SPOT.m));
}
