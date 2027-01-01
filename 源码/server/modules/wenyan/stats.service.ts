import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PG_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, asc, count, desc, eq, gt, inArray, isNotNull, sql } from 'drizzle-orm';
import {
  answerDetail,
  leaderboardReset,
  practiceSession,
  question,
  questionReport,
  student,
  studyClass,
  wrongQuestion,
  wrongSource,
} from '@server/database/schema';
import {
  AdminLeaderboardResetStatus,
  AdminOverviewResponse,
  AdminQuestionReportItem,
  AdminResetLeaderboardRequest,
  AdminQuestionStat,
  AdminSessionItem,
  AdminUserItem,
  AnswerRecordItem,
  ClassWrongQuestion,
  getSessionModeLabel,
  isPracticeMode,
  isReportStatus,
  isSessionMode,
  LEADERBOARD_MODES,
  LeaderboardEntry,
  LeaderboardResponse,
  PracticeMode,
  PracticeSessionDetail,
  QuestionReportEntry,
  ReportStatus,
  SessionMode,
  TimedBoardEntry,
  WrongSourceItem,
} from '@shared/api.interface';
import { normalizeTextInput } from '@shared/text';
import {
  accuracyOf,
  excludeVerifyStudents,
  findStudentOrThrow,
  parseOptions,
  toIso,
  toIsoRequired,
} from './wenyan.helpers';

@Injectable()
export class StatsService {
  constructor(@Inject(PG_DATABASE) private readonly db: PostgresJsDatabase) {}

