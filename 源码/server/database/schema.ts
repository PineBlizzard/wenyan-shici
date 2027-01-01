/* eslint-disable */
/** auto generated, do not edit */
import { sql } from 'drizzle-orm';
import { boolean, date, index, integer, jsonb, pgTable, text, uniqueIndex, uuid, varchar, customType } from "drizzle-orm/pg-core"

export const customTimestamptz = customType<{
  data: Date;
  driverData: string;
  config: { precision?: number };
}>({
  dataType(config) {
    const precision = typeof config?.precision !== 'undefined'
      ? ` (${config.precision})`
      : '';
    return `timestamptz${precision}`;
  },
  toDriver(value: Date | string | number) {
    if (value == null) return value as any;
    if (typeof value === 'number') return new Date(value).toISOString();
    if (typeof value === 'string') return value;
    if (value instanceof Date) return value.toISOString();
    throw new Error('Invalid timestamp value');
  },
  fromDriver(value: string | Date): Date {
    if (value instanceof Date) return value;
    return new Date(value);
  },
});

export const userProfile = customType<{
  data: string;
  driverData: string;
}>({
  dataType() {
    return 'user_profile';
  },
  toDriver(value: string) {
    return sql`ROW(${value})::user_profile`;
  },
  fromDriver(value: string) {
    const [userId] = value.slice(1, -1).split(',');
    return userId.trim();
  },
});

export type FileAttachment = {
  bucket_id: string;
  file_path: string;
};

export const fileAttachment = customType<{
  data: FileAttachment;
  driverData: string;
}>({
  dataType() {
    return 'file_attachment';
  },
  toDriver(value: FileAttachment) {
    return sql`ROW(${value.bucket_id},${value.file_path})::file_attachment`;
  },
  fromDriver(value: string): FileAttachment {
    const [bucketId, filePath] = value.slice(1, -1).split(',');
    return { bucket_id: bucketId.trim(), file_path: filePath.trim() };
  },
});

export function escapeLiteral(str: string): string {
  return "'" + str.replace(/'/g, "''") + "'";
}

export const userProfileArray = customType<{
  data: string[];
  driverData: string;
}>({
  dataType() {
    return 'user_profile[]';
  },
  toDriver(value: string[]) {
    if (!value || value.length === 0) {
      return sql`'{}'::user_profile[]`;
    }
    const elements = value.map(id => `ROW(${escapeLiteral(id)})::user_profile`).join(',');
    return sql.raw(`ARRAY[${elements}]::user_profile[]`);
  },
  fromDriver(value: string): string[] {
    if (!value || value === '{}') return [];
    const inner = value.slice(1, -1);
    const matches = inner.match(/\([^)]*\)/g) || [];
    return matches.map(m => m.slice(1, -1).split(',')[0].trim());
  },
});

export const fileAttachmentArray = customType<{
  data: FileAttachment[];
  driverData: string;
}>({
  dataType() {
    return 'file_attachment[]';
  },
  toDriver(value: FileAttachment[]) {
    if (!value || value.length === 0) {
      return sql`'{}'::file_attachment[]`;
    }
    const elements = value.map(f =>
      `ROW(${escapeLiteral(f.bucket_id)},${escapeLiteral(f.file_path)})::file_attachment`
    ).join(',');
    return sql.raw(`ARRAY[${elements}]::file_attachment[]`);
  },
  fromDriver(value: string): FileAttachment[] {
    if (!value || value === '{}') return [];
    const inner = value.slice(1, -1);
    const matches = inner.match(/\([^)]*\)/g) || [];
    return matches.map(m => {
      const [bucketId, filePath] = m.slice(1, -1).split(',');
      return { bucket_id: bucketId.trim(), file_path: filePath.trim() };
    });
  },
});

