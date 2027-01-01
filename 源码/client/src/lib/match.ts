import type { MatchPairResult, MatchScreen } from '@shared/api.interface';

/**
 * 义项配对的本地进度（决策 126）。
 *
 * 为什么不落库：服务端**故意不存**"哪句配哪个义项"（一局一次定死、判定只认
 * `question.answer`），所以断点续做没有可恢复的东西，本轮又是零 DDL。
 * 于是 15 对题面本身只能存在这台手机上——A16 要求"刷新后仍在答题页并接着连"，
 * 没有这份本地状态就做不到。
 *
 * 键名沿用 `wenyan_` 前缀（与 `wenyan_quiz_state`、`wenyan_student` 一致）。
 * 和服务端会话的关系：本地是"题面 + 已经连了什么"的唯一来源，服务端只记账。
 * 本地丢了（清缓存 / 换手机）就只能重开一局——`startMatch` 会顺手收掉上一局，
 * 不会留悬挂会话。
 */
export const MATCH_STORE_KEY = 'wenyan_match_state';

export interface MatchProgress {
  studentId: string;
  sessionId: string;
  scopeText: string;
  startTime: string;
  /** 3 屏 × 5 对的题面，整局一次下发 */
  screens: MatchScreen[];
  /** 当前屏（0 起算）。已提交但还没进下一屏时仍停在这一屏 */
  currentIndex: number;
  /** 已提交屏的结果：屏序 → 逐对结果（服务端返回什么就存什么） */
  results: Record<number, MatchPairResult[]>;
  /** 已提交屏的连线：屏序 → { 例句下标: 义项文本 }，刷新后用来回显判定 */
  links: Record<number, Record<number, string>>;
  /** 服务端算的累计，前端不自己加（决策 124） */
  totalAnswered: number;
  totalCorrect: number;
}

export function saveMatchProgress(state: MatchProgress): void {
  try {
    localStorage.setItem(MATCH_STORE_KEY, JSON.stringify(state));
  } catch {
    // 隐私模式 / 配额满：这一局照常能打完，只是刷新后接不回来
  }
}

export function clearMatchProgress(): void {
  try {
    localStorage.removeItem(MATCH_STORE_KEY);
  } catch {
    // 读不出写不进都不影响当前这一局
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const isScreen = (value: unknown): value is MatchScreen => {
  if (!isRecord(value)) return false;
  return (
    typeof value.word === 'string' &&
    Array.isArray(value.examples) &&
    Array.isArray(value.senses) &&
    value.examples.length > 0 &&
    value.senses.length > 0
  );
};

/**
 * 读本地进度。
 *
 * 这里是**白名单重建**，不是 `JSON.parse` 直接当类型用：新加字段必须在这里补一行，
 * 否则读出来天然是 undefined，页面下一次写回就把它永久写成 undefined
 * （第五轮 C29b 就是这么挂的）。学生换了就整份作废。
 */
export function loadMatchProgress(studentId: string): MatchProgress | null {
  try {
    const raw = localStorage.getItem(MATCH_STORE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) {
      clearMatchProgress();
      return null;
    }
    if (parsed.studentId !== studentId) {
      clearMatchProgress();
      return null;
    }
    if (typeof parsed.sessionId !== 'string' || !parsed.sessionId) {
      clearMatchProgress();
      return null;
    }
    const screens = Array.isArray(parsed.screens) ? parsed.screens.filter(isScreen) : [];
    if (screens.length === 0) {
      clearMatchProgress();
      return null;
    }
    const currentIndex = Math.min(
      Math.max(0, Number(parsed.currentIndex ?? 0) || 0),
      screens.length - 1,
    );
    const results: Record<number, MatchPairResult[]> = {};
    if (isRecord(parsed.results)) {
      for (const [key, value] of Object.entries(parsed.results)) {
        if (Array.isArray(value)) results[Number(key)] = value as MatchPairResult[];
      }
    }
    const links: Record<number, Record<number, string>> = {};
    if (isRecord(parsed.links)) {
      for (const [key, value] of Object.entries(parsed.links)) {
        if (isRecord(value)) links[Number(key)] = value as Record<number, string>;
      }
    }
    return {
      studentId: String(parsed.studentId),
      sessionId: String(parsed.sessionId),
      scopeText: String(parsed.scopeText ?? ''),
      startTime: String(parsed.startTime ?? new Date().toISOString()),
      screens,
      currentIndex,
      results,
      links,
      totalAnswered: Number(parsed.totalAnswered ?? 0) || 0,
      totalCorrect: Number(parsed.totalCorrect ?? 0) || 0,
    };
  } catch {
    clearMatchProgress();
    return null;
  }
}

/** 一屏连了几对（模板里要显示 n / 5） */
export function countLinked(links: Record<number, string>): number {
  return Object.keys(links).length;
}
