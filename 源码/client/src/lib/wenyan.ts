import dayjs from 'dayjs';
import type {
  PracticeSessionSummary,
  PracticeQuestion,
  PracticeMode,
  SessionMode,
} from '@shared/api.interface';
import { clearLastPracticeConfig } from './last-practice';
import { clearMatchProgress } from './match';

export const WENYAN_COLORS = {
  bg: '#1A1A2E',
  card: '#16213E',
  primary: '#533483',
  primaryHover: '#7B4FB8',
  success: '#2ECC71',
  danger: '#E74C3C',
  warning: '#F39C12',
  info: '#3498DB',
  muted: '#B8C5D6',
};

export interface StudentSession {
  studentId: string;
  nickname: string;
  classId: string;
  className: string;
  classCode: string;
}

const STUDENT_KEY = 'wenyan_student';
const QUIZ_KEY = 'wenyan_quiz_state';
const RESULT_KEY = 'wenyan_last_result';

export function getStudentSession(): StudentSession | null {
  try {
    const raw = localStorage.getItem(STUDENT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const data = parsed as Partial<StudentSession>;
    if (!data.studentId || !data.nickname) return null;
    return {
      studentId: String(data.studentId),
      nickname: String(data.nickname),
      classId: String(data.classId ?? ''),
      className: String(data.className ?? ''),
      classCode: String(data.classCode ?? ''),
    };
  } catch {
    return null;
  }
}

export function saveStudentSession(session: StudentSession): void {
  const previous = getStudentSession();
  if (
    previous &&
    (previous.studentId !== session.studentId ||
      previous.nickname !== session.nickname ||
      previous.classId !== session.classId ||
      previous.classCode !== session.classCode)
  ) {
    clearQuizState();
    clearMatchProgress();
    sessionStorage.removeItem(RESULT_KEY);
    clearLastPracticeConfig();
  }
  localStorage.setItem(STUDENT_KEY, JSON.stringify(session));
}

export function clearStudentSession(): void {
  localStorage.removeItem(STUDENT_KEY);
  localStorage.removeItem(QUIZ_KEY);
  clearMatchProgress();
  clearLastPracticeConfig();
  sessionStorage.removeItem(QUIZ_KEY);
  sessionStorage.removeItem(RESULT_KEY);
}

export interface QuizQuestion extends PracticeQuestion {
  shuffledOptions: string[];
}

export interface StoredAnswer {
  selectedOption: string;
  isCorrect: boolean;
  wrongCount: number;
  correctAnswer: string;
  explain: string;
  /** R7：这一次是否真入账。老存档没有这个字段，按 undefined 处理（不提示、不飘分） */
  creditGained?: number;
  /** R7：没入账的具体原因（dup_today = 今天已计过 / daily_cap = 今日到顶） */
  creditReason?: 'ok' | 'dup_today' | 'daily_cap';
  /** 兼容旧存档：发版⑤ 之前只有这个布尔 */
  alreadyAnswered?: boolean;
}

export interface QuizState {
  studentId: string;
  sessionId: string;
  /** 含 timed / combo：游戏局走各自的玩法状态与结算 */
  mode: SessionMode;
  scopeText: string;
  plannedCount: number;
  startTime: string;
  /** 限时局的基础时长（60/120）；普通练习为 undefined */
  timedBaseSec?: number;
  /**
   * 限时局的计时修正量，正负两笔分开存（决策 91）：
   * - `timedBonusMs`：已挣到的加时。刷新后回填给计时器当"已用额度"，否则每刷一次
   *   又能多挣 30 秒；
   * - `timedPenaltyMs`：已扣掉的时间（正数表示扣了几毫秒）。
   * 刷新后剩余 = base − 实际流逝 + bonus − penalty，两笔都留，谁也不被抹。
   */
  timedBonusMs?: number;
  timedPenaltyMs?: number;
  /**
   * 连击闯关的档位状态（决策 97）。落本地是因为刷新后这一局还开着（A16），
   * 不存的话一刷新就从 D1 重来：既冤枉人，又等于给"刷新降档"开了口子。
   */
  comboTier?: number;
  comboProgress?: number;
  comboStreak?: number;
  questions: QuizQuestion[];
  currentIndex: number;
  answers: Record<string, StoredAnswer>;
  reported: Record<string, boolean>;
  reportNotes: Record<string, string>;
}

/** 限时局结束后只用于结算页展示的运行态统计：不落库、刷新即失（决策 80） */
export interface TimedRoundMeta {
  maxCombo: number;
  bonusSec: number;
  penaltySec: number;
  /** true = 题池答完而不是时间到 */
  exhausted: boolean;
}

/** 连击闯关结束后的运行态统计，同样只在结算页用一次（决策 97 / 102） */
export interface ComboRoundMeta {
  /** 本局到达过的最高档 */
  maxTier: number;
  /** 本局最长连击 */
  maxStreak: number;
  /** true = 达成 D8 通关；false = 答满 40 题收工 */
  cleared: boolean;
  /** 历史最高档（localStorage），用于结算页那行小字 */
  bestTier: number | null;
}

export type LastResult = PracticeSessionSummary & {
  timed?: TimedRoundMeta;
  combo?: ComboRoundMeta;
};

export function shuffleList<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function saveQuizState(state: QuizState): void {
  localStorage.setItem(QUIZ_KEY, JSON.stringify(state));
}

export function loadQuizState(studentId: string): QuizState | null {
  try {
    const raw = localStorage.getItem(QUIZ_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      clearQuizState();
      return null;
    }
    const data = parsed as Partial<QuizState>;
    if (data.studentId !== studentId) {
      clearQuizState();
      return null;
    }
    if (!data.sessionId || !Array.isArray(data.questions) || data.questions.length === 0) {
      clearQuizState();
      return null;
    }
    return {
      studentId: String(data.studentId),
      sessionId: String(data.sessionId),
      mode: (data.mode ?? 'group') as SessionMode,
      scopeText: String(data.scopeText ?? ''),
      plannedCount: Number(data.plannedCount ?? data.questions.length),
      startTime: String(data.startTime ?? new Date().toISOString()),
      timedBaseSec:
        typeof data.timedBaseSec === 'number' ? Number(data.timedBaseSec) : undefined,
      // 这里是白名单重建：新加字段必须在这里补一行，否则读出来天然是 undefined，
      // 页面随后再 saveQuizState 就把它永久写成 undefined（C29b 就是这么挂的）。
      timedBonusMs:
        typeof data.timedBonusMs === 'number' ? Number(data.timedBonusMs) : undefined,
      timedPenaltyMs:
        typeof data.timedPenaltyMs === 'number' ? Number(data.timedPenaltyMs) : undefined,
      comboTier:
        typeof data.comboTier === 'number' ? Number(data.comboTier) : undefined,
      comboProgress:
        typeof data.comboProgress === 'number' ? Number(data.comboProgress) : undefined,
      comboStreak:
        typeof data.comboStreak === 'number' ? Number(data.comboStreak) : undefined,
      questions: data.questions as QuizQuestion[],
      currentIndex: Number(data.currentIndex ?? 0),
      answers: (data.answers ?? {}) as Record<string, StoredAnswer>,
      reported: (data.reported ?? {}) as Record<string, boolean>,
      reportNotes: (data.reportNotes ?? {}) as Record<string, string>,
    };
  } catch {
    clearQuizState();
    return null;
  }
}

export function clearQuizState(): void {
  localStorage.removeItem(QUIZ_KEY);
  sessionStorage.removeItem(QUIZ_KEY);
}

export function saveLastResult(
  summary: PracticeSessionSummary,
  meta?: { timed?: TimedRoundMeta; combo?: ComboRoundMeta },
): void {
  const payload: LastResult = meta ? { ...summary, ...meta } : summary;
  sessionStorage.setItem(RESULT_KEY, JSON.stringify(payload));
}

export function loadLastResult(): LastResult | null {
  try {
    const raw = sessionStorage.getItem(RESULT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as LastResult;
  } catch {
    return null;
  }
}

/** 读站点 cookie（只用于拿网关的 CSRF 双提交令牌） */
function readCookie(name: string): string {
  if (typeof document === 'undefined') return '';
  const target = `${name}=`;
  for (const part of document.cookie.split(';')) {
    const item = part.trim();
    if (item.startsWith(target)) {
      try {
        return decodeURIComponent(item.slice(target.length));
      } catch {
        return item.slice(target.length);
      }
    }
  }
  return '';
}

/**
 * 解析应用挂载前缀（决策 96）。
 *
 * 平台把应用挂在 `/app/<appId>/` 下。页面里所有业务请求走 `axiosForBackend`，
 * 它的 `baseURL` 就是构建期的 `CLIENT_BASE_PATH`（即 `/app/<appId>/`），所以那些
 * `/api/...` 是相对路径、会被补上前缀。而手写的 `fetch`/`XHR` 拿以 `/` 开头的地址
 * 按**站点根**解析，落到 `https://<host>/api/...` → 网关直接 404 page not found。
 * 这就是 C38 第二次失败的原因：同步 XHR 本身通了，地址少了前缀。
 *
 * 取法以**实际所在的 pathname** 为准（页面被挂在哪，接口就在哪），
 * 再优先用平台注入的 appId。本地 `npm run dev` 没有 `/app/` 段，返回空串，
 * 退化成同源 `/api/...`，开发不受影响。
 */
function resolveAppBase(): string {
  if (typeof window === 'undefined') return '';
  const injected = window as typeof window & {
    MIAODA_APP_ID?: string;
    __platform__?: { appId?: string };
    csrfToken?: string;
  };
  const appId =
    injected.__platform__?.appId ??
    injected.MIAODA_APP_ID ??
    window.location.pathname.match(/\/app\/([^/]+)/)?.[1];
  if (appId) return `/app/${appId}`;
  const prefix = window.location.pathname.match(/^\/app\/[^/]+\//)?.[0];
  return prefix ? prefix.replace(/\/$/, '') : '';
}

/**
 * 网关 CSRF 双提交令牌（决策 96）。
 *
 * 与 `initAxiosConfig` 保持同一来源：平台会把它挂到 `window.csrfToken`，
 * 请求头名 `X-Suda-Csrf-Token`。cookie 只作兜底——某些灰度版本不下发全局变量。
 */
function readCsrfToken(): string {
  if (typeof window === 'undefined') return '';
  const fromWindow = (window as typeof window & { csrfToken?: string }).csrfToken;
  if (typeof fromWindow === 'string' && fromWindow) return fromWindow;
  return readCookie('suda-csrf-token');
}

/**
 * 页面关闭 / 崩溃时的兜底结算（决策 83 + 95 + 96）。
 *
 * 三次演进，别再踩回去：
 * 1. `navigator.sendBeacon`：设不了请求头 → 网关双提交失败 403，异常被吞 → 静默失效。
 * 2. 同步 XHR 带头：发得出去，但地址写成 `/api/...` 绕过了 `/app/<appId>` 前缀 → 404。
 * 3. 现在：地址用 `resolveAppBase()` 拼前缀，请求首选 `fetch(..., { keepalive: true })`
 *    ——能带头、**不阻塞页面卸载**，正是这个场景该用的 API；同步 XHR 降为兜底。
 *
 * 只发一路：重复发同一地址只多出失败请求，真正的双保险在服务端扫窗（决策 95）。
 */
export function finishBeacon(sessionId: string, studentId: string): void {
  if (typeof window === 'undefined' || !sessionId || !studentId) return;
  const url = `${resolveAppBase()}/api/practice/${encodeURIComponent(sessionId)}/finish?studentId=${encodeURIComponent(studentId)}`;
  const csrf = readCsrfToken();
  const headers: Record<string, string> = { 'x-student-id': studentId };
  if (csrf) headers['x-suda-csrf-token'] = csrf;

  try {
    if (typeof fetch === 'function') {
      const pending = fetch(url, {
        method: 'POST',
        keepalive: true,
        credentials: 'same-origin',
        headers,
      });
      if (pending && typeof pending.catch === 'function') {
        pending.catch(() => {
          // 页面已在卸载，失败无法补救；服务端扫窗会收尾这一局
        });
      }
      return;
    }
  } catch {
    // keepalive fetch 不可用 → 退到同步 XHR
  }

  try {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, false);
    xhr.setRequestHeader('x-student-id', studentId);
    if (csrf) xhr.setRequestHeader('x-suda-csrf-token', csrf);
    xhr.send();
  } catch {
    // 静默失败：这条链路只是兜底，不能因为发不出去打断页面卸载
  }
}

export function clearLastResult(): void {
  sessionStorage.removeItem(RESULT_KEY);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = dayjs(iso);
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm') : '—';
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return '—';
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return `${total} 秒`;
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes} 分 ${rest} 秒`;
}

export function formatAccuracy(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `${Number(value).toFixed(1)}%`;
}

export interface ResultTier {
  title: string;
  color: string;
  background: string;
  border: string;
  description: string;
}

export function getResultTier(accuracy: number): ResultTier {
  if (accuracy >= 90) {
    return {
      title: '太棒了',
      color: WENYAN_COLORS.success,
      background: 'rgba(46, 204, 113, 0.14)',
      border: 'rgba(46, 204, 113, 0.45)',
      description: '实词掌握得很扎实，继续保持。',
    };
  }
  if (accuracy >= 70) {
    return {
      title: '做得不错',
      color: WENYAN_COLORS.info,
      background: 'rgba(52, 152, 219, 0.14)',
      border: 'rgba(52, 152, 219, 0.45)',
      description: '整体不错，把错题再过一遍会更稳。',
    };
  }
  if (accuracy >= 50) {
    return {
      title: '继续努力',
      color: WENYAN_COLORS.warning,
      background: 'rgba(243, 156, 18, 0.14)',
      border: 'rgba(243, 156, 18, 0.45)',
      description: '基础还在，重点复习错题里的义项。',
    };
  }
  return {
    title: '需要加强',
    color: WENYAN_COLORS.danger,
    background: 'rgba(231, 76, 60, 0.14)',
    border: 'rgba(231, 76, 60, 0.45)',
    description: '先把错题重做一遍，再回来看解析。',
  };
}

export function downloadCsvFile(filename: string, csv: string): void {
  // UTF-8 BOM 让 WPS / Excel 打开中文 CSV 不乱码
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function scrollOnFocus(event: { currentTarget: HTMLElement }): void {
  const target = event.currentTarget;
  // 等移动端键盘弹起后再滚动，避免输入框被键盘或底部工具栏挡住
  window.setTimeout(() => {
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, 260);
}
