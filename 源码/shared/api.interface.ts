/* 文言实词在线刷题 · 前后端共享类型与固定取值 */

/* R8-19（决策 212）：PRACTICE_MODES 加 `work`（按篇目练这一篇）。
 * `work` 是真练习模式：进默认刷题榜（LEADERBOARD_MODES = PRACTICE_MODES）、
 * 进断点续做（getUnfinishedPractice 的 PRACTICE_MODES 白名单）、走 resolveResumePool 反解。
 * 已在 `startPractice` 的 else 分支校验（rawCount）之前挂独立分支，不读 count。 */
export const PRACTICE_MODES = ['group', 'word', 'all', 'wrong_review', 'work'] as const;
export type PracticeMode = (typeof PRACTICE_MODES)[number];
export const isPracticeMode = (v: string): v is PracticeMode =>
  (PRACTICE_MODES as readonly string[]).includes(v);
export const PRACTICE_MODE_LABELS: Record<PracticeMode, string> = {
  group: '分组练习',
  word: '单字练习',
  all: '全部随机',
  wrong_review: '错题重做',
  work: '篇目练习',
};

/* ---- 模式常量分三层（决策 85） ----
 * 为什么要分开：`PRACTICE_MODES` 是全站校验的源头（`isPracticeMode`），
 * 把游戏模式塞进去，它就会在所有按 mode 分支的地方被放行——最危险的是
 * 断点续做：`resolveResumePool` 的 else 分支会给 timed 拿"全部实词"，
 * 再被当成没做完的练习推回主菜单。所以：
 *   1) `PRACTICE_MODES` 只放老四样，一个都不动；
 *   2) 游戏模式单独一张表 `GAME_MODES`，由自己的写入路径校验；
 *   3) 榜单用白名单 `LEADERBOARD_MODES`，fail-closed——以后新增模式不写进来，
 *      它就不会悄悄混进默认刷题榜，而是先"消失"，开发期立刻能发现。
 */
/* 第六轮往这里加游戏：R6-1 加 `combo`，R6-2 加 `match`。
 * 一次只加一个模式，是因为加进来的那一刻 `startPractice` 就认得它了——
 * 先加常量后写分支，中间那段时间它会被当成"筛一遍全库再随便取"的练习模式。
 * R6-2：`match` 加进来的同一批就写好 `/practice/match/start` 与 `startPractice`
 * 里的显式拦截，所以它不会被当成练习模式抽题。
 */
export const GAME_MODES = ['timed', 'combo', 'match'] as const;
export type GameMode = (typeof GAME_MODES)[number];
export const isGameMode = (v: string): v is GameMode =>
  (GAME_MODES as readonly string[]).includes(v);
export const GAME_MODE_LABELS: Record<GameMode, string> = {
  timed: '限时冲刺',
  combo: '连击闯关',
  match: '义项配对',
};

/** 默认刷题榜的白名单：就是 PRACTICE_MODES（含第八轮的 work，决策 212） */
export const LEADERBOARD_MODES = PRACTICE_MODES;

/** 会话表里可能出现的全部 mode（练习 + 游戏），仅用于展示与校验 */
export type SessionMode = PracticeMode | GameMode;
export const isSessionMode = (v: string): v is SessionMode =>
  isPracticeMode(v) || isGameMode(v);
export const SESSION_MODE_LABELS: Record<SessionMode, string> = {
  ...PRACTICE_MODE_LABELS,
  ...GAME_MODE_LABELS,
};
/** mode 转中文；遇到不认识的历史值原样返回，不抛错、不显示空白 */
export const getSessionModeLabel = (mode: string): string =>
  (SESSION_MODE_LABELS as Record<string, string>)[mode] ?? mode;

/* ---- 限时冲刺的玩法参数（决策 80 / 84） ----
 * 这些数是"玩法"，不是"数据"：只活在客户端计时器与服务端截断校验里，
 * 不落库、不加列，也不进榜单口径（榜单只认答对数/错误数/真实用时）。
 */
/** 可选基础时长（秒） */
export const TIMED_DURATIONS = [60, 120] as const;
export type TimedDuration = (typeof TIMED_DURATIONS)[number];
export const isTimedDuration = (v: unknown): v is TimedDuration =>
  (TIMED_DURATIONS as readonly number[]).includes(Number(v));