  /**
   * 排行榜（R5-2 分模式）。
   *
   * 一次返回全部榜，前端切 tab 不再发请求 —— 每次切都重新拉会闪骨架，和本轮"变快"的方向相反。
   *
   * 口径（写死，别再各写一套）：
   * - 默认刷题榜：只认 `LEADERBOARD_MODES` 白名单（老四样），fail-closed。
   *   实现上把 `practice_session` 放在明细之前 join：先按班级 + 白名单模式筛会话，
   *   再挂明细，以后再冒出新模式也不会悄悄混进来。
   * - 限时冲刺榜：单场排序 = 答对数 desc → 错误数 asc → 用时 desc。
   *   第三键为什么是"用时降序"：榜窗口固定，"用时短"只代表提前退场，
   *   按用时升序排会让"120 秒局答 20 题、40 秒点结束"稳坐第一（决策 86）。
   *   累计排序 = 累计答对 desc → 累计答错 asc → 场次 desc。
   * - 赛季重置对两张榜同时生效（一个时间窗口），不做按模式分别重置。
   */
  async getLeaderboard(studentId: string | undefined): Promise<LeaderboardResponse> {
    const stu = await findStudentOrThrow(this.db, studentId);
    const classId: string = stu.classId;
    const resetAt = await this.getLatestLeaderboardReset(classId);
    const answerWindow = resetAt ? gt(answerDetail.answeredAt, resetAt) : undefined;

    // 默认榜只统计白名单模式的会话；新的游戏模式不写进来就不会混榜
    const defaultBase = () =>
      this.db
        .select({
          studentId: student.id,
          nickname: student.nickname,
          totalAnswered: sql<number>`count(${answerDetail.id})::int`,
          correctCount: sql<number>`count(${answerDetail.id}) filter (where ${answerDetail.isCorrect} = true)::int`,
        })
        .from(student)
        .leftJoin(
          practiceSession,
          and(
            eq(practiceSession.studentId, student.id),
            eq(practiceSession.classId, classId),
            inArray(practiceSession.mode, [...LEADERBOARD_MODES]),
          ),
        )
        .leftJoin(
          answerDetail,
          and(
            eq(answerDetail.sessionId, practiceSession.id),
            eq(answerDetail.classId, classId),
            answerWindow,
          ),
        )
        .where(and(eq(student.classId, classId), excludeVerifyStudents()))
        .groupBy(student.id, student.nickname);

    // 题量榜：按本班作答明细总条数排序（错题重做同样写入明细，自然计入）
    const volumeRows = await defaultBase()
      .having(sql`count(${answerDetail.id}) > 0`)
      .orderBy(
        desc(sql`count(${answerDetail.id})`),
        desc(sql`count(${answerDetail.id}) filter (where ${answerDetail.isCorrect} = true)`),
        asc(student.nickname),
      )
      .limit(50);

    // 正确率榜：累计作答满 30 道才进榜；正确率相同则作答数多的在前
    const accuracyRows = await defaultBase()
      .having(sql`count(${answerDetail.id}) >= 30`)
      .orderBy(
        desc(
          sql`(count(${answerDetail.id}) filter (where ${answerDetail.isCorrect} = true))::numeric / count(${answerDetail.id})`,
        ),
        desc(sql`count(${answerDetail.id})`),
        asc(student.nickname),
      )
      .limit(50);

    const toEntry = (rows: typeof volumeRows): LeaderboardEntry[] =>
      rows.map((row, index) => ({
        rank: index + 1,
        studentId: row.studentId,
        nickname: row.nickname,
        totalAnswered: Number(row.totalAnswered),
        correctCount: Number(row.correctCount),
        accuracy: accuracyOf(Number(row.correctCount), Number(row.totalAnswered)),
      }));
    const volume = toEntry(volumeRows);
    const accuracy = toEntry(accuracyRows);

    // 限时榜：先按"局"聚合（一局一行的答对数 / 答错数 / 用时），再在内存里算单场最佳与累计。
    // 只取 timed、已结束、至少答过一题的局，量级很小（一局最多几十行）。
    const timedRows = await this.db
      .select({
        sessionId: practiceSession.id,
        studentId: practiceSession.studentId,
        nickname: student.nickname,
        correctCount: practiceSession.correctCount,
        durationSeconds: practiceSession.durationSeconds,
        wrongCount: sql<number>`count(${answerDetail.id}) filter (where ${answerDetail.isCorrect} = false)::int`,
      })
      .from(practiceSession)
      .innerJoin(student, eq(student.id, practiceSession.studentId))
      .leftJoin(answerDetail, eq(answerDetail.sessionId, practiceSession.id))
      .where(
        and(
          eq(practiceSession.classId, classId),
          eq(practiceSession.mode, 'timed'),
          isNotNull(practiceSession.endTime),
          resetAt ? gt(practiceSession.startTime, resetAt) : undefined,
          excludeVerifyStudents(),
        ),
      )
      .groupBy(
        practiceSession.id,
        practiceSession.studentId,
        student.nickname,
        practiceSession.correctCount,
        practiceSession.durationSeconds,
      )
      .having(sql`count(${answerDetail.id}) > 0`);

    interface TimedAgg {
      studentId: string;
      nickname: string;
      bestCorrect: number;
      bestWrong: number;
      bestDurationSeconds: number | null;
      totalCorrect: number;
      totalWrong: number;
      sessionCount: number;
    }
    const timedAgg = new Map<string, TimedAgg>();
    for (const row of timedRows) {
      const correct = Number(row.correctCount);
      const wrong = Number(row.wrongCount);
      const duration = row.durationSeconds === null ? null : Number(row.durationSeconds);
      const agg = timedAgg.get(row.studentId) ?? {
        studentId: row.studentId,
        nickname: row.nickname,
        bestCorrect: 0,
        bestWrong: 0,
        bestDurationSeconds: null,
        totalCorrect: 0,
        totalWrong: 0,
        sessionCount: 0,
      };
      agg.totalCorrect += correct;
      agg.totalWrong += wrong;
      agg.sessionCount += 1;
      const better =
        correct > agg.bestCorrect ||
        (correct === agg.bestCorrect &&
          (wrong < agg.bestWrong ||
            (wrong === agg.bestWrong && (duration ?? 0) > (agg.bestDurationSeconds ?? 0))));
      // 首个有效局（bestCorrect 与 bestWrong 都为 0 且没记过用时）也要能成为"最佳"
      if (better || agg.sessionCount === 1) {
        agg.bestCorrect = correct;
        agg.bestWrong = wrong;
        agg.bestDurationSeconds = duration;
      }
      timedAgg.set(row.studentId, agg);
    }

    const timedAll = [...timedAgg.values()];
    const timedTop = (rows: TimedAgg[]): TimedBoardEntry[] =>
      rows.slice(0, 50).map((row, index) => ({
        rank: index + 1,
        studentId: row.studentId,
        nickname: row.nickname,
        bestCorrect: row.bestCorrect,
        bestWrong: row.bestWrong,
        bestDurationSeconds: row.bestDurationSeconds,
        totalCorrect: row.totalCorrect,
        totalWrong: row.totalWrong,
        sessionCount: row.sessionCount,
      }));

    const bestSorted = [...timedAll].sort(
      (a, b) =>
        b.bestCorrect - a.bestCorrect ||
        a.bestWrong - b.bestWrong ||
        (b.bestDurationSeconds ?? 0) - (a.bestDurationSeconds ?? 0) ||
        a.nickname.localeCompare(b.nickname, 'zh-Hans-CN'),
    );
    const totalSorted = [...timedAll].sort(
      (a, b) =>
        b.totalCorrect - a.totalCorrect ||
        a.totalWrong - b.totalWrong ||
        b.sessionCount - a.sessionCount ||
        a.nickname.localeCompare(b.nickname, 'zh-Hans-CN'),
    );
    const best = timedTop(bestSorted);
    const total = timedTop(totalSorted);

    // 我的默认榜数据：与榜同口径（白名单模式 + 重置窗口）
    const [mineDefault] = await this.db
      .select({
        total: count(),
        correct: sql<number>`count(*) filter (where ${answerDetail.isCorrect} = true)::int`,
      })
      .from(answerDetail)
      .innerJoin(practiceSession, eq(practiceSession.id, answerDetail.sessionId))
      .where(
        and(
          eq(answerDetail.studentId, stu.id),
          inArray(practiceSession.mode, [...LEADERBOARD_MODES]),
          answerWindow,
        ),
      );
    const myTotal = Number(mineDefault?.total ?? 0);
    const myCorrect = Number(mineDefault?.correct ?? 0);

    const myTimed = timedAgg.get(stu.id);
    const rankOf = (
      rows: { studentId: string; rank: number }[],
      id: string,
    ): number | null => rows.find((row) => row.studentId === id)?.rank ?? null;

    return {
      boards: {
        default: { volume, accuracy },
        timed: { best, total },
      },
      mine: {
        studentId: stu.id,
        default: {
          totalAnswered: myTotal,
          correctCount: myCorrect,
          accuracy: accuracyOf(myCorrect, myTotal),
          volumeRank: rankOf(volume, stu.id),
          accuracyRank: rankOf(accuracy, stu.id),
        },
        timed: {
          bestCorrect: myTimed?.bestCorrect ?? 0,
          bestWrong: myTimed?.bestWrong ?? 0,
          bestDurationSeconds: myTimed?.bestDurationSeconds ?? null,
          totalCorrect: myTimed?.totalCorrect ?? 0,
          totalWrong: myTimed?.totalWrong ?? 0,
          sessionCount: myTimed?.sessionCount ?? 0,
          bestRank: rankOf(best, stu.id),
          totalRank: rankOf(total, stu.id),
        },
      },
      resetAt: toIso(resetAt),
    };
  }

