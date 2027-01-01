import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PG_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, asc, count, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import {
  answerDetail,
  practiceSession,
  question,
  student,
  studyClass,
  wrongQuestion,
  wrongSource,
} from '@server/database/schema';
import {
  AnswerRecordItem,
  getSessionModeLabel,
  isPracticeMode,
  isSessionMode,
  isWrongQuestionSource,
  PracticeMode,
  PracticeSessionDetail,
  PracticeSessionListItem,
  SessionMode,
  StudentOverview,
  StudentStatsResponse,
  StudentWordMistakeStat,
  WORD_GROUPS,
  WordGroupDef,
  WrongQuestionItem,
  WrongSourceItem,
} from '@shared/api.interface';
import {
  accuracyOf,
  findStudentOrThrow,
  parseOptions,
  toIso,
  toIsoRequired,
} from './wenyan.helpers';

@Injectable()
export class StudentService {
  constructor(@Inject(PG_DATABASE) private readonly db: PostgresJsDatabase) {}

  async getOverview(studentId: string | undefined): Promise<StudentOverview> {
    const stu = await findStudentOrThrow(this.db, studentId);
    return this.buildOverview(stu);
  }

  private async buildOverview(
    stu: typeof student.$inferSelect,
  ): Promise<StudentOverview> {
    const classRows = await this.db
      .select()
      .from(studyClass)
      .where(eq(studyClass.id, stu.classId))
      .limit(1);
    if (classRows.length === 0) throw new NotFoundException('班级不存在');

    const [stat] = await this.db
      .select({
        total: count(),
        correct: sql<number>`count(*) filter (where ${answerDetail.isCorrect} = true)::int`,
      })
      .from(answerDetail)
      .where(eq(answerDetail.studentId, stu.id));
    const [wrongStat] = await this.db
      .select({ total: count() })
      .from(wrongQuestion)
      .where(eq(wrongQuestion.studentId, stu.id));

    const totalAnswered = Number(stat?.total ?? 0);
    const correctCount = Number(stat?.correct ?? 0);
    return {
      studentId: stu.id,
      nickname: stu.nickname,
      className: classRows[0].name,
      classCode: classRows[0].classCode,
      totalAnswered,
      correctCount,
      accuracy: accuracyOf(correctCount, totalAnswered),
      wrongQuestionCount: Number(wrongStat?.total ?? 0),
    };
  }

  async getMyStats(studentId: string | undefined): Promise<StudentStatsResponse> {
    const stu = await findStudentOrThrow(this.db, studentId);
    const overview = await this.buildOverview(stu);
    const recentSessions = await this.listSessionsForStudent(stu, 10);
    const wrongRows = await this.db
      .select({
        word: question.word,
        groupNo: question.groupNo,
        wrongCount: sql<number>`sum(${wrongQuestion.wrongCount})::int`,
        questionCount: sql<number>`count(distinct ${wrongQuestion.questionId})::int`,
      })
      .from(wrongQuestion)
      .innerJoin(question, eq(question.id, wrongQuestion.questionId))
      .where(
        and(
          eq(wrongQuestion.studentId, stu.id),
          gt(wrongQuestion.wrongCount, 0),
        ),
      )
      .groupBy(question.word, question.groupNo)
      .orderBy(
        desc(sql`sum(${wrongQuestion.wrongCount})`),
        desc(sql`max(${wrongQuestion.lastWrongAt})`),
        asc(question.word),
      )
      .limit(10);

    const topWrongWords: StudentWordMistakeStat[] = wrongRows.map((row) => {
      const groupDef = WORD_GROUPS.find(
        (group: WordGroupDef) => group.groupNo === row.groupNo,
      );
      return {
        word: row.word,
        groupNo: row.groupNo,
        groupName: groupDef?.name ?? `第${row.groupNo}组`,
        wrongCount: Number(row.wrongCount),
        questionCount: Number(row.questionCount),
      };
    });

    return {
      totalAnswered: overview.totalAnswered,
      accuracy: overview.accuracy,
      wrongQuestionCount: overview.wrongQuestionCount,
      topWrongWords,
      recentSessions,
    };
  }

  async listSessions(studentId: string | undefined): Promise<PracticeSessionListItem[]> {
    const stu = await findStudentOrThrow(this.db, studentId);
    return this.listSessionsForStudent(stu, 100);
  }