export const DEFAULT_TIMED_DURATION: TimedDuration = 60;
/** 一局最多取多少道题（防守：按每题最快 1 秒算，120 秒也够用） */
export const TIMED_MAX_PLANNED = 60;
/** 答错扣几秒 */
export const TIMED_PENALTY_SECONDS = 3;
/** 连击达到几题开始加时 */
export const TIMED_BONUS_MIN_COMBO = 3;
/** 连击加时每次加几秒（不递增） */
export const TIMED_BONUS_SECONDS = 2;
/** 一局总加时上限（也是服务端时长截断的允许量） */
export const TIMED_BONUS_CAP = 30;

/* ---- 连击闯关的玩法参数（决策 97 / 98 / 101，口径总表 1.1） ----
 * 档位＝"稳定度"，不是难度：题库没有难度标记，做出来的难度是假的。
 * 数字只在这里写一次：服务端抽题上限、前端状态机、HUD 档位条、结算页全读这张表。
 */
/** D1–D8 每档需要的连对题数（累计 1 / 3 / 5 / 8 / 11 / 15 / 19 / 24） */
export const COMBO_TIER_TARGETS = [1, 2, 2, 3, 3, 4, 4, 5] as const;
export const COMBO_TIER_COUNT = COMBO_TIER_TARGETS.length;
/** 通关档位（1 起算） */
export const COMBO_MAX_TIER = COMBO_TIER_COUNT;
/** 一局最多出多少题；达成 D8 与答满 40 题，先到先结 */
export const COMBO_MAX_QUESTIONS = 40;
/** 档位名：D1…D8 */
export const comboLabel = (tier: number): string => `D${tier}`;
/** 某一档需要连对几题；越界返回 0，避免 HUD 拿到脏值崩掉 */
export const comboTargetOf = (tier: number): number =>
  COMBO_TIER_TARGETS[tier - 1] ?? 0;

/* ---- 义项配对的玩法参数（决策 121 / 123，口径总表 1.2） ----
 * 一屏 5 对（同屏同一个词）、一局 3 屏 15 对（3 个不同的词）。
 * 进池门槛不是"义项数 ≥5"：还要"这 5 对能同时取到例句与义项"，
 * 也就是该词**有出处的题 ≥5 且答案互不相同**——实测 60 词（唯一出局的是
 * 「疾」，它名下 `id=190` 提不出例句）。数字只写在这里。
 */
/** 一屏几对 */
export const MATCH_PAIRS_PER_SCREEN = 5;
/** 一局几屏 */
export const MATCH_SCREEN_COUNT = 3;
/** 一局总对数（= 15，也是 plannedCount） */
export const MATCH_TOTAL_PAIRS = MATCH_PAIRS_PER_SCREEN * MATCH_SCREEN_COUNT;
/** 进池门槛：该词有出处的题至少几条、且答案互不相同 */
export const MATCH_MIN_EXCERPTED_QUESTIONS = MATCH_PAIRS_PER_SCREEN;

/** 配对题的一句例句：正文与出处分开给，前端不用再解析 stem */
export interface MatchExample {
  /** 对应题目 id，提交时原样回传（服务端靠它取标准答案） */
  questionId: number;
  /** 引文正文（不含「」与出处） */
  example: string;
  /** 出处，如「韩愈《师说》」；没有出处就是空串 */
  source: string;
  /** R7-B：这一句对应题目的篇目（无篇目为 null） */
  workId?: number | null;
  workTitle?: string | null;
}

/** 一屏 = 同一个词的 5 句例句 + 5 个义项（两侧顺序各自独立打过乱） */
export interface MatchScreen {
  /** 0 起算的屏序 */
  index: number;
  /** 本屏考的词，前端拿它做例句内高亮（不存字符偏移） */
  word: string;
  examples: MatchExample[];
  senses: string[];
}

export interface MatchStartResponse {
  sessionId: string;
  mode: 'match';
  scopeText: string;
  plannedCount: number;
  startTime: string;
  screens: MatchScreen[];
}

/** 提交的一对：哪一句题、连的是哪个义项文本 */
export interface MatchSubmitPair {
  questionId: number;
  selectedSense: string;
}

export interface MatchSubmitRequest {
  /** 一屏 5 对，缺一位都不给提交（前端也会拦） */
  pairs: MatchSubmitPair[];
}

export interface MatchPairResult {
  questionId: number;
  selectedSense: string;
  /** 标准答案（义项文本），前端标绿用 */
  correctSense: string;
  isCorrect: boolean;
  explain: string;
  wrongCount: number;
  /** 这一对之前已经提交过（重复提交不该再计分） */
  alreadyAnswered: boolean;
  /** R7（决策 179）：这一对是否真的入账；一屏 5 对由前端求和 → 飘 +5，不另造 total */
  creditGained?: number;
  /** 没入账的原因（发版⑤）：dup_today / daily_cap */
  creditReason?: CreditReason;
  workId?: number | null;
  workTitle?: string | null;
}