  private async getLatestLeaderboardResetRow(classId: string) {
    const rows = await this.db
      .select()
      .from(leaderboardReset)
      .where(eq(leaderboardReset.classId, classId))
      .orderBy(desc(leaderboardReset.resetAt), desc(leaderboardReset.createdAt))
      .limit(1);
    return rows[0] ?? null;
  }

  private async getLatestLeaderboardReset(classId: string): Promise<Date | null> {
    const latest = await this.getLatestLeaderboardResetRow(classId);
    return latest?.resetAt ?? null;
  }

  async getLeaderboardResetStatus(
    classId: string,
  ): Promise<AdminLeaderboardResetStatus> {
    const latest = await this.getLatestLeaderboardResetRow(classId);
    const [countRow] = await this.db
      .select({ total: count() })
      .from(leaderboardReset)
      .where(eq(leaderboardReset.classId, classId));
    const resetCount = Number(countRow?.total ?? 0);
    return {
      currentResetAt: latest ? toIsoRequired(latest.resetAt) : null,
      canUndo: resetCount > 0,
      resetCount,
    };
  }

  async resetLeaderboard(
    classId: string,
    body?: AdminResetLeaderboardRequest,
  ): Promise<AdminLeaderboardResetStatus> {
    const note = normalizeTextInput(body?.note);
    if (note.length > 255) {
      throw new BadRequestException('备注最多 255 个字');
    }
    const now = new Date();
    await this.db.insert(leaderboardReset).values({
      classId,
      resetAt: now,
      note: note || null,
      createdAt: now,
      updatedAt: now,
    });
    return this.getLeaderboardResetStatus(classId);
  }