export const questionChangeLog = pgTable("question_change_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  classId: uuid("class_id").notNull(),
  questionId: integer("question_id").notNull(),
  questionNo: integer("question_no").notNull(),
  groupNo: integer("group_no").notNull(),
  word: varchar("word", { length: 16 }).notNull().default(''),
  changeType: varchar("change_type", { length: 16 }).notNull().default('update'),
  beforeStem: text("before_stem"),
  /**
   * @type string[]
   */
  beforeOptions: jsonb("before_options"),
  beforeAnswer: text("before_answer"),
  beforeExplain: text("before_explain"),
  afterStem: text("after_stem").notNull(),
  /**
   * @type string[]
   */
  afterOptions: jsonb("after_options").notNull(),
  afterAnswer: text("after_answer").notNull(),
  afterExplain: text("after_explain").notNull(),
  changedFields: text("changed_fields").array().notNull().default([]),
  reason: varchar("reason", { length: 500 }).notNull(),
  operatorName: varchar("operator_name", { length: 64 }).notNull().default('管理端'),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("idx_question_change_log_class_question").on(table.classId, table.questionId, table.createdAt),
  index("idx_question_change_log_class_time").on(table.classId, table.createdAt),
]);

export const leaderboardReset = pgTable("leaderboard_reset", {
  id: uuid("id").primaryKey().defaultRandom(),
  classId: uuid("class_id").notNull(),
  resetAt: customTimestamptz("reset_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  note: varchar("note", { length: 255 }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("idx_leaderboard_reset_class_time").on(table.classId, table.resetAt),
]);

export const adminExportLog = pgTable("admin_export_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  classId: uuid("class_id").notNull(),
  kind: varchar("kind", { length: 32 }).notNull(),
  rowCount: integer("row_count").notNull().default(0),
  usedAt: customTimestamptz("used_at", { precision: 3 }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("idx_export_log_class_kind").on(table.classId, table.kind, table.createdAt),
]);

export const questionReport = pgTable("question_report", {
  id: uuid("id").primaryKey().defaultRandom(),
  classId: uuid("class_id").notNull(),
  studentId: uuid("student_id").notNull(),
  questionId: integer("question_id").notNull(),
  note: varchar("note", { length: 200 }).notNull().default(''),
  status: varchar("status", { length: 16 }).notNull().default('pending'),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("uq_report_student_question").on(table.studentId, table.questionId),
  index("idx_report_class").on(table.classId, table.questionId),
]);

export const wrongQuestion = pgTable("wrong_question", {
  id: uuid("id").primaryKey().defaultRandom(),
  classId: uuid("class_id").notNull(),
  studentId: uuid("student_id").notNull(),
  questionId: integer("question_id").notNull(),
  wrongCount: integer("wrong_count").notNull().default(0),
  correctCount: integer("correct_count").notNull().default(0),
  lastWrongAt: customTimestamptz("last_wrong_at", { precision: 3 }),
  source: varchar("source", { length: 16 }).notNull().default('normal'),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("uq_wrong_student_question").on(table.studentId, table.questionId),
  index("idx_wrong_student_sort").on(table.studentId, table.wrongCount, table.lastWrongAt),
]);

/**
 * 错题来源（R5-2）：每人 × 每题 × 每模式 一行。
 *
 * 与 wrong_question 的分工：wrong_question 仍是错题本主表，一人一题只有一行，
 * 负责终身错次与排序；本表只回答"这题是在哪种模式下错的"，用于错题卡片那行来源小字，
 * 不参与排序、不参与正确率。
 *
 * 唯一索引刻意不含 class_id：student_id 本身已唯一确定班级，class_id 只是冗余列。
 * 把它放进唯一索引，写入路径一旦漏传或转班后不一致，同一道错题就能插成两行，
 * 错题计数裂成两份——直接突破"错题只有一本"的红线（决策 81）。
 *
 * `mode` 是裸 varchar，没有 CHECK：存的是 `SessionMode` 全集
 * （group/word/all/wrong_review/timed/combo/match）。新增模式（第六轮的
 * combo/match）不改列，`getSessionModeLabel` 认不出时原样回显，不会写失败。
 */
export const wrongSource = pgTable("wrong_source", {
  id: uuid("id").primaryKey().defaultRandom(),
  classId: uuid("class_id").notNull(),
  studentId: uuid("student_id").notNull(),
  questionId: integer("question_id").notNull(),
  mode: varchar("mode", { length: 24 }).notNull(),
  wrongCount: integer("wrong_count").notNull().default(0),
  lastWrongAt: customTimestamptz("last_wrong_at", { precision: 3 }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("uq_wrong_source_student_question_mode").on(
    table.studentId,
    table.questionId,
    table.mode,
  ),
  index("idx_wrong_source_class_question").on(table.classId, table.questionId),
]);

export const answerDetail = pgTable("answer_detail", {
  id: uuid("id").primaryKey().defaultRandom(),
  classId: uuid("class_id").notNull(),
  studentId: uuid("student_id").notNull(),
  sessionId: uuid("session_id").notNull(),
  questionId: integer("question_id").notNull(),
  selectedOption: text("selected_option").notNull(),
  isCorrect: boolean("is_correct").notNull(),
  answeredAt: customTimestamptz("answered_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("uq_answer_session_question").on(table.sessionId, table.questionId),
  index("idx_answer_student_question").on(table.studentId, table.questionId),
  index("idx_answer_class_question").on(table.classId, table.questionId),
  index("idx_answer_student").on(table.studentId),
  index("idx_answer_session").on(table.sessionId),
]);

export const practiceSession = pgTable("practice_session", {
  id: uuid("id").primaryKey().defaultRandom(),
  classId: uuid("class_id").notNull(),
  studentId: uuid("student_id").notNull(),
  mode: varchar("mode", { length: 24 }).notNull(),
  scopeText: varchar("scope_text", { length: 255 }).notNull(),
  plannedCount: integer("planned_count").notNull(),
  correctCount: integer("correct_count").notNull().default(0),
  startTime: customTimestamptz("start_time", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  endTime: customTimestamptz("end_time", { precision: 3 }),
  durationSeconds: integer("duration_seconds"),
  /**
   * R8 决策 225（幽灵作答修复）：开局时固定的题面快照。
   *   startPractice 写 { questionIds: number[] }；startMatch 写 { screens: MatchScreen[] }。
   * 网关双发时第二次投递命中 224 的复用分支，返回这份快照而不是重新随机 ——
   * 两条投递题面相同，影子流提交同一题同一义项会撞 (session_id, question_id) 唯一索引走
   * alreadyAnswered，不再多出「幽灵行」。历史局为 NULL，按旧逻辑（用本次现算的题）回退。
   * @type { object | null }
   */
  startPayload: jsonb("start_payload"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("idx_session_class_student").on(table.classId, table.studentId),
  index("idx_session_student_start").on(table.studentId, table.startTime),
  index("idx_session_class_start").on(table.classId, table.startTime),
  // R5-2：分模式榜单按"班级 + 模式"聚合，避免全表扫 practice_session
  index("idx_session_class_mode").on(table.classId, table.mode),
]);

export const student = pgTable("student", {
  id: uuid("id").primaryKey().defaultRandom(),
  classId: uuid("class_id").notNull(),
  nickname: varchar("nickname", { length: 64 }).notNull(),
  firstSeenAt: customTimestamptz("first_seen_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  lastActiveAt: customTimestamptz("last_active_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("uq_student_class_nickname").on(table.classId, table.nickname),
  index("idx_student_class").on(table.classId),
]);

export const question = pgTable("question", {
  id: integer("id").primaryKey(),
  classId: uuid("class_id").notNull(),
  word: varchar("word", { length: 16 }).notNull(),
  groupNo: integer("group_no").notNull(),
  stem: text("stem").notNull(),
  /**
   * @type string[]
   */
  options: jsonb("options").notNull(),
  optionCount: integer("option_count").notNull(),
  answer: text("answer").notNull(),
  explain: text("explain").notNull(),
  type: varchar("type", { length: 16 }).notNull().default('choice'),
  patched: boolean("patched").notNull().default(false),
  workId: integer("work_id"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("idx_question_class_group").on(table.classId, table.groupNo),
  index("idx_question_word").on(table.classId, table.word),
  index("idx_question_work").on(table.workId),
]);

export const questionGroup = pgTable("question_group", {
  id: uuid("id").primaryKey().defaultRandom(),
  classId: uuid("class_id").notNull(),
  groupNo: integer("group_no").notNull(),
  name: varchar("name", { length: 64 }).notNull(),
  wordRange: varchar("word_range", { length: 64 }).notNull(),
  words: text("words").array().notNull().default([]),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("uq_question_group_class_no").on(table.classId, table.groupNo),
]);

export const studyClass = pgTable("study_class", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 100 }).notNull(),
  classCode: varchar("class_code", { length: 32 }).notNull().unique(),
  adminPassword: varchar("admin_password", { length: 100 }).notNull(),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("uq_study_class_class_code").on(table.classCode),
]);

// R7 新增：宠物（一人一只）
export const pet = pgTable("pet", {
  id: uuid("id").primaryKey().defaultRandom(),
  classId: uuid("class_id").notNull(),
  studentId: uuid("student_id").notNull(),
  level: integer("level").notNull().default(1),
  exp: integer("exp").notNull().default(0),
  credits: integer("credits").notNull().default(0),
  lastFedAt: customTimestamptz("last_fed_at", { precision: 3 }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("uq_pet_student").on(table.studentId),
  index("idx_pet_class").on(table.classId),
]);

// R7 新增：学分流水（只增不改；同一学生同一题同一天只可能一行）
export const creditLedger = pgTable("credit_ledger", {
  id: uuid("id").primaryKey().defaultRandom(),
  classId: uuid("class_id").notNull(),
  studentId: uuid("student_id").notNull(),
  delta: integer("delta").notNull(),
  reason: varchar("reason", { length: 16 }).notNull(),
  questionId: integer("question_id"),
  awardDate: date("award_date"),
  sessionId: uuid("session_id"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("uq_credit_student_question_day")
    .on(table.studentId, table.questionId, table.awardDate)
    .where(sql`question_id IS NOT NULL`),
  // R8-06：签到幂等（同人同日只一行）。部分唯一索引 —— 只约束 reason='checkin'，
  // 不动上面那条（question_id IS NOT NULL 覆盖不到签到，签到行 question_id 为 NULL）。
  uniqueIndex("uq_credit_checkin_day")
    .on(table.studentId, table.awardDate)
    .where(sql`reason = 'checkin'`),
  index("idx_credit_student_created").on(table.studentId, table.createdAt),
]);

// R7-B 新增：篇目（全站共享静态内容，无班级隔离）
export const work = pgTable("work", {
  id: integer("id").primaryKey(),
  title: text("title").notNull(),
  author: text("author"),
  dynasty: text("dynasty"),
  genre: text("genre"),
  fullText: text("full_text").notNull(),
  translation: text("translation").notNull(),
  paragraphCount: integer("paragraph_count").notNull(),
  charCount: integer("char_count").notNull(),
  isExcerpt: boolean("is_excerpt").notNull().default(false),
  notes: text("notes"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
});

// R8 新增：公告栏（第 16 张表；按班级隔离，物理 DELETE 无软删）
export const announcement = pgTable("announcement", {
  id: uuid("id").primaryKey().defaultRandom(),
  classId: uuid("class_id").notNull(),
  title: varchar("title", { length: 60 }).notNull(),
  body: text("body").notNull(),
  publishedAt: customTimestamptz("published_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("idx_announcement_class_published").on(table.classId, table.publishedAt),
]);

// table aliases
export const adminExportLogTable = adminExportLog;
export const answerDetailTable = answerDetail;
export const leaderboardResetTable = leaderboardReset;
export const practiceSessionTable = practiceSession;
export const questionTable = question;
export const questionChangeLogTable = questionChangeLog;
export const questionGroupTable = questionGroup;
export const questionReportTable = questionReport;
export const studentTable = student;
export const studyClassTable = studyClass;
export const wrongQuestionTable = wrongQuestion;
export const petTable = pet;
export const creditLedgerTable = creditLedger;
export const workTable = work;
export const announcementTable = announcement;