export interface MatchSubmitResponse {
  results: MatchPairResult[];
  /** 本局累计（服务端算，前端不自己加） */
  totalAnswered: number;
  totalCorrect: number;
  /** 15 对是否已答满 */
  finished: boolean;
}


export const REPORT_STATUSES = ['pending', 'fixed', 'not_bug'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export const isReportStatus = (v: string): v is ReportStatus =>
  (REPORT_STATUSES as readonly string[]).includes(v);
export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  pending: '待处理',
  fixed: '已修复',
  not_bug: '不是 bug',
};

export const QUICK_QUESTION_COUNTS = [5, 10, 20, 50] as const;

export const WRONG_QUESTION_SOURCES = ['normal', 'import'] as const;
export type WrongQuestionSource = (typeof WRONG_QUESTION_SOURCES)[number];
export const isWrongQuestionSource = (v: string): v is WrongQuestionSource =>
  (WRONG_QUESTION_SOURCES as readonly string[]).includes(v);
export const WRONG_QUESTION_SOURCE_LABELS: Record<WrongQuestionSource, string> = {
  normal: '正常答题',
  import: '桌面版导入',
};

export interface WordGroupDef {
  groupNo: number;
  name: string;
  wordRange: string;
  words: string[];
}

/** 六个固定分组及 120 个实词（题目按 groupNo / word 关联） */
export const WORD_GROUPS: WordGroupDef[] = [
  {
    groupNo: 1,
    name: '第1组',
    wordRange: '爱~得',
    words: ['爱','安','被','倍','本','鄙','兵','病','察','朝','曾','乘','诚','除','辞','从','殆','当','道','得'],
  },
  {
    groupNo: 2,
    name: '第2组',
    wordRange: '度~间',
    words: ['度','非','复','负','盖','故','顾','归','国','何','恨','胡','患','或','疾','及','即','既','假','间'],
  },
  {
    groupNo: 3,
    name: '第3组',
    wordRange: '见~劝',
    words: ['见','解','就','举','绝','堪','克','类','怜','弥','莫','乃','内','期','奇','迁','请','穷','去','劝'],
  },
  {
    groupNo: 4,
    name: '第4组',
    wordRange: '却~汤',
    words: ['却','如','若','善','少','涉','胜','识','使','是','适','书','孰','属','数','率','说','私','素','汤'],
  },
  {
    groupNo: 5,
    name: '第5组',
    wordRange: '涕~遗',
    words: ['涕','徒','亡','望','恶','微','悉','相','谢','信','兴','行','幸','修','徐','许','阳','要','宜','遗'],
  },
  {
    groupNo: 6,
    name: '第6组',
    wordRange: '贻~黜',
    words: ['贻','易','阴','右','再','造','贼','知','致','质','治','诸','逐','族','卒','走','左','坐','陟','黜'],
  },
];

/** 六组题量口径：补题/删题必须同步这里、data 种子与 init.sql */
export const EXPECTED_GROUP_COUNTS = [112, 105, 95, 84, 94, 84] as const;

export interface EnterClassRequest {
  classCode: string;
  nickname: string;
}

export interface EnterClassResponse {
  studentId: string;
  nickname: string;
  classId: string;
  className: string;
  classCode: string;
  firstSeenAt: string;
  lastActiveAt: string;
}

export interface GroupSummary {
  groupNo: number;
  name: string;
  wordRange: string;
  title: string;
  words: string[];
  questionCount: number;
}

export interface QuestionFull {
  id: number;
  word: string;
  groupNo: number;
  stem: string;
  options: string[];
  optionCount: number;
  answer: string;
  explain: string;
  type: string;
  patched: boolean;
}

/**
 * 一次答题为什么没拿到学分（R7 发版⑤）：
 * - `ok`：真入账
 * - `dup_today`：这题今天已经给过（跨局重复也算）
 * - `daily_cap`：今日 200 已满
 */
export type CreditReason = 'ok' | 'dup_today' | 'daily_cap';

export interface PracticeQuestion {  id: number;
  word: string;
  groupNo: number;
  stem: string;
  options: string[];
  optionCount: number;
  type: string;
  /** R7-B：该题绑定的篇目（11 道无篇目题为 null），前端据此决定给不给「看原文」 */
  workId?: number | null;
  workTitle?: string | null;
}

export interface DictionaryWordSummary {
  word: string;
  groupNo: number;
  groupName: string;
  wordRange: string;
  senseCount: number;
  questionCount: number;
}