  async undoLastLeaderboardReset(
    classId: string,
  ): Promise<AdminLeaderboardResetStatus> {
    const latest = await this.getLatestLeaderboardResetRow(classId);
    if (!latest) {
      throw new BadRequestException('没有可撤销的排行榜重置');
    }
    await this.db
      .delete(leaderboardReset)
      .where(
        and(
          eq(leaderboardReset.id, latest.id),
          eq(leaderboardReset.classId, classId),
        ),
      );
    return this.getLeaderboardResetStatus(classId);
  }

  async getClassWrongQuestions(
    studentId: string | undefined,
  ): Promise<ClassWrongQuestion[]> {
    const stu = await findStudentOrThrow(this.db, studentId);
    return this.queryClassWrong(stu.classId);
  }

  async getClassWrongForClass(classId: string): Promise<ClassWrongQuestion[]> {
    return this.queryClassWrong(classId);
  }

  private async queryClassWrong(classId: string): Promise<ClassWrongQuestion[]> {
    // 班级错题本：按题目聚合全班的错误作答，先按“错了多少人”降序，再按“总错次数”降序
    // 验收账号（见 VERIFY_NICKNAMES）的作答不进这个学生可见的口径
    const rows = await this.db
      .select({
        questionId: question.id,
        word: question.word,
        groupNo: question.groupNo,
        stem: question.stem,
        options: question.options,
        answer: question.answer,
        explain: question.explain,
        wrongPeople: sql<number>`count(distinct ${answerDetail.studentId})::int`,
        wrongTimes: sql<number>`count(*)::int`,
      })
      .from(answerDetail)
      .innerJoin(question, eq(question.id, answerDetail.questionId))
      .innerJoin(student, eq(student.id, answerDetail.studentId))
      .where(
        and(
          eq(answerDetail.classId, classId),
          eq(answerDetail.isCorrect, false),
          excludeVerifyStudents(),
        ),
      )
      .groupBy(
        question.id,
        question.word,
        question.groupNo,
        question.stem,
        question.options,
        question.answer,
        question.explain,
      )
      .orderBy(
        desc(sql`count(distinct ${answerDetail.studentId})`),
        desc(sql`count(*)`),
        asc(question.id),
      )
      .limit(300);

    return rows.map((row) => ({
      questionId: row.questionId,
      word: row.word,
      groupNo: row.groupNo,
      stem: row.stem,
      options: parseOptions(row.options),
      answer: row.answer,
      explain: row.explain,
      wrongPeople: Number(row.wrongPeople),
      wrongTimes: Number(row.wrongTimes),
    }));
  }

