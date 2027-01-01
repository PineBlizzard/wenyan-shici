import { PG_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, sql } from 'drizzle-orm';
import { CHECKIN_REWARD, CREDIT_DAILY_CAP, CREDIT_PER_CORRECT, type CreditReason } from '@shared/api.interface';
import { creditLedger, pet } from '../../database/schema';

/** drizzle 事务对象与 db 结构同形，统一用这个别名，调用处只转一次 */
export type DbLike = PostgresJsDatabase;

/**
 * 日界（口径 1.1「服务器本地日」）。
 * 平台容器时区可能是 UTC，如果直接 new Date().getDate()，北京时间 0–8 点会被算到前一天，
 * 日上限与喂养次数会提前重置。这里固定按 Asia/Shanghai 取日期，等价于「你在广州看到的今天」。
 */
export function creditDay(now: Date = new Date()): string {
  // en-CA 的短日期格式正好是 YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** 相对 now 偏移 offsetDays 个自然日的日界（Asia/Shanghai 无夏令时，按 24h 平移安全） */
export function creditDayOffset(now: Date, offsetDays: number): string {
  return creditDay(new Date(now.getTime() + offsetDays * 86_400_000));
}

/** YYYY-MM-DD 的前一天（纯日期运算，用 UTC 正午算避免任何时区/夏令时干扰） */
export function previousCreditDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) - 86_400_000).toISOString().slice(0, 10);
}

/** 两个 YYYY-MM-DD 相隔的自然日数（to − from） */
export function creditDaysBetween(fromDay: string, toDay: string): number {
  const [fy, fm, fd] = fromDay.split('-').map(Number);
  const [ty, tm, td] = toDay.split('-').map(Number);
  return Math.round(
    (Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000,
  );
}

/** 建档：一人一只。冲突即跳过，返回当前行（读路径也会调，保证老学生首次进站就有宠物） */
export async function ensurePetRow(
  db: DbLike,
  studentId: string,
  classId: string,
  now: Date = new Date(),
) {
  await db
    .insert(pet)
    .values({
      classId,
      studentId,
      level: 1,
      exp: 0,
      credits: 0,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing({ target: pet.studentId });
  const rows = await db.select().from(pet).where(eq(pet.studentId, studentId)).limit(1);
  return rows[0];
}

/** 今日已入账学分（总量，含所有模式） */
export async function creditsEarnedToday(
  db: DbLike,
  studentId: string,
  day: string,
): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${creditLedger.delta}), 0)::int` })
    .from(creditLedger)
    .where(
      and(
        eq(creditLedger.studentId, studentId),
        eq(creditLedger.reason, 'answer'),
        eq(creditLedger.awardDate, day),
      ),
    );
  return Number(row?.total ?? 0);
}

/** 今日已喂养次数 */
export async function feedsToday(db: DbLike, studentId: string, day: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(creditLedger)
    .where(
      and(
        eq(creditLedger.studentId, studentId),
        eq(creditLedger.reason, 'feed'),
        eq(creditLedger.awardDate, day),
      ),
    );
  return Number(row?.total ?? 0);
}

/** R8：该生全部签到日期（YYYY-MM-DD，倒序、最多 400 条），连签在 JS 里算（决策 190） */
export async function checkinDays(db: DbLike, studentId: string): Promise<string[]> {
  const rows = await db
    .select({ day: creditLedger.awardDate })
    .from(creditLedger)
    .where(and(eq(creditLedger.studentId, studentId), eq(creditLedger.reason, 'checkin')))
    .orderBy(desc(creditLedger.awardDate))
    .limit(400);
  return rows
    .map((row) => row.day)
    .filter((day): day is string => typeof day === 'string' && day.length > 0);
}

/** R8：档案三项累计（决策 190）——累计答对得学分 / 累计喂养次数 / 累计签到天数 */
export async function creditLedgerTotals(
  db: DbLike,
  studentId: string,
): Promise<{ totalCreditEarned: number; totalFeedCount: number; totalCheckinCount: number }> {
  const [row] = await db
    .select({
      creditEarned: sql<number>`coalesce(sum(${creditLedger.delta}) filter (where ${creditLedger.reason} = 'answer'), 0)::int`,
      feedCount: sql<number>`count(*) filter (where ${creditLedger.reason} = 'feed')::int`,
      checkinCount: sql<number>`count(*) filter (where ${creditLedger.reason} = 'checkin')::int`,
    })
    .from(creditLedger)
    .where(eq(creditLedger.studentId, studentId));
  return {
    totalCreditEarned: Number(row?.creditEarned ?? 0),
    totalFeedCount: Number(row?.feedCount ?? 0),
    totalCheckinCount: Number(row?.checkinCount ?? 0),
  };
}

/** 某一局实际入账的学分（结算页「本局获得学分」用它） */
export async function creditsEarnedInSession(
  db: DbLike,
  sessionId: string,
): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${creditLedger.delta}), 0)::int` })
    .from(creditLedger)
    .where(and(eq(creditLedger.sessionId, sessionId), eq(creditLedger.reason, 'answer')));
  return Number(row?.total ?? 0);
}