export interface DictionaryWordGroup {
  groupNo: number;
  name: string;
  wordRange: string;
  words: DictionaryWordSummary[];
  wordCount: number;
  questionCount: number;
}

export interface DictionaryWordListResponse {
  groups: DictionaryWordGroup[];
  totalWords: number;
  totalQuestions: number;
}

export interface DictionarySense {
  answer: string;
  examCount: number;
  questions: QuestionFull[];
}

export interface DictionaryWordDetail {
  word: string;
  groupNo: number;
  groupName: string;
  wordRange: string;
  senseCount: number;
  questionCount: number;
  senses: DictionarySense[];
}

/** 义项级掌握度：同一个 (实词, 义项) 答对/答错次数 */
export interface SenseMasteryItem {
  word: string;
  groupNo: number;
  answer: string;
  wrongTimes: number;
  correctTimes: number;
  /** 该义项下答错过的题目 id（去重），错题重做按义项时用来算可用题量 */
  wrongQuestionIds: number[];
}

export interface SenseMasteryResponse {
  items: SenseMasteryItem[];
  totalWrongTimes: number;
}

/**
 * 掌握地图（R5-4）：只读投影，不加表。
 * "掌握" = 该义项至少答对 1 次（决策见方案 2.4）。
 */
export interface MasteryWordNode {
  word: string;
  /** 该字的义项总数（= 同 word 下 answer 去重数） */
  senseTotal: number;
  /** 已掌握的义项数 */
  senseMastered: number;
  /** 该字累计答错次数 */
  wrongTimes: number;
}

export interface MasteryGroupNode {
  groupNo: number;
  name: string;
  wordRange: string;
  words: MasteryWordNode[];
  wordCount: number;
  /** 整字全部义项都已掌握的词数 */
  masteredWordCount: number;
  /** 已有任意作答记录的词数（0 表示"未开始"） */
  startedWordCount: number;
  senseTotal: number;
  senseMastered: number;
  wrongTimes: number;
}

export interface MasteryMapResponse {
  groups: MasteryGroupNode[];
  totalWords: number;
  masteredWordCount: number;
  senseTotal: number;
  senseMastered: number;
  wrongTimes: number;
}

/** 管理端数据健康自检：一条指标 = 一个可判定的口径 */
export interface AdminHealthMetric {
  key: string;
  label: string;
  value: string;
  /** 期望值/口径说明，例如 "112·105·95·84·94·84" */
  expected: string;
  status: 'ok' | 'warn' | 'error';
  hint: string;
}

export interface AdminHealthResponse {
  generatedAt: string;
  metrics: AdminHealthMetric[];
  /** 需要处理的问题摘要，空数组表示全部正常 */
  issues: string[];
}

export interface StartPracticeRequest {
  /** 老四种练习 + 游戏模式（游戏走独立校验，不进 PRACTICE_MODES） */
  mode: SessionMode;
  /** 分组练习必填；错题重做可选，不传表示全部错题；限时冲刺可选，不传表示全部实词 */
  groupNo?: number;
  word?: string;
  /** 错题重做·按义项：与 word 搭配，限定只抽这些义项（义项文本即题目标准答案） */
  senses?: string[];
  /** 本次题量；错题重做必填，超过可用题量时按实际数量开始。限时冲刺与连击闯关忽略此字段 */
  count?: number;
  /** 限时冲刺专用：基础时长 60 / 120 秒；服务端写进 scope_text，finish 再解析回来 */
  durationSec?: number;
  /** R8-19 篇目练习（mode='work'）必填：work.id（被合并的 id 也认，会解析到主名）；work 不读 count */
  workId?: number;
}

export interface StartPracticeResponse {
  sessionId: string;
  mode: SessionMode;
  scopeText: string;
  plannedCount: number;
  startTime: string;
  questions: PracticeQuestion[];
}

export interface SubmitAnswerRequest {
  questionId: number;
  selectedOption: string;
}

export interface SubmitAnswerResponse {
  isCorrect: boolean;
  correctAnswer: string;
  explain: string;
  wrongCount: number;
  alreadyAnswered: boolean;
  /** R7（决策 179）：这一次调用是否真的入账；0 时答题页不许飘「+1 学分」 */
  creditGained?: number;
  /** 没入账的原因（发版⑤）：dup_today = 这题今天已给过，daily_cap = 今日 200 已满 */
  creditReason?: CreditReason;
  /** R7-B：题目绑定的篇目，供答题页「看原文」用 */
  workId?: number | null;
  workTitle?: string | null;
}

export interface ReportQuestionRequest {
  note?: string;
}

export interface ReportQuestionResponse {
  reported: boolean;
  note: string;
  status: ReportStatus;
  reportedAt: string;
}