  private async listSessionsForStudent(
    stu: typeof student.$inferSelect,
    limit: number,
  ): Promise<PracticeSessionListItem[]> {
    const sessions = await this.db
      .select()
      .from(practiceSession)
      .where(eq(practiceSession.studentId, stu.id))
      .orderBy(desc(practiceSession.startTime))
      .limit(limit);
    if (sessions.length === 0) return [];

    const sessionIds: string[] = sessions.map((s) => s.id);
    const countRows = await this.db
      .select({ sessionId: answerDetail.sessionId, total: count() })
      .from(answerDetail)
      .where(inArray(answerDetail.sessionId, sessionIds))
      .groupBy(answerDetail.sessionId);
    const totalMap = new Map<string, number>();
    for (const row of countRows) totalMap.set(row.sessionId, Number(row.total));

    return sessions.map((s) => {
      // 含 timed：练习记录里要能认出限时局（D8）
      const mode: SessionMode = isSessionMode(s.mode) ? s.mode : 'group';
      const totalAnswered = totalMap.get(s.id) ?? 0;
      const correctCount = Number(s.correctCount ?? 0);
      return {
        id: s.id,
        mode,
        scopeText: s.scopeText,
        plannedCount: s.plannedCount,
        correctCount,
        totalAnswered,
        accuracy: accuracyOf(correctCount, totalAnswered),
        startTime: toIsoRequired(s.startTime),
        endTime: toIso(s.endTime),
        durationSeconds: s.durationSeconds,
      };
    });
  }

  async getSessionDetail(
    studentId: string | undefined,
    sessionId: string,
  ): Promise<PracticeSessionDetail> {
    const stu = await findStudentOrThrow(this.db, studentId);
    const sessionRows = await this.db
      .select()
      .from(practiceSession)
      .where(and(eq(practiceSession.id, sessionId), eq(practiceSession.studentId, stu.id)))
      .limit(1);
    if (sessionRows.length === 0) {
      throw new NotFoundException('练习记录不存在');
    }
    const session = sessionRows[0];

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

  async getWrongQuestions(studentId: string | undefined): Promise<WrongQuestionItem[]> {
    const stu = await findStudentOrThrow(this.db, studentId);
    // 错题本按累计答错次数降序；次数相同按最近答错时间从新到旧
    const rows = await this.db
      .select({
        questionId: wrongQuestion.questionId,
        wrongCount: wrongQuestion.wrongCount,
        correctCount: wrongQuestion.correctCount,
        lastWrongAt: wrongQuestion.lastWrongAt,
        source: wrongQuestion.source,
        word: question.word,
        groupNo: question.groupNo,
        stem: question.stem,
        options: question.options,
        answer: question.answer,
        explain: question.explain,
      })
      .from(wrongQuestion)
      .innerJoin(question, eq(question.id, wrongQuestion.questionId))
      .where(eq(wrongQuestion.studentId, stu.id))
      .orderBy(desc(wrongQuestion.wrongCount), desc(wrongQuestion.lastWrongAt), desc(wrongQuestion.questionId))
      .limit(1000);

    // R5-2：来源单独一张表，一次取全（一个人最多几十条），在内存里按题挂上去。
    // 历史导入题（source='import'）没有来源行，sources 给空数组，界面显示"桌面版导入"——
    // 不伪造来源，缺就标缺。
    const sourceRows = await this.db
      .select({
        questionId: wrongSource.questionId,
        mode: wrongSource.mode,
        wrongCount: wrongSource.wrongCount,
        lastWrongAt: wrongSource.lastWrongAt,
      })
      .from(wrongSource)
      .where(eq(wrongSource.studentId, stu.id))
      .orderBy(desc(wrongSource.wrongCount), asc(wrongSource.mode));

    const sourceMap = new Map<number, WrongSourceItem[]>();
    for (const row of sourceRows) {
      const list = sourceMap.get(row.questionId) ?? [];
      list.push({
        mode: row.mode,
        modeLabel: getSessionModeLabel(row.mode),
        wrongCount: row.wrongCount,
        lastWrongAt: toIso(row.lastWrongAt),
      });
      sourceMap.set(row.questionId, list);
    }

    return rows.map((row) => ({
      questionId: row.questionId,
      word: row.word,
      groupNo: row.groupNo,
      stem: row.stem,
      options: parseOptions(row.options),
      answer: row.answer,
      explain: row.explain,
      wrongCount: row.wrongCount,
      correctCount: row.correctCount,
      lastWrongAt: toIso(row.lastWrongAt),
      source: isWrongQuestionSource(row.source) ? row.source : 'normal',
      sources: sourceMap.get(row.questionId) ?? [],
    }));
  }
}