export interface AwardArgs {
  classId: string;
  studentId: string;
  questionId: number;
  sessionId: string;
  now: Date;
}

/**
 * 答对给分（决策 149）：必须跑在 submitAnswer 的同一个事务里。
 * 返回 gained=1 表示真的入账；gained=0 时 reason 说清是哪一堵墙挡下的：
 * - `dup_today`：这题今天已经给过分（跨局重复也算，不只是同局重复提交）
 * - `daily_cap`：今日总量已到 200
 * 前端据此说人话，不再一律显示「已计过」或「到上限」。
 * 唯一索引 uq_credit_student_question_day 是最后一道闸，重复提交不会二次计分。
 */
export async function awardAnswerCredit(
  db: DbLike,
  args: AwardArgs,
): Promise<{ gained: 0 | 1; reason: CreditReason }> {
  const { classId, studentId, questionId, sessionId, now } = args;
  const day = creditDay(now);

  // 先判「这题今天是否已给过」：跨局重复也要能说清原因，不能拿上限顶替
  const [dup] = await db
    .select({ total: count() })
    .from(creditLedger)
    .where(
      and(
        eq(creditLedger.studentId, studentId),
        eq(creditLedger.questionId, questionId),
        eq(creditLedger.reason, 'answer'),
        eq(creditLedger.awardDate, day),
      ),
    );
  if (Number(dup?.total ?? 0) > 0) return { gained: 0, reason: 'dup_today' };

  const earnedToday = await creditsEarnedToday(db, studentId, day);
  if (earnedToday >= CREDIT_DAILY_CAP) return { gained: 0, reason: 'daily_cap' };

  // 裸 SQL 一次写：ON CONFLICT 不带 target，才能同时兜住
  // ① 部分唯一索引 uq_credit_student_question_day（同题同日）② 任何其它唯一约束
  // drizzle 的 onConflictDoNothing({ target }) 只能指定一个具体约束，兜不住部分索引
  const res = (await db.execute(sql`
    INSERT INTO "credit_ledger"
      ("class_id","student_id","delta","reason","question_id","award_date","session_id")
    VALUES (${classId}, ${studentId}, ${CREDIT_PER_CORRECT}, 'answer', ${questionId}, ${day}::date, ${sessionId})
    ON CONFLICT DO NOTHING
    RETURNING "id";
  `)) as unknown as { rows?: unknown[] } | unknown[];
  const insertedRows = Array.isArray(res) ? res : (res?.rows ?? []);
  // 并发下被唯一索引挡下：仍然是「今天已经给过」
  if (insertedRows.length === 0) return { gained: 0, reason: 'dup_today' };

  await ensurePetRow(db, studentId, classId, now);
  // 答对只加学分，**不动 exp**（决策 150：成长值只由喂养给，喂一次 +20）。
  // 之前这里顺手写了 `exp + 1`，发版 ① 实测抓到「答对 1 题 exp=1、答 5 对 exp=6，
  // 和 credits 同步涨」——那是把学分与成长值混成一条曲线，等于答几题就自动升档。
  await db
    .update(pet)
    .set({
      credits: sql`${pet.credits} + ${CREDIT_PER_CORRECT}`,
      updatedAt: now,
    })
    .where(eq(pet.studentId, studentId));
  return { gained: 1, reason: 'ok' };
}

export interface CheckinAwardArgs {
  classId: string;
  studentId: string;
  now: Date;
}

