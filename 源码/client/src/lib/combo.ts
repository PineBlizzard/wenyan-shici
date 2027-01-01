/* 连击闯关：状态机 + 历史最高档（决策 97 / 98 / 102）
 *
 * 为什么状态机放在 lib 而不是页面里：`QuizPage` 本来就 900 多行，档位升降这套
 * "答对升档、答错回退、D8 通关"的逻辑混在渲染里，改一格就要重读整个页面。
 * 这里是一个纯函数 + 两个 localStorage 读写，页面只负责把结果画出来。
 */
import { COMBO_MAX_TIER, comboTargetOf } from '@shared/api.interface';

export interface ComboProgress {
  /** 当前档位，1 起算，最大 8 */
  tier: number;
  /** 本档已连对几题（0 ≤ progress < comboTargetOf(tier)） */
  progress: number;
  /** 当前连击（跨档不清零，答错归零） */
  streak: number;
  /** true = 已达成 D8，页面该去结算了 */
  cleared: boolean;
}

export const INITIAL_COMBO_PROGRESS: ComboProgress = {
  tier: 1,
  progress: 0,
  streak: 0,
  cleared: false,
};

/**
 * 吃一道题，吐下一个状态。
 *
 * - 答对：本档进度 +1、连击 +1；进度满档 → 升一档、进度清零、**连击不清零**；
 *   在 D8 满档 → `cleared=true`（不再往上加档位）。
 * - 答错：**回退一档**、本档进度清零、连击归零；已在 D1 时只清连击，不掉出游戏（决策 97）。
 */
export function applyComboAnswer(
  state: ComboProgress,
  isCorrect: boolean,
): ComboProgress {
  const tier = clampTier(state.tier);
  if (!isCorrect) {
    return {
      tier: Math.max(1, tier - 1),
      progress: 0,
      streak: 0,
      cleared: false,
    };
  }
  const streak = state.streak + 1;
  const progress = state.progress + 1;
  const target = comboTargetOf(tier);
  if (target > 0 && progress >= target) {
    if (tier >= COMBO_MAX_TIER) {
      return { tier, progress: target, streak, cleared: true };
    }
    return { tier: tier + 1, progress: 0, streak, cleared: false };
  }
  return { tier, progress, streak, cleared: false };
}

function clampTier(tier: number): number {
  if (!Number.isFinite(tier)) return 1;
  return Math.min(COMBO_MAX_TIER, Math.max(1, Math.round(tier)));
}

/* ---- 历史最高档：只存本地，不落库、不同步（决策 102） ---- */

export interface ComboBest {
  tier: number;
  streak: number;
  /** ISO 时间，仅用于「什么时候打到的」这句小字 */
  at: string;
}

const bestKeyOf = (studentId: string): string => `wy:combo-best:${studentId}`;

/** 读不到 / 解析失败 / 版本错乱一律当没有，不让脏数据把 HUD 打崩 */
export function loadComboBest(studentId: string): ComboBest | null {
  if (!studentId) return null;
  try {
    const raw = localStorage.getItem(bestKeyOf(studentId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const data = parsed as Partial<ComboBest>;
    const tier = Number(data.tier);
    if (!Number.isFinite(tier) || tier < 1) return null;
    return {
      tier: clampTier(tier),
      streak: Math.max(0, Math.round(Number(data.streak) || 0)),
      at: typeof data.at === 'string' ? data.at : '',
    };
  } catch {
    return null;
  }
}

/** 只在真的刷新纪录时写；返回写入后的最高档，方便页面直接拿去渲染 */
export function saveComboBest(
  studentId: string,
  tier: number,
  streak: number,
): ComboBest | null {
  if (!studentId) return null;
  const next: ComboBest = {
    tier: clampTier(tier),
    streak: Math.max(0, Math.round(streak) || 0),
    at: new Date().toISOString(),
  };
  const prev = loadComboBest(studentId);
  if (prev && prev.tier > next.tier) return prev;
  try {
    localStorage.setItem(bestKeyOf(studentId), JSON.stringify(next));
    return next;
  } catch {
    return prev;
  }
}