  async getAdminOverview(classId: string): Promise<AdminOverviewResponse> {
    const classRows = await this.db
      .select()
      .from(studyClass)
      .where(eq(studyClass.id, classId))
      .limit(1);
    if (classRows.length === 0) throw new NotFoundException('班级不存在');
    const cls = classRows[0];

    const [studentStat] = await this.db
      .select({ total: count() })
      .from(student)
      .where(eq(student.classId, classId));
    const [questionStat] = await this.db
      .select({ total: count() })
      .from(question)
      .where(eq(question.classId, classId));
    const [sessionStat] = await this.db
      .select({ total: count() })
      .from(practiceSession)
      .where(eq(practiceSession.classId, classId));
    const [answerStat] = await this.db
      .select({
        total: count(),
        correct: sql<number>`count(*) filter (where ${answerDetail.isCorrect} = true)::int`,
      })
      .from(answerDetail)
      .where(eq(answerDetail.classId, classId));
    const [wrongStat] = await this.db
      .select({ total: count() })
      .from(wrongQuestion)
      .where(eq(wrongQuestion.classId, classId));
    const [reportStat] = await this.db
      .select({ total: count() })
      .from(questionReport)
      .where(eq(questionReport.classId, classId));

    const answerCount = Number(answerStat?.total ?? 0);
    const correctCount = Number(answerStat?.correct ?? 0);
    return {
      classId: cls.id,
      className: cls.name,
      classCode: cls.classCode,
      studentCount: Number(studentStat?.total ?? 0),
      questionCount: Number(questionStat?.total ?? 0),
      sessionCount: Number(sessionStat?.total ?? 0),
      answerCount,
      wrongQuestionCount: Number(wrongStat?.total ?? 0),
      reportCount: Number(reportStat?.total ?? 0),
      accuracy: accuracyOf(correctCount, answerCount),
    };
  }

  async getAdminUsers(classId: string): Promise<AdminUserItem[]> {
    const rows = await this.db
      .select({
        id: student.id,
        nickname: student.nickname,
        firstSeenAt: student.firstSeenAt,
        lastActiveAt: student.lastActiveAt,
        totalAnswered: sql<number>`count(${answerDetail.id})::int`,
        correctCount: sql<number>`count(${answerDetail.id}) filter (where ${answerDetail.isCorrect} = true)::int`,
      })
      .from(student)
      .leftJoin(answerDetail, eq(answerDetail.studentId, student.id))
      .where(eq(student.classId, classId))
      .groupBy(student.id, student.nickname, student.firstSeenAt, student.lastActiveAt)
      .orderBy(desc(student.lastActiveAt))
      .limit(1000);

    return rows.map((row) => ({
      id: row.id,
      nickname: row.nickname,
      firstSeenAt: toIsoRequired(row.firstSeenAt),
      lastActiveAt: toIsoRequired(row.lastActiveAt),
      totalAnswered: Number(row.totalAnswered),
      correctCount: Number(row.correctCount),
      accuracy: accuracyOf(Number(row.correctCount), Number(row.totalAnswered)),
    }));
  }

  async getAdminSessions(classId: string, studentId?: string): Promise<AdminSessionItem[]> {
    const conditions = [eq(practiceSession.classId, classId)];
    if (studentId) {
      conditions.push(eq(practiceSession.studentId, studentId));
    }
    const rows = await this.db
      .select({
        id: practiceSession.id,
        studentId: practiceSession.studentId,
        nickname: student.nickname,
        mode: practiceSession.mode,
        scopeText: practiceSession.scopeText,
        plannedCount: practiceSession.plannedCount,
        correctCount: practiceSession.correctCount,
        startTime: practiceSession.startTime,
        endTime: practiceSession.endTime,
        durationSeconds: practiceSession.durationSeconds,
        totalAnswered: sql<number>`count(${answerDetail.id})::int`,
      })
      .from(practiceSession)
      .innerJoin(student, eq(student.id, practiceSession.studentId))
      .leftJoin(answerDetail, eq(answerDetail.sessionId, practiceSession.id))
      .where(and(...conditions))
      .groupBy(
        practiceSession.id,
        student.nickname,
      )
      .orderBy(desc(practiceSession.startTime))
      .limit(500);

    return rows.map((row) => ({
      id: row.id,
      studentId: row.studentId,
      nickname: row.nickname,
      mode: isSessionMode(row.mode) ? row.mode : 'group',
      scopeText: row.scopeText,
      plannedCount: row.plannedCount,
      correctCount: Number(row.correctCount),
      totalAnswered: Number(row.totalAnswered),
      accuracy: accuracyOf(Number(row.correctCount), Number(row.totalAnswered)),
      startTime: toIsoRequired(row.startTime),
      endTime: toIso(row.endTime),
      durationSeconds: row.durationSeconds,
    }));
  }

