import { wenyan } from '@client/src/api';
import {
  DEFAULT_TIMED_DURATION,
  isPracticeMode,
  isTimedDuration,
  type PracticeMode,
  type StartPracticeRequest,
  type StartPracticeResponse,
  type UnfinishedPracticeResponse,
} from '@shared/api.interface';
import {
  QuizState,
  QuizQuestion,
  StoredAnswer,
  clearQuizState,
  getStudentSession,
  loadQuizState,
  saveQuizState,
  shuffleList,
} from './wenyan';
import { saveLastPracticeConfig } from './last-practice';

export function buildQuizState(
  response: StartPracticeResponse,
  studentId: string,
  timedBaseSec?: number,
): QuizState {
  // 选项顺序每次进入题目随机打乱，但正确答案仍按选项原文比对
  const questions = response.questions.map((question) => ({
    ...question,
    shuffledOptions: shuffleList(question.options),
  }));
  // R8-22（决策 213）：连击新局也要写档位初值（D1 / 0 / 0）。
  // 不写的话 comboTier 是 undefined，use-combo-round 会把「新局」当成「服务端续做局」，
  // HUD 误显示「续做局 · 档位从 D1 重新起算」；buildResumeQuizState 仍不写 → 只有真续做局才提示。
  const comboFields =
    response.mode === 'combo'
      ? { comboTier: 1, comboProgress: 0, comboStreak: 0 }
      : {};
  return {
    studentId,
    sessionId: response.sessionId,
    mode: response.mode,
    scopeText: response.scopeText,
    plannedCount: response.plannedCount,
    startTime: response.startTime,
    timedBaseSec:
      response.mode === 'timed'
        ? (timedBaseSec ?? parseTimedBaseFromScope(response.scopeText))
        : undefined,
    ...comboFields,
    questions,
    currentIndex: 0,
    answers: {},
    reported: {},
    reportNotes: {},
  };
}

/**
 * 从 `限时冲刺 · 第 1 组 · 60 秒` 里取基础时长。
 *
 * 正常路径是 `start` 的响应直接带 `durationSec`（由 `beginPractice` 传进来）；
 * 这里只是本地状态被旧版本写坏时的兜底，取不到按 60。
 */
function parseTimedBaseFromScope(scopeText: string): number {
  const match = /·\s*(\d+)\s*秒/.exec(scopeText);
  const value = Number(match?.[1]);
  return isTimedDuration(value) ? value : DEFAULT_TIMED_DURATION;
}

export async function beginPractice(
  studentId: string,
  request: StartPracticeRequest,
): Promise<QuizState> {
  const response = await wenyan.startPractice(studentId, request);
  const state = buildQuizState(response, studentId, request.durationSec);
  saveQuizState(state);
  const owner = getStudentSession();
  // 限时冲刺不进"上次配置卡"：它不是练习配置，重开一局要重新选时长；
  // R8-19（决策 212）：篇目练习也不进（没有 groupNo / word，存了会变出一张空参数的「上次练习」卡）
  if (
    owner &&
    owner.studentId === studentId &&
    request.mode !== 'work' &&
    isPracticeMode(request.mode)
  ) {
    saveLastPracticeConfig(owner, {
      mode: request.mode,
      groupNo: request.groupNo,
      word: request.word,
      count: response.plannedCount,
    });
  }
  return state;
}

export function buildResumeQuizState(
  data: UnfinishedPracticeResponse,
  studentId: string,
): QuizState {
  const answeredQuestions: QuizQuestion[] = data.answered.map((item) => ({
    id: item.id,
    word: item.word,
    groupNo: item.groupNo,
    stem: item.stem,
    options: item.options,
    optionCount: item.optionCount,
    type: item.type,
    shuffledOptions: item.options,
  }));
  const remainingQuestions: QuizQuestion[] = data.remainingQuestions.map((item) => ({
    ...item,
    shuffledOptions: shuffleList(item.options),
  }));
  const questions = [...answeredQuestions, ...remainingQuestions];
  const answers: Record<string, StoredAnswer> = {};
  const reported: Record<string, boolean> = {};
  const reportNotes: Record<string, string> = {};
  for (const item of data.answered) {
    const key = String(item.id);
    answers[key] = {
      selectedOption: item.selectedOption,
      isCorrect: item.isCorrect,
      wrongCount: item.wrongCount,
      correctAnswer: item.correctAnswer,
      explain: item.explain,
    };
    if (item.reported) reported[key] = true;
    if (item.reportNote) reportNotes[key] = item.reportNote;
  }
  return {
    studentId,
    sessionId: data.sessionId,
    mode: data.mode,
    scopeText: data.scopeText,
    plannedCount: data.plannedCount,
    startTime: data.startTime,
    questions,
    currentIndex: Math.min(
      data.answered.length,
      Math.max(0, questions.length - 1),
    ),
    answers,
    reported,
    reportNotes,
  };
}

/**
 * 续做某一局。
 * `includeGames`（决策 228）：记录页（记录详情 / 记录列表）点「继续作答」续的是用户明确点开的那一局，
 * combo / timed / match 也要查得到。服务端 `getUnfinishedPractice` 默认按 B13 红线排除游戏局
 * （防主菜单长出「点进去就结束」的断点卡），所以默认仍是 false；只有记录页显式续局才传 true。
 */
export async function resumePracticeSession(
  studentId: string,
  sessionId?: string,
  includeGames = false,
): Promise<QuizState | null> {
  const local = loadQuizState(studentId);
  const server = await wenyan.fetchUnfinishedPractice(studentId, sessionId, includeGames);
  if (!server) {
    if (local && (!sessionId || local.sessionId === sessionId)) {
      clearQuizState();
    }
    return null;
  }
  if (local && local.sessionId === server.sessionId) {
    return local;
  }
  const state = buildResumeQuizState(server, studentId);
  saveQuizState(state);
  return state;
}

export function startWrongReview(studentId: string): Promise<QuizState> {
  const mode: PracticeMode = 'wrong_review';
  return beginPractice(studentId, { mode });
}