export interface PracticeSessionSummary {
  id: string;
  /** 含 timed：练习记录里要能认出限时局（D8），用 getSessionModeLabel 取中文 */
  mode: SessionMode;
  scopeText: string;
  plannedCount: number;
  correctCount: number;
  totalAnswered: number;
  accuracy: number;
  startTime: string;
  endTime: string | null;
  durationSeconds: number | null;
  /** R7（决策 179）：本局实际入账学分数（无学分字段的老接口可缺省） */
  creditGained?: number;
}

export interface AnswerRecordItem {
  questionId: number;
  word: string;
  groupNo: number;
  stem: string;
  options: string[];
  selectedOption: string;
  correctAnswer: string;
  explain: string;
  isCorrect: boolean;
  answeredAt: string;
}

export interface PracticeSessionDetail extends PracticeSessionSummary {
  answers: AnswerRecordItem[];
}

export interface PracticeSessionListItem extends PracticeSessionSummary {}

export interface UnfinishedAnsweredQuestion extends PracticeQuestion {
  selectedOption: string;
  isCorrect: boolean;
  correctAnswer: string;
  explain: string;
  answeredAt: string;
  wrongCount: number;
  reported: boolean;
  reportNote: string;
}

export interface UnfinishedPracticeResponse {
  sessionId: string;
  /**
   * 真实会话模式（决策 123）：原来是 `PracticeMode`，非练习模式一律折成 `group`，
   * 结果连击局续做回来是一个"模式叫 group、scopeText 却写着连击闯关"的假练习局。
   */
  mode: SessionMode;
  scopeText: string;
  plannedCount: number;
  startTime: string;
  answered: UnfinishedAnsweredQuestion[];
  remainingQuestions: PracticeQuestion[];
}

export interface StudentOverview {
  studentId: string;
  nickname: string;
  className: string;
  classCode: string;
  totalAnswered: number;
  correctCount: number;
  accuracy: number;
  wrongQuestionCount: number;
}

export interface StudentWordMistakeStat {
  word: string;
  groupNo: number;
  groupName: string;
  wrongCount: number;
  questionCount: number;
}

export interface StudentStatsResponse {
  totalAnswered: number;
  accuracy: number;
  wrongQuestionCount: number;
  topWrongWords: StudentWordMistakeStat[];
  recentSessions: PracticeSessionListItem[];
}

export interface WrongQuestionItem {
  questionId: number;
  word: string;
  groupNo: number;
  stem: string;
  options: string[];
  answer: string;
  explain: string;
  wrongCount: number;
  correctCount: number;
  lastWrongAt: string | null;
  source: WrongQuestionSource;
  /** R5-2：这题分别在哪些模式下错过；历史导入题没有来源，给空数组 */
  sources: WrongSourceItem[];
}

/** 一条"在某模式下错过"的来源记录（来自 wrong_source 表） */
export interface WrongSourceItem {
  /** 原始 mode 值；可能是老数据里已不在白名单的取值 */
  mode: string;
  /** 服务端已翻好的中文，前端直接显示，不再自己查表 */
  modeLabel: string;
  wrongCount: number;
  lastWrongAt: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  studentId: string;
  nickname: string;
  totalAnswered: number;
  correctCount: number;
  accuracy: number;
}

/** 限时冲刺榜的一行；单场最佳与累计共用同一个形状 */
export interface TimedBoardEntry {
  rank: number;
  studentId: string;
  nickname: string;
  /** 最佳单场的答对数 */
  bestCorrect: number;
  /** 最佳单场的答错数（该场 answer_detail 里 is_correct=false 的行数） */
  bestWrong: number;
  /** 最佳单场的用时；老数据缺失时为 null */
  bestDurationSeconds: number | null;
  /** 累计答对 */
  totalCorrect: number;
  /** 累计答错 */
  totalWrong: number;
  /** 跑过几局（已结束且至少答过一题的才算） */
  sessionCount: number;
}

/**
 * 排行榜一次返回全部榜（切 tab 不再发请求，避免每次切都闪骨架）。
 * 排序口径：默认榜两榜沿用原规则（只认白名单模式）；
 * 限时榜 单场 = 答对数 desc → 错误数 asc → 用时 desc，
 * 累计 = 累计答对 desc → 累计答错 asc → 场次 desc。
 */