  async getAdminSessionDetail(
    classId: string,
    sessionId: string,
  ): Promise<PracticeSessionDetail & { nickname: string }> {
    const sessionRows = await this.db
      .select({
        session: practiceSession,
        nickname: student.nickname,
      })
      .from(practiceSession)
      .innerJoin(student, eq(student.id, practiceSession.studentId))
      .where(
        and(eq(practiceSession.id, sessionId), eq(practiceSession.classId, classId)),
      )
      .limit(1);
    if (sessionRows.length === 0) throw new NotFoundException('练习记录不存在');
    const { session, nickname } = sessionRows[0];

    const rows = await this.db
      .select({
        questionId: answerDetail.questionId,
        selectedOption: answerDetail.selectedOption,
        isCorrect: answerDetail.isCorrect,
        answeredAt: answerDetail.answeredAt,
        word: question.word,
        groupNo: question.groupNo,
        stem: question.stem,
        options: question.options,
        answer: question.answer,
        explain: question.explain,
      })
      .from(answerDetail)
      .innerJoin(question, eq(question.id, answerDetail.questionId))
      .where(eq(answerDetail.sessionId, session.id))
      .orderBy(answerDetail.answeredAt);

    const answers: AnswerRecordItem[] = rows.map((row) => ({
      questionId: row.questionId,
      word: row.word,
      groupNo: row.groupNo,
      stem: row.stem,
      options: parseOptions(row.options),
      selectedOption: row.selectedOption,
      correctAnswer: row.answer,
      explain: row.explain,
      isCorrect: row.isCorrect,
      answeredAt: toIsoRequired(row.answeredAt),
    }));
    const correctCount = answers.filter((a: AnswerRecordItem) => a.isCorrect).length;
    const mode: SessionMode = isSessionMode(session.mode) ? session.mode : 'group';
    return {
      id: session.id,
      nickname,
      mode,
      scopeText: session.scopeText,
      plannedCount: session.plannedCount,
      correctCount,
      totalAnswered: answers.length,
      accuracy: accuracyOf(correctCount, answers.length),
      startTime: toIsoRequired(session.startTime),
      endTime: toIso(session.endTime),
      durationSeconds: session.durationSeconds,
      answers,
    };
  }

