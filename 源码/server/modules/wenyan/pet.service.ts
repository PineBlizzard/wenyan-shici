import { PG_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import {
  CHECKIN_REWARD,
  CREDIT_DAILY_CAP,
  FEED_COST,
  FEED_DAILY_CAP,
  FEED_GROWTH,
  PET_MAX_LEVEL,
  type PetCheckinResponse,
  type PetFeedResponse,
  type PetSnapshot,
  expNeed,
  petFormOf,
} from '@shared/api.interface';
import { creditLedger, pet } from '../../database/schema';
import { findStudentOrThrow } from './wenyan.helpers';
import {
  type DbLike,
  awardCheckinCredit,
  checkinDays,
  creditDay,
  creditDaysBetween,
  creditLedgerTotals,
  creditsEarnedToday,
  ensurePetRow,
  feedsToday,
  previousCreditDay,
} from './credit.service';

/** 各形态喂完一句（台词库的正式版在客户端 pet-lines.ts，这里只保证接口有可展示的话） */
const FEED_LINES = [
  '咕噜，蛋壳里好像暖了一点～',
  '好吃！再来一口我就要长大啦～',
  '这一口下去，笔下的字都精神了。',
  '谢啦，我记着你今日的勤。',
  '满腹文章，都是你喂出来的。',
];

/** R8-06 签到台词：本次真入了 +10 / 今天已经签过（幂等，gained=0） */
const CHECKIN_LINES = [
  '签到 +10，今天也一起加油。',
  '又见面了，学分 +10～',
];
const CHECKIN_DUP_LINE = '今天已经签过啦，明天再来～';

/**
 * R8 决策 224（平台网关双发兜底）：网关会把一次 POST 投递两次（Trace 实测间隔 4.6–145ms）。
 * feed 的「读余额 → 写台账 → 扣学分」本来就在一个事务里、靠 pet 行锁（for update）串行，
 * 所以后到的那一份拿到锁时先到的那次已经提交：只要该生最近一条 feed 台账在 800ms 内，
 * 就认定这一份是重复投递 —— 不再扣分、不再涨成长、也不再计次，只把当前快照原样返回。
 * 800ms 与 practice.service.ts 的 START_DUPLICATE_WINDOW_MS 同一个来由（那边注释有取值推导）。
 */
const FEED_DUPLICATE_WINDOW_MS = 800;
const FEED_DUP_LINE = '刚刚已经喂过啦，这一口不重复扣分～';

@Injectable()
export class PetService {
  constructor(@Inject(PG_DATABASE) private readonly db: PostgresJsDatabase) {}

  async getPet(studentId: string | undefined): Promise<PetSnapshot> {
    const stu = await findStudentOrThrow(this.db, studentId);
    return this.db.transaction(async (tx) => {
      const db = tx as unknown as DbLike;
      const row = await ensurePetRow(db, stu.id, stu.classId);
      return this.snapshot(db, stu.id, row);
    });
  }

  /** 喂养：扣 20 学分、涨 20 成长值、一次最多升一级（决策 150） */
  async feed(studentId: string | undefined): Promise<PetFeedResponse> {
    const stu = await findStudentOrThrow(this.db, studentId);
    return this.db.transaction(async (tx) => {
      const db = tx as unknown as DbLike;
      const now = new Date();
      const day = creditDay(now);
      await ensurePetRow(db, stu.id, stu.classId, now);

      // 行锁：连点两次「喂一次」不会同时读到旧的余额和次数
      const locked = await db
        .select()
        .from(pet)
        .where(eq(pet.studentId, stu.id))
        .for('update')
        .limit(1);
      const current = locked[0];
      if (!current) throw new BadRequestException('宠物还没建档，刷新一下再试');

      // R8 决策 224：网关重复投递兜底 —— 800ms 内已有一条 feed 台账，认定是同一口的第二份，
      // 不扣分、不涨成长、不升级，也不走后面的满级/次数/余额校验（那些会被第一口的状态改变）
      const lastFeed = await db
        .select({ createdAt: creditLedger.createdAt })
        .from(creditLedger)
        .where(and(eq(creditLedger.studentId, stu.id), eq(creditLedger.reason, 'feed')))
        .orderBy(desc(creditLedger.createdAt))
        .limit(1);
      const lastFeedAt = lastFeed[0]?.createdAt ? new Date(lastFeed[0].createdAt) : null;
      if (lastFeedAt && now.getTime() - lastFeedAt.getTime() < FEED_DUPLICATE_WINDOW_MS) {
        const snap = await this.snapshot(db, stu.id, current);
        return { ...snap, gainedExp: 0, leveledUp: false, line: FEED_DUP_LINE };
      }

      if (current.level >= PET_MAX_LEVEL) {
        throw new BadRequestException('我已经满级啦，学分留着给我买衣服吧～');
      }
      const fed = await feedsToday(db, stu.id, day);
      if (fed >= FEED_DAILY_CAP) {
        throw new BadRequestException('今天已经喂过 5 次啦，明天再来～');
      }
      if (current.credits < FEED_COST) {
        throw new BadRequestException(`学分不够啦，还差 ${FEED_COST - current.credits} 分，再去答几道题吧`);
      }

      await db.insert(creditLedger).values({
        classId: stu.classId,
        studentId: stu.id,
        delta: -FEED_COST,
        reason: 'feed',
        questionId: null,
        awardDate: day,
        sessionId: null,
        createdAt: now,
        updatedAt: now,
      });

      let level = current.level;
      let exp = current.exp + FEED_GROWTH;
      let leveledUp = false;
      // 一次最多升一级：升完就把余数留下，不跨级
      if (level < PET_MAX_LEVEL && exp >= expNeed(level)) {
        exp -= expNeed(level);
        level += 1;
        leveledUp = true;
      }

      const updated = await db
        .update(pet)
        .set({
          level,
          exp,
          credits: sql`${pet.credits} - ${FEED_COST}`,
          lastFedAt: now,
          updatedAt: now,
        })
        .where(eq(pet.studentId, stu.id))
        .returning();
      const row = updated[0] ?? current;
      const snap = await this.snapshot(db, stu.id, row);
      return {
        ...snap,
        gainedExp: FEED_GROWTH,
        leveledUp,
        line: FEED_LINES[petFormOf(level)] ?? FEED_LINES[0],
      };
    });
  }

  /**
   * 签到（R8-06，决策 191/192）：+10 学分/天，固定，不占 200 日上限。
   * 幂等由 awardCheckinCredit 的裸 SQL + 部分唯一索引 uq_credit_checkin_day 兜底：
   * 今天已签 → gained=0，不动 credits、不改任何行。
   * 例外（R8 决策 226）：网关重复投递（800ms 内的第二份）由 awardCheckinCredit 回放首次成功语义，
   * 这里拿到的就是 gained=10，台词 / 飘字因此与第一条响应完全一致（库里仍只入账一次）。
   */
  async checkin(studentId: string | undefined): Promise<PetCheckinResponse> {
    const stu = await findStudentOrThrow(this.db, studentId);
    return this.db.transaction(async (tx) => {
      const db = tx as unknown as DbLike;
      const now = new Date();
      await ensurePetRow(db, stu.id, stu.classId, now);
      const { gained } = await awardCheckinCredit(db, {
        classId: stu.classId,
        studentId: stu.id,
        now,
      });
      const rows = await db.select().from(pet).where(eq(pet.studentId, stu.id)).limit(1);
      const snap = await this.snapshot(db, stu.id, rows[0]);
      return {
        ...snap,
        gained,
        line:
          gained === 10
            ? CHECKIN_LINES[snap.checkinStreak % CHECKIN_LINES.length] ?? CHECKIN_LINES[0]
            : CHECKIN_DUP_LINE,
      };
    });
  }

  private async snapshot(
    db: DbLike,
    studentId: string,
    row: { level: number; exp: number; credits: number; createdAt?: Date | null } | undefined,
  ): Promise<PetSnapshot> {
    const now = new Date();
    const day = creditDay(now);
    const fedToday = await feedsToday(db, studentId, day);
    const earnedToday = await creditsEarnedToday(db, studentId, day);
    // R8（决策 190）：签到与档案三项都在快照里一次算完
    const days = await checkinDays(db, studentId);
    const totals = await creditLedgerTotals(db, studentId);
    const daySet = new Set(days);
    const checkedInToday = daySet.has(day);
    // 今天未签 → 从昨天往前数（「截至昨天」的连签）；昨天也没签就是 0；断签重 1、无补签
    let cursor = checkedInToday ? day : previousCreditDay(day);
    let checkinStreak = 0;
    while (daySet.has(cursor)) {
      checkinStreak += 1;
      cursor = previousCreditDay(cursor);
    }
    const createdDay = row?.createdAt ? creditDay(row.createdAt) : day;
    const companionDays = Math.max(1, creditDaysBetween(createdDay, day) + 1);
    const level = row?.level ?? 1;
    const exp = row?.exp ?? 0;
    const formIndex = petFormOf(level);
    const maxLevel = level >= PET_MAX_LEVEL;
    return {
      level,
      exp,
      expNeed: maxLevel ? 0 : expNeed(level),
      credits: row?.credits ?? 0,
      formIndex,
      formName: ['蛋', '幼体', '少年', '成熟', '完全体'][formIndex],
      maxLevel,
      fedToday,
      feedCap: FEED_DAILY_CAP,
      feedCost: FEED_COST,
      creditRemainingToday: Math.max(0, CREDIT_DAILY_CAP - earnedToday),
      checkedInToday,
      checkinStreak,
      checkinReward: CHECKIN_REWARD,
      companionDays,
      totalCreditEarned: totals.totalCreditEarned,
      totalFeedCount: totals.totalFeedCount,
      totalCheckinCount: totals.totalCheckinCount,
    };
  }
}