export interface LeaderboardResponse {
  boards: {
    default: {
      volume: LeaderboardEntry[];
      accuracy: LeaderboardEntry[];
    };
    timed: {
      best: TimedBoardEntry[];
      total: TimedBoardEntry[];
    };
  };
  mine: {
    studentId: string;
    default: {
      totalAnswered: number;
      correctCount: number;
      accuracy: number;
      /** 未进前 50 或未上榜时为 null */
      volumeRank: number | null;
      accuracyRank: number | null;
    };
    timed: {
      bestCorrect: number;
      bestWrong: number;
      bestDurationSeconds: number | null;
      totalCorrect: number;
      totalWrong: number;
      sessionCount: number;
      bestRank: number | null;
      totalRank: number | null;
    };
  };
  /** 上次赛季重置时间；null 表示从未重置 */
  resetAt: string | null;
}

export interface ClassWrongQuestion {
  questionId: number;
  word: string;
  groupNo: number;
  stem: string;
  options: string[];
  answer: string;
  explain: string;
  wrongPeople: number;
  wrongTimes: number;
}

export interface AdminLoginResponse {
  className: string;
  classCode: string;
  studentCount: number;
  questionCount: number;
}

export interface AdminOverviewResponse {
  classId: string;
  className: string;
  classCode: string;
  studentCount: number;
  questionCount: number;
  sessionCount: number;
  answerCount: number;
  wrongQuestionCount: number;
  reportCount: number;
  accuracy: number;
}

export interface AdminLeaderboardResetStatus {
  currentResetAt: string | null;
  canUndo: boolean;
  resetCount: number;
}

export interface AdminResetLeaderboardRequest {
  note?: string;
}

export interface AdminUserItem {
  id: string;
  nickname: string;
  firstSeenAt: string;
  lastActiveAt: string;
  totalAnswered: number;
  correctCount: number;
  accuracy: number;
}

export interface AdminSessionItem extends PracticeSessionSummary {
  studentId: string;
  nickname: string;
}

export const QUESTION_CHANGE_TYPES = ['update', 'create'] as const;
export type QuestionChangeType = (typeof QUESTION_CHANGE_TYPES)[number];
export const isQuestionChangeType = (v: string): v is QuestionChangeType =>
  (QUESTION_CHANGE_TYPES as readonly string[]).includes(v);
export const QUESTION_CHANGE_TYPE_LABELS: Record<QuestionChangeType, string> = {
  update: '修改',
  create: '新增',
};

export const QUESTION_CHANGE_FIELDS = [
  'stem',
  'options',
  'answer',
  'explain',
  'new',
] as const;
export type QuestionChangeField = (typeof QUESTION_CHANGE_FIELDS)[number];
export const isQuestionChangeField = (v: string): v is QuestionChangeField =>
  (QUESTION_CHANGE_FIELDS as readonly string[]).includes(v);
export const QUESTION_CHANGE_FIELD_LABELS: Record<QuestionChangeField, string> = {
  stem: '题干',
  options: '选项',
  answer: '答案',
  explain: '解析',
  new: '新增',
};

export interface AdminQuestionChangeLogItem {
  id: string;
  questionId: number;
  questionNo: number;
  groupNo: number;
  word: string;
  changeType: QuestionChangeType;
  beforeStem: string | null;
  beforeOptions: string[] | null;
  beforeAnswer: string | null;
  beforeExplain: string | null;
  afterStem: string;
  afterOptions: string[];
  afterAnswer: string;
  afterExplain: string;
  changedFields: QuestionChangeField[];
  reason: string;
  operatorName: string;
  createdAt: string;
}

export interface AdminQuestionItem extends QuestionFull {
  changeLogCount: number;
}

export interface AdminQuestionStat {
  questionId: number;
  word: string;
  groupNo: number;
  stem: string;
  options: string[];
  answer: string;
  explain: string;
  wrongPeople: number;
  wrongTimes: number;
  /** D6 来源构成：本班这道题被哪些模式错出来的；空数组 = 老错题没有来源记录 */
  sources: WrongSourceItem[];
}

export interface QuestionReportEntry {
  id: string;
  studentId: string;
  nickname: string;
  note: string;
  status: ReportStatus;
  reportedAt: string;
}

export interface AdminQuestionReportItem {
  questionId: number;
  word: string;
  groupNo: number;
  stem: string;
  options: string[];
  answer: string;
  explain: string;
  reportPeople: number;
  pendingCount: number;
  fixedCount: number;
  notBugCount: number;
  lastReportedAt: string;
  reports: QuestionReportEntry[];
}

export interface AdminUpdateReportStatusRequest {
  status: ReportStatus;
}

export interface AdminUpdateReportStatusResponse {
  id: string;
  status: ReportStatus;
}