  async getAdminQuestionStats(classId: string): Promise<AdminQuestionStat[]> {
    const rows = await this.db
      .select({
        questionId: question.id,
        word: question.word,
        groupNo: question.groupNo,
        stem: question.stem,
        options: question.options,
        answer: question.answer,
        explain: question.explain,
        wrongPeople: sql<number>`count(distinct ${answerDetail.studentId})::int`,
        wrongTimes: sql<number>`count(*)::int`,
      })
      .from(answerDetail)
      .innerJoin(question, eq(question.id, answerDetail.questionId))
      .where(and(eq(answerDetail.classId, classId), eq(answerDetail.isCorrect, false)))
      .groupBy(
        question.id,
        question.word,
        question.groupNo,
        question.stem,
        question.options,
        question.answer,
        question.explain,
      )
      .orderBy(
        desc(sql`count(distinct ${answerDetail.studentId})`),
        desc(sql`count(*)`),
        asc(question.id),
      )
      .limit(300);

    // D6 来源构成：这道题被哪些模式错出来的（按班里所有人的 wrong_source 求和）。
    // 空数组 = 全是上线前 / 桌面版导入的老错题，前端据此提示"未记录来源"。
    const sourceRows = await this.db
      .select({
        questionId: wrongSource.questionId,
        mode: wrongSource.mode,
        wrongCount: sql<number>`sum(${wrongSource.wrongCount})::int`,
        lastWrongAt: sql<Date | null>`max(${wrongSource.lastWrongAt})`,
      })
      .from(wrongSource)
      .where(eq(wrongSource.classId, classId))
      .groupBy(wrongSource.questionId, wrongSource.mode)
      .orderBy(desc(sql`sum(${wrongSource.wrongCount})`), asc(wrongSource.mode));

    const sourceMap = new Map<number, WrongSourceItem[]>();
    for (const sourceRow of sourceRows) {
      const list = sourceMap.get(sourceRow.questionId) ?? [];
      list.push({
        mode: sourceRow.mode,
        modeLabel: getSessionModeLabel(sourceRow.mode),
        wrongCount: Number(sourceRow.wrongCount),
        lastWrongAt: toIso(sourceRow.lastWrongAt),
      });
      sourceMap.set(sourceRow.questionId, list);
    }

    return rows.map((row) => ({
      questionId: row.questionId,
      word: row.word,
      groupNo: row.groupNo,
      stem: row.stem,
      options: parseOptions(row.options),
      answer: row.answer,
      explain: row.explain,
      wrongPeople: Number(row.wrongPeople),
      wrongTimes: Number(row.wrongTimes),
      sources: sourceMap.get(row.questionId) ?? [],
    }));
  }

  async getAdminReports(classId: string): Promise<AdminQuestionReportItem[]> {
    const rows = await this.db
      .select({
        reportId: questionReport.id,
        studentId: questionReport.studentId,
        nickname: student.nickname,
        note: questionReport.note,
        status: questionReport.status,
        reportedAt: questionReport.updatedAt,
        questionId: question.id,
        word: question.word,
        groupNo: question.groupNo,
        stem: question.stem,
        options: question.options,
        answer: question.answer,
        explain: question.explain,
      })
      .from(questionReport)
      .innerJoin(question, eq(question.id, questionReport.questionId))
      .innerJoin(student, eq(student.id, questionReport.studentId))
      .where(eq(questionReport.classId, classId))
      .orderBy(desc(questionReport.updatedAt), desc(questionReport.createdAt))
      .limit(5000);

    const itemMap = new Map<number, AdminQuestionReportItem>();
    for (const row of rows) {
      const status: ReportStatus = isReportStatus(row.status) ? row.status : 'pending';
      const report: QuestionReportEntry = {
        id: row.reportId,
        studentId: row.studentId,
        nickname: row.nickname,
        note: row.note ?? '',
        status,
        reportedAt: toIsoRequired(row.reportedAt),
      };
      const existing = itemMap.get(row.questionId);
      if (existing) {
        existing.reports.push(report);
        existing.reportPeople += 1;
        if (status === 'pending') existing.pendingCount += 1;
        else if (status === 'fixed') existing.fixedCount += 1;
        else existing.notBugCount += 1;
        if (report.reportedAt > existing.lastReportedAt) {
          existing.lastReportedAt = report.reportedAt;
        }
      } else {
        itemMap.set(row.questionId, {
          questionId: row.questionId,
          word: row.word,
          groupNo: row.groupNo,
          stem: row.stem,
          options: parseOptions(row.options),
          answer: row.answer,
          explain: row.explain,
          reportPeople: 1,
          pendingCount: status === 'pending' ? 1 : 0,
          fixedCount: status === 'fixed' ? 1 : 0,
          notBugCount: status === 'not_bug' ? 1 : 0,
          lastReportedAt: report.reportedAt,
          reports: [report],
        });
      }
    }

    return Array.from(itemMap.values())
      .sort(
        (a: AdminQuestionReportItem, b: AdminQuestionReportItem) =>
          b.pendingCount - a.pendingCount ||
          b.lastReportedAt.localeCompare(a.lastReportedAt),
      )
      .slice(0, 300);
  }
}