/**
 * 签到重复投递窗口（R8 决策 226）。平台网关会把一次 POST 投递两次（实测间隔 4.6–145ms）：
 * 第一条投递入账 +10 返回成功；第二条投递撞 uq_credit_checkin_day 返回 gained=0 + 「今天已经签过啦」，
 * 而浏览器先收到哪条是竞态 —— 发版② 验收 4 次可判定观测里 1 次先回了第二条（新号首次签到不飘 +10、
 * 面板台词 / 签到条 toast 变成「今天已经签过啦，明天再来～」，但库里学分只加了一次）。
 * 这里把「今天那条签到台账写入 800ms 内」的冲突认定为同一笔签到的第二份投递，回放首次成功语义
 * （gained=10 + 成功台词，库里不再动任何行）；窗口外才是「今天早些时候真的签过了」（gained=0）。
 * 800ms 与 practice.service.ts 的 START_DUPLICATE_WINDOW_MS / pet.service.ts 的 FEED_DUPLICATE_WINDOW_MS
 * 同一个来由（网关实测最大重复间隔 145ms 留余量，且小于门禁 sleep(1.0) 的验证间隔——验「重复签到 gained=0」
 * 要在第一次签到 1s 之后再打）。
 */
const CHECKIN_DUPLICATE_WINDOW_MS = 800;

/**
 * 签到给分（R8-06，决策 191/192；幂等窗口决策 226）：固定 +10/天，不占 200 日上限（creditsEarnedToday 只统计 reason='answer'）。
 * 幂等靠部分唯一索引 uq_credit_checkin_day（student_id, award_date）WHERE reason='checkin'。
 * 写法与 awardAnswerCredit 完全一致：裸 SQL + 无 target 的 ON CONFLICT DO NOTHING + RETURNING id；
 * **禁用** drizzle 的 `.onConflictDoNothing({ target: [...] })`——带 target 会生成缺 WHERE 谓词的
 * 冲突子句，PG 找不到匹配的部分唯一索引会直接报错。
 */
export async function awardCheckinCredit(
  db: DbLike,
  args: CheckinAwardArgs,
): Promise<{ gained: 0 | 10 }> {
  const { classId, studentId, now } = args;
  const day = creditDay(now);
  const res = (await db.execute(sql`
    INSERT INTO "credit_ledger"
      ("class_id","student_id","delta","reason","question_id","award_date","session_id")
    VALUES (${classId}, ${studentId}, ${CHECKIN_REWARD}, 'checkin', NULL, ${day}::date, NULL)
    ON CONFLICT DO NOTHING
    RETURNING "id";
  `)) as unknown as { rows?: unknown[] } | unknown[];
  const insertedRows = Array.isArray(res) ? res : (res?.rows ?? []);
  if (insertedRows.length === 0) {
    // R8 决策 226：与今日那条签到台账冲突了。回读它的写入时刻，区分「网关重复投递」与「今天早些时候已签」：
    // 并发双发时第二份的 INSERT 会被唯一索引挡着等第一份的事务提交（提交后它才拿到 0 行），
    // 所以这里读到的 created_at 与 +10 都已落库。取绝对值：_created_at 是库时钟 CURRENT_TIMESTAMP，
    // now 是应用时钟，两边有毫秒级偏差（偏差大到超出窗口时退回旧行为 gained=0，不会错给）。
    const [existing] = await db
      .select({ createdAt: creditLedger.createdAt })
      .from(creditLedger)
      .where(
        and(
          eq(creditLedger.studentId, studentId),
          eq(creditLedger.reason, 'checkin'),
          eq(creditLedger.awardDate, day),
        ),
      )
      .limit(1);
    const createdAt = existing?.createdAt ? new Date(existing.createdAt) : null;
    const age = createdAt ? Math.abs(now.getTime() - createdAt.getTime()) : Number.POSITIVE_INFINITY;
    if (age < CHECKIN_DUPLICATE_WINDOW_MS) return { gained: CHECKIN_REWARD };
    // 今天已经签过（窗口外）：不扣不改，原样返回 gained=0
    return { gained: 0 };
  }

  await ensurePetRow(db, studentId, classId, now);
  await db
    .update(pet)
    .set({
      credits: sql`${pet.credits} + ${CHECKIN_REWARD}`,
      updatedAt: now,
    })
    .where(eq(pet.studentId, studentId));
  return { gained: CHECKIN_REWARD };
}

@Injectable()
export class CreditService {
  constructor(@Inject(PG_DATABASE) private readonly db: PostgresJsDatabase) {}

  async earnedToday(studentId: string, now: Date = new Date()): Promise<number> {
    return creditsEarnedToday(this.db, studentId, creditDay(now));
  }
}