export const ADMIN_EXPORT_TYPES = [
  'all',
  'users',
  'sessions',
  'answers',
  'wrong_questions',
  'question_reports',
  'questions',
  'question_change_logs',
  'class_wrong',
] as const;
export type AdminExportType = (typeof ADMIN_EXPORT_TYPES)[number];
export const isAdminExportType = (v: string): v is AdminExportType =>
  (ADMIN_EXPORT_TYPES as readonly string[]).includes(v);
export const ADMIN_EXPORT_LABELS: Record<AdminExportType, string> = {
  all: '全部数据（清空前必导）',
  users: '用户列表',
  sessions: '练习记录',
  answers: '作答明细',
  wrong_questions: '个人错题本',
  question_reports: '题目有错标记',
  questions: '题库',
  question_change_logs: '题库变更日志',
  class_wrong: '班级错题统计',
};

export interface AdminExportRequest {
  type: AdminExportType;
}

export interface AdminExportResponse {
  exportId: string | null;
  filename: string;
  rowCount: number;
  csv: string;
}

export interface AdminClearRequest {
  exportId: string;
}

export interface AdminClearResponse {
  deletedSessions: number;
  deletedAnswers: number;
  deletedWrongQuestions: number;
  deletedReports: number;
}

export interface AdminQuestionListResponse {
  items: AdminQuestionItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminUpdateQuestionRequest {
  stem?: string;
  options?: string[];
  answer?: string;
  explain?: string;
  reason: string;
}

export interface AdminUpdateQuestionResponse {
  id: number;
  changed: boolean;
  changedFields: QuestionChangeField[];
  message: string;
  question: QuestionFull;
}

export interface AdminUpdateClassRequest {
  classCode?: string;
  adminPassword?: string;
}

/* ===================== R7：宠物养成（A 部分，口径见方案 1.1 / 1.2） ===================== */

/** 答对一题给多少学分（决策 149） */
export const CREDIT_PER_CORRECT = 1;
/** 每人每日学分上限，含所有模式（决策 149） */
export const CREDIT_DAILY_CAP = 200;
/** 喂养一次消耗的学分 */
export const FEED_COST = 20;
/** 喂养一次涨的成长值（1 学分 = 1 成长值，决策 148 甲） */
export const FEED_GROWTH = 20;
/** 每人每日喂养次数上限 */
export const FEED_DAILY_CAP = 5;
/** 满级（决策 161） */
export const PET_MAX_LEVEL = 60;
/** 升级阈值 expNeed(L) = EXP_BASE + EXP_STEP × (L − 1)，实测后可只调这两个数（决策 162） */
export const EXP_BASE = 60;
export const EXP_STEP = 4;
export const expNeed = (level: number): number => EXP_BASE + EXP_STEP * (level - 1);

/** 五档形态（蛋 / 幼体 / 少年 / 成熟 / 完全体），区间与素材文件名同序 */
export const PET_FORMS = [
  { index: 0, name: '蛋', fromLevel: 1, toLevel: 1 },
  { index: 1, name: '幼体', fromLevel: 2, toLevel: 10 },
  { index: 2, name: '少年', fromLevel: 11, toLevel: 25 },
  { index: 3, name: '成熟', fromLevel: 26, toLevel: 40 },
  { index: 4, name: '完全体', fromLevel: 41, toLevel: PET_MAX_LEVEL },
] as const;

export type PetFormIndex = 0 | 1 | 2 | 3 | 4;

export function petFormOf(level: number): PetFormIndex {
  const lv = Math.max(1, Math.min(PET_MAX_LEVEL, Math.floor(level || 1)));
  for (const form of PET_FORMS) {
    if (lv >= form.fromLevel && lv <= form.toLevel) return form.index as PetFormIndex;
  }
  return 4;
}

export interface PetSnapshot {
  /** 未建档时服务端自动建一只 Lv1 */
  level: number;
  /** 当前等级已积累成长值 */
  exp: number;
  /** 升到下一级还需要的成长值（满级为 0） */
  expNeed: number;
  /** 学分余额 */
  credits: number;
  /** 五档形态下标，前端据此选素材 */
  formIndex: PetFormIndex;
  formName: string;
  maxLevel: boolean;
  /** 今日已喂养次数 / 上限 */
  fedToday: number;
  feedCap: number;
  feedCost: number;
  /** 今日还能拿多少学分（200 − 已入账），前端只做展示，判定一律服务端算 */
  creditRemainingToday: number;
  /* ---- R8（决策 190）：面板 ③ 今日 / ⑤ 档案与主菜单签到条共用，GET /pet 一次返回 ---- */
  /** 今日是否已签到 */
  checkedInToday: boolean;
  /** 当前连签天数（今天未签时按截至昨天计） */
  checkinStreak: number;
  /** 每次签到固定奖励（= CHECKIN_REWARD = 10） */
  checkinReward: number;
  /** 建档至今（含今天，≥1） */
  companionDays: number;
  /** 累计答对得学分（reason='answer' 的 delta 和） */
  totalCreditEarned: number;
  /** 累计喂养次数（reason='feed' 行数） */
  totalFeedCount: number;
  /** 累计签到天数（reason='checkin' 行数） */
  totalCheckinCount: number;
}

/** R8-06 签到奖励：固定 10 学分/天，不做阶梯，不占 200 日上限（决策 191） */
export const CHECKIN_REWARD = 10;

export interface PetFeedResponse extends PetSnapshot {
  /** 这一次喂养实际涨了多少成长值 */
  gainedExp: number;
  /** 这一次是否升级 */
  leveledUp: boolean;
  /** 宠物自己说的一句（满级 / 学分不足以外的正常路径） */
  line: string;
}

/**
 * R8-06 `POST /api/pet/checkin`：全量快照 + 本次是否真的入了 10 分（重复签到 gained=0）+ 一句台词。
 * 决策 226：同一笔签到 800ms 内的网关重复投递回放首次成功语义（gained=10 + 成功台词），库里仍只入账一次。
 */
export interface PetCheckinResponse extends PetSnapshot {
  gained: 0 | 10;
  line: string;
}

/* ===================== R7-B：按篇目（B 部分） ===================== */

export interface WorkListItem {
  /** 入口 id（合并后取主名那一条的 work.id） */
  id: number;
  /** 展示名：书名条目带「（选段）」，合并项在主名后带「（含 X）」 */
  displayTitle: string;
  author: string | null;
  dynasty: string | null;
  genre: string | null;
  charCount: number;
  questionCount: number;
  isExcerpt: boolean;
  /** 被并入的篇目名（只有「（含 X）」那一项有值） */
  mergedInto: string | null;
}

export interface WorkListResponse {
  items: WorkListItem[];
  total: number;
  /** 合并前的原始篇目数（用于自检：111） */
  rawTotal: number;
}

export interface WorkDetail {
  id: number;
  displayTitle: string;
  author: string | null;
  dynasty: string | null;
  genre: string | null;
  /** 段落以 \n 连接，前端按 \n 切段渲染，段落不截断 */
  fullText: string;
  translation: string;
  paragraphCount: number;
  charCount: number;
  isExcerpt: boolean;
  notes: string | null;
  /** 合并后的全部题号（升序） */
  questionIds: number[];
  mergedInto: string | null;
}

export interface WorkAnchorMatch {
  start: number;
  end: number;
}

export interface WorkAnchorResponse {
  questionId: number;
  /** 该题引文；为空表示这题没有可定位引文（题 73）→ 页头不给定位条 */
  quote: string | null;
  /** 1–5；5 表示未能定位，此时 matches 必为空数组、total 为 0 */
  level: 1 | 2 | 3 | 4 | 5;
  total: number;
  matches: WorkAnchorMatch[];
}

/* ===================== R8：公告栏 / 篇目高亮块（决策 195–222） ===================== */

/** 一条公告（学生端只读；`publishedAt` 为 ISO 字符串） */
export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  publishedAt: string;
}

/** `GET /api/announcements`：items 为前 limit 条，total 为本班总数（供「查看全部 N 条」） */
export interface AnnouncementListResponse {
  items: AnnouncementItem[];
  total: number;
}

/** 后台发布 / 编辑公告的入参（PATCH 两项都可省） */
export interface AdminAnnouncementRequest {
  title?: string;
  body?: string;
}

/** 后台发布公告的返回：`POST /api/admin/announcements` / `PATCH …/:id` 都回 `{ item }` */
export interface AdminAnnouncementResponse {
  item: AnnouncementItem;
}

/** 后台删除公告的返回 */
export interface AdminAnnouncementDeleteResponse {
  deleted: boolean;
}

/** R8-11 全篇高亮块：blocks 区间两两不重叠、按 start 升序（运行时算，不落库） */
export interface WorkQuestionBlock {
  start: number;
  end: number;
  questionIds: number[];
}

/** 高亮块里引用的题（只含被 blocks 引用的题，按 id 升序） */
export interface WorkBlockQuestion {
  id: number;
  word: string;
  stem: string;
  options: string[];
  answer: string;
  explain: string;
}

export interface WorkQuestionAnchorsResponse {
  workId: number;
  blocks: WorkQuestionBlock[];
  questions: WorkBlockQuestion[];
}
