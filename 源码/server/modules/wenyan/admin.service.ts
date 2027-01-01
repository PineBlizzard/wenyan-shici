import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PG_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, asc, count, desc, eq, gt, ilike, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import {
  adminExportLog,
  answerDetail,
  creditLedger,
  pet,
  practiceSession,
  question,
  questionChangeLog,
  questionReport,
  student,
  studyClass,
  wrongQuestion,
  wrongSource,
} from '@server/database/schema';
import {
  ADMIN_EXPORT_LABELS,
  AdminClearResponse,
  AdminExportResponse,
  AdminExportType,
  AdminHealthMetric,
  AdminHealthResponse,
  AdminLoginResponse,
  AdminQuestionChangeLogItem,
  AdminQuestionItem,
  AdminQuestionListResponse,
  AdminUpdateClassRequest,
  AdminUpdateQuestionRequest,
  AdminUpdateQuestionResponse,
  AdminUpdateReportStatusResponse,
  EXPECTED_GROUP_COUNTS,
  GAME_MODES,
  isPracticeMode,
  isQuestionChangeField,
  isReportStatus,
  isWrongQuestionSource,
  getSessionModeLabel,
  PRACTICE_MODES,
  QUESTION_CHANGE_FIELD_LABELS,
  QUESTION_CHANGE_TYPE_LABELS,
  QuestionChangeField,
  QuestionFull,
  REPORT_STATUS_LABELS,
  ReportStatus,
  WRONG_QUESTION_SOURCE_LABELS,
} from '@shared/api.interface';
import { normalizeTextInput } from '@shared/text';
import { CsvRow, CsvTable, combineTables, tableToCsv } from './csv.util';
import { StatsService } from './stats.service';
import { formatDateTime, parseOptions, toIsoRequired } from './wenyan.helpers';

type StudyClassRow = typeof studyClass.$inferSelect;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class AdminService {
  constructor(
    @Inject(PG_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly statsService: StatsService,
  ) {}

  async requireAdmin(password: string | undefined): Promise<StudyClassRow> {
    const pwd = typeof password === 'string' ? password : '';
    if (!pwd) throw new ForbiddenException('请输入管理口令');
    const rows = await this.db
      .select()
      .from(studyClass)
      .where(eq(studyClass.adminPassword, pwd))
      .limit(1);
    if (rows.length === 0) throw new ForbiddenException('管理口令错误');
    return rows[0];
  }

  async login(password: string | undefined): Promise<AdminLoginResponse> {
    const cls = await this.requireAdmin(password);
    const [studentStat] = await this.db
      .select({ total: count() })
      .from(student)
      .where(eq(student.classId, cls.id));
    const [questionStat] = await this.db
      .select({ total: count() })
      .from(question)
      .where(eq(question.classId, cls.id));
    return {
      className: cls.name,
      classCode: cls.classCode,
      studentCount: Number(studentStat?.total ?? 0),
      questionCount: Number(questionStat?.total ?? 0),
    };
  }

  /**
   * 数据健康自检：把这四轮反复踩到的口径问题固化成"一屏可判定"的指标。
   * 全程只读，不改任何数据；有问题的指标同时汇总进 issues。
   */
  async getHealth(
    classId: string,
    expectedGroupCounts: readonly number[] = EXPECTED_GROUP_COUNTS,
  ): Promise<AdminHealthResponse> {
    const metrics: AdminHealthMetric[] = [];
    const issues: string[] = [];

    const [unfinished] = await this.db
      .select({ total: count() })
      .from(practiceSession)
      .where(
        and(
          eq(practiceSession.classId, classId),
          isNull(practiceSession.endTime),
          // R8-23（决策 222）：与主菜单续做卡同口径 —— 只认 PRACTICE_MODES（含第八轮的 work）。
          // 游戏局（timed / combo / match）不留断点，不能算进「未结束练习」天天报 warn。
          inArray(practiceSession.mode, [...PRACTICE_MODES]),
        ),
      );
    const unfinishedCount = Number(unfinished?.total ?? 0);
    metrics.push({
      key: 'unfinished_sessions',
      label: '未结束练习',
      value: `${unfinishedCount} 条`,
      expected: '0 条',
      status: unfinishedCount === 0 ? 'ok' : 'warn',
      hint: '学生正在做的练习会出现在这里（只算练习模式，游戏局单列）；开新练习时会自动收尾，长期不为 0 说明有练习卡在半截。',
    });
    if (unfinishedCount > 0) issues.push(`${unfinishedCount} 条练习未结束`);

    // R8-23 新增指标（只增不删，A11 的老键集不受影响）：游戏局未收尾单列，恒亮不进 issues
    const [unfinishedGame] = await this.db
      .select({ total: count() })
      .from(practiceSession)
      .where(
        and(
          eq(practiceSession.classId, classId),
          isNull(practiceSession.endTime),
          inArray(practiceSession.mode, [...GAME_MODES]),
        ),
      );
    const unfinishedGameCount = Number(unfinishedGame?.total ?? 0);
    metrics.push({
      key: 'unfinished_game_sessions',
      label: '未收尾游戏局',
      value: `${unfinishedGameCount} 条`,
      expected: '游戏局不留断点，开同模式新局时自动收尾',
      status: 'ok',
      hint: '游戏局不留断点，开同模式新局时自动收尾',
    });

    const [zeroAnswered] = await this.db
      .select({ total: count() })
      .from(practiceSession)
      .where(
        and(
          eq(practiceSession.classId, classId),
          sql`not exists (select 1 from answer_detail where answer_detail.session_id = ${practiceSession.id})`,
        ),
      );
    const zeroAnsweredCount = Number(zeroAnswered?.total ?? 0);
    metrics.push({
      key: 'zero_answered_sessions',
      label: '零作答记录',
      value: `${zeroAnsweredCount} 条`,
      expected: '允许存在，界面显示「未完成」且不隐藏',
      status: 'ok',
      hint: '开练习后一题没答就离开会留下这类记录，属于正常数据，不要当成脏数据清掉。',
    });

    const duplicateRows = await this.db
      .select({ nickname: student.nickname, total: count() })
      .from(student)
      .where(eq(student.classId, classId))
      .groupBy(student.nickname)
      .having(sql`count(*) > 1`);
    metrics.push({
      key: 'duplicate_nicknames',
      label: '重名学生',
      value: duplicateRows.length === 0 ? '0 组' : `${duplicateRows.length} 组`,
      expected: '0 组',
      status: duplicateRows.length === 0 ? 'ok' : 'error',
      hint:
        duplicateRows.length === 0
          ? '昵称在班级内唯一。'
          : `重名：${duplicateRows.map((row) => row.nickname).join('、')}（同一昵称会共用一条学生记录，注意是否有人冒用）`,
    });
    if (duplicateRows.length > 0) {
      issues.push(`重名学生 ${duplicateRows.length} 组：${duplicateRows.map((row) => row.nickname).join('、')}`);
    }

    const groupRows = await this.db
      .select({ groupNo: question.groupNo, total: count() })
      .from(question)
      .where(eq(question.classId, classId))
      .groupBy(question.groupNo)
      .orderBy(asc(question.groupNo));
    const actualCounts = groupRows.map((row) => Number(row.total));
    const totalQuestions = actualCounts.reduce((sum, value) => sum + value, 0);
    const expectedTotal = expectedGroupCounts.reduce((sum, value) => sum + value, 0);
    const countsMatch =
      actualCounts.length === expectedGroupCounts.length &&
      actualCounts.every((value, index) => value === expectedGroupCounts[index]);
    metrics.push({
      key: 'question_counts',
      label: '题量口径',
      value: `合计 ${totalQuestions} 题（${actualCounts.join('·')}）`,
      expected: `合计 ${expectedTotal} 题（${expectedGroupCounts.join('·')}）`,
      status: countsMatch ? 'ok' : 'error',
      hint: '六组题量是固定口径，任何补题/删题都应同步更新这里与 seed 文件。',
    });
    if (!countsMatch) {
      issues.push(`题量口径不一致：实际 ${actualCounts.join('·')}，期望 ${expectedGroupCounts.join('·')}`);
    }

    const [orphanWrong] = await this.db
      .select({ total: count() })
      .from(wrongQuestion)
      .leftJoin(question, eq(question.id, wrongQuestion.questionId))
      .where(and(eq(wrongQuestion.classId, classId), isNull(question.id)));
    const orphanWrongCount = Number(orphanWrong?.total ?? 0);
    metrics.push({
      key: 'orphan_wrong_questions',
      label: '错题孤儿行',
      value: `${orphanWrongCount} 条`,
      expected: '0 条',
      status: orphanWrongCount === 0 ? 'ok' : 'error',
      hint: '错题指向的题目在题库里已不存在（改题号/删题会留下这类行），会让人"错题数对不上"。',
    });
    if (orphanWrongCount > 0) issues.push(`${orphanWrongCount} 条错题指向不存在的题目`);

    const [orphanAnswer] = await this.db
      .select({ total: count() })
      .from(answerDetail)
      .leftJoin(practiceSession, eq(practiceSession.id, answerDetail.sessionId))
      .where(and(eq(answerDetail.classId, classId), isNull(practiceSession.id)));
    const orphanAnswerCount = Number(orphanAnswer?.total ?? 0);
    metrics.push({
      key: 'orphan_answers',
      label: '作答孤儿行',
      value: `${orphanAnswerCount} 条`,
      expected: '0 条',
      status: orphanAnswerCount === 0 ? 'ok' : 'error',
      hint: '作答明细找不到所属练习（练习被误删会这样），会导致排行榜题量比记录页多。',
    });
    if (orphanAnswerCount > 0) issues.push(`${orphanAnswerCount} 条作答找不到所属练习`);

    // R5-2：错题来源自检。
    // "缺口"只统计第一条来源行产生之后的错题 —— 第五轮上线前的老错题本来就没有来源，
    // 拿它们当异常会天天报假警；用 min(created_at) 当隐含分界线，口径才是可执行的。
    const sourceRows = await this.db
      .select({ mode: wrongSource.mode, total: count() })
      .from(wrongSource)
      .where(eq(wrongSource.classId, classId))
      .groupBy(wrongSource.mode);
    const sourceTotal = sourceRows.reduce((sum, row) => sum + Number(row.total), 0);
    const sourceSummary = sourceRows
      .map((row) => `${row.mode} ${Number(row.total)}`)
      .join(' / ');
    const [firstSource] = await this.db
      .select({ at: sql<Date | null>`min(${wrongSource.createdAt})` })
      .from(wrongSource)
      .where(eq(wrongSource.classId, classId));
    const firstSourceAt = firstSource?.at ?? null;

    let sourceGap = 0;
    if (firstSourceAt) {
      const [gapRow] = await this.db
        .select({ total: count() })
        .from(wrongQuestion)
        .leftJoin(
          wrongSource,
          and(
            eq(wrongSource.studentId, wrongQuestion.studentId),
            eq(wrongSource.questionId, wrongQuestion.questionId),
          ),
        )
        .where(
          and(
            eq(wrongQuestion.classId, classId),
            eq(wrongQuestion.source, 'normal'),
            gt(wrongQuestion.wrongCount, 0),
            gt(wrongQuestion.lastWrongAt, firstSourceAt),
            isNull(wrongSource.id),
          ),
        );
      sourceGap = Number(gapRow?.total ?? 0);
    }

    metrics.push({
      key: 'wrong_source_rows',
      label: '错题来源行',
      value: sourceTotal === 0 ? '0 条（还没人答错）' : `${sourceTotal} 条（${sourceSummary}）`,
      expected: '随答错增长，一行 = 一人 × 一题 × 一模式',
      status: 'ok',
      hint: '来源只用于错题卡片上那行小字，不参与排序与正确率；只增不减，答对不清除。',
    });
    metrics.push({
      key: 'wrong_source_gap',
      label: '来源缺失',
      value: firstSourceAt ? `${sourceGap} 条` : '尚无来源行，暂不判定',
      expected: '0 条（上线前的老错题不计）',
      status: !firstSourceAt || sourceGap === 0 ? 'ok' : 'warn',
      hint: firstSourceAt
        ? `只统计 ${new Date(firstSourceAt).toLocaleString('zh-CN')} 之后答错的题：漏写来源说明答错分支的 upsert 没执行。`
        : '第一条来源行出现后开始判定。',
    });
    if (sourceGap > 0) issues.push(`${sourceGap} 条错题缺少来源行（答错分支可能没写 wrong_source）`);

    const logRows = await this.db
      .select({ changeType: questionChangeLog.changeType, total: count() })
      .from(questionChangeLog)
      .where(eq(questionChangeLog.classId, classId))
      .groupBy(questionChangeLog.changeType);
    const logSummary = logRows
      .map((row) => `${row.changeType} ${Number(row.total)}`)
      .join(' / ');
    const logTotal = logRows.reduce((sum, row) => sum + Number(row.total), 0);
    metrics.push({
      key: 'question_change_logs',
      label: '改题留痕',
      value: logTotal === 0 ? '0 条' : `${logTotal} 条（${logSummary}）`,
      expected: '与题库改动次数一致（补题=create，改题=update）',
      status: 'ok',
      hint: '留痕表只增不删；改题没留痕会让"题目为什么变了"无法追溯。',
    });

    return {
      generatedAt: new Date().toISOString(),
      metrics,
      issues,
    };
  }

  async deleteUser(classId: string, studentId: string): Promise<{ deleted: boolean }> {    return this.db.transaction(async (tx) => {
      const targets = await tx
        .select({ id: student.id })
        .from(student)
        .where(and(eq(student.id, studentId), eq(student.classId, classId)))
        .limit(1);
      if (targets.length === 0) throw new NotFoundException('用户不存在');

      await tx
        .delete(answerDetail)
        .where(and(eq(answerDetail.studentId, studentId), eq(answerDetail.classId, classId)));
      await tx
        .delete(wrongQuestion)
        .where(and(eq(wrongQuestion.studentId, studentId), eq(wrongQuestion.classId, classId)));
      await tx
        .delete(questionReport)
        .where(and(eq(questionReport.studentId, studentId), eq(questionReport.classId, classId)));
      await tx
        .delete(practiceSession)
        .where(and(eq(practiceSession.studentId, studentId), eq(practiceSession.classId, classId)));
      // R8-20（决策 219）：R7 的两张宠物表当时漏在这笔删除事务之外，删用户会留下孤儿宠物与学分流水
      await tx
        .delete(pet)
        .where(and(eq(pet.studentId, studentId), eq(pet.classId, classId)));
      await tx
        .delete(creditLedger)
        .where(and(eq(creditLedger.studentId, studentId), eq(creditLedger.classId, classId)));
      await tx
        .delete(student)
        .where(and(eq(student.id, studentId), eq(student.classId, classId)));
      return { deleted: true };
    });
  }

  async deleteSession(classId: string, sessionId: string): Promise<{ deleted: boolean }> {
    return this.db.transaction(async (tx) => {
      const sessionRows = await tx
        .select()
        .from(practiceSession)
        .where(and(eq(practiceSession.id, sessionId), eq(practiceSession.classId, classId)))
        .limit(1);
      if (sessionRows.length === 0) throw new NotFoundException('练习记录不存在');
      const session = sessionRows[0];

      await tx.delete(answerDetail).where(eq(answerDetail.sessionId, session.id));
      await tx.delete(practiceSession).where(eq(practiceSession.id, session.id));

      // 删除练习记录后，用剩余作答明细重算该用户的错题本计数；已无错误作答的题目移出错题本
      await tx.execute(sql`
        UPDATE wrong_question w
        SET wrong_count = agg.wrong_count,
            correct_count = agg.correct_count,
            last_wrong_at = agg.last_wrong_at,
            _updated_at = CURRENT_TIMESTAMP
        FROM (
          SELECT a.question_id,
                 count(*) FILTER (WHERE a.is_correct = false)::int AS wrong_count,
                 count(*) FILTER (WHERE a.is_correct = true)::int AS correct_count,
                 max(a.answered_at) FILTER (WHERE a.is_correct = false) AS last_wrong_at
          FROM answer_detail a
          WHERE a.student_id = ${session.studentId}
          GROUP BY a.question_id
        ) agg
        WHERE w.student_id = ${session.studentId} AND w.question_id = agg.question_id
      `);
      await tx.execute(sql`
        DELETE FROM wrong_question w
        WHERE w.student_id = ${session.studentId}
          AND NOT EXISTS (
            SELECT 1 FROM answer_detail a
            WHERE a.student_id = ${session.studentId}
              AND a.question_id = w.question_id
              AND a.is_correct = false
          )
      `);
      return { deleted: true };
    });
  }

  async listQuestions(
    classId: string,
    keyword?: string,
    groupNoRaw?: string,
    pageRaw?: string,
    pageSizeRaw?: string,
  ): Promise<AdminQuestionListResponse> {
    const page = Math.max(1, Math.floor(Number(pageRaw) || 1));
    const pageSize = Math.min(100, Math.max(1, Math.floor(Number(pageSizeRaw) || 20)));
    const kw = String(keyword ?? '').trim();
    const conditions = [eq(question.classId, classId)];
    if (kw) {
      const kwNum = Number(kw);
      const keywordCondition = Number.isInteger(kwNum)
        ? or(
            ilike(question.stem, `%${kw}%`),
            ilike(question.word, `%${kw}%`),
            eq(question.id, kwNum),
          )
        : or(ilike(question.stem, `%${kw}%`), ilike(question.word, `%${kw}%`));
      if (keywordCondition) conditions.push(keywordCondition);
    }
    if (groupNoRaw) {
      const groupNo = Number(groupNoRaw);
      if (Number.isInteger(groupNo)) conditions.push(eq(question.groupNo, groupNo));
    }
    const where = and(...conditions);
    const [totalRow] = await this.db
      .select({ total: count() })
      .from(question)
      .where(where);
    const rows = await this.db
      .select()
      .from(question)
      .where(where)
      .orderBy(asc(question.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    let changeLogCounts = new Map<number, number>();
    if (rows.length > 0) {
      const logCountRows = await this.db
        .select({ questionId: questionChangeLog.questionId, total: count() })
        .from(questionChangeLog)
        .where(
          and(
            eq(questionChangeLog.classId, classId),
            inArray(questionChangeLog.questionId, rows.map((row) => row.id)),
          ),
        )
        .groupBy(questionChangeLog.questionId);
      changeLogCounts = new Map(
        logCountRows.map((row) => [row.questionId, Number(row.total)]),
      );
    }
    const items: AdminQuestionItem[] = rows.map((row) => ({
      ...this.toQuestionFull(row),
      changeLogCount: changeLogCounts.get(row.id) ?? 0,
    }));
    return {
      items,
      total: Number(totalRow?.total ?? 0),
      page,
      pageSize,
    };
  }

  private toQuestionFull(row: typeof question.$inferSelect): QuestionFull {
    return {
      id: row.id,
      word: row.word,
      groupNo: row.groupNo,
      stem: row.stem,
      options: parseOptions(row.options),
      optionCount: row.optionCount,
      answer: row.answer,
      explain: row.explain,
      type: row.type,
      patched: row.patched,
    };
  }

  async updateQuestion(
    classId: string,
    questionId: number,
    body: AdminUpdateQuestionRequest,
  ): Promise<AdminUpdateQuestionResponse> {
    const id = Number(questionId);
    if (!Number.isInteger(id) || id <= 0) throw new BadRequestException('题目参数不正确');
    const rows = await this.db
      .select()
      .from(question)
      .where(and(eq(question.id, id), eq(question.classId, classId)))
      .limit(1);
    if (rows.length === 0) throw new NotFoundException('题目不存在');
    const current = rows[0];
    const reason = String(body?.reason ?? '').trim();
    if (!reason) throw new BadRequestException('请填写修改原因');
    if (reason.length > 500) throw new BadRequestException('修改原因最多 500 个字符');

    const beforeOptions = parseOptions(current.options);
    let nextOptions = beforeOptions;
    if (body.options !== undefined) {
      if (!Array.isArray(body.options)) throw new BadRequestException('选项必须是数组');
      nextOptions = body.options.map((item: string) => String(item ?? '').trim());
      if (nextOptions.length < 2 || nextOptions.length > 6) {
        throw new BadRequestException('选项数量必须在 2~6 个之间');
      }
      if (nextOptions.some((item: string) => item.length === 0)) {
        throw new BadRequestException('选项内容不能为空');
      }
      const uniqueOptions = new Set(nextOptions);
      if (uniqueOptions.size !== nextOptions.length) {
        throw new BadRequestException('选项内容不能重复');
      }
    }

    let nextStem = current.stem;
    if (body.stem !== undefined) {
      nextStem = String(body.stem).trim();
      if (!nextStem) throw new BadRequestException('题干不能为空');
    }
    let nextExplain = current.explain;
    if (body.explain !== undefined) {
      nextExplain = String(body.explain).trim();
      if (!nextExplain) throw new BadRequestException('解析不能为空');
    }
    let nextAnswer = current.answer;
    if (body.answer !== undefined) {
      nextAnswer = String(body.answer).trim();
    }
    if (!nextOptions.includes(nextAnswer)) {
      throw new BadRequestException('正确答案必须等于选项中的某一项');
    }

    const changedFields: QuestionChangeField[] = [];
    if (nextStem !== current.stem) changedFields.push('stem');
    if (
      nextOptions.length !== beforeOptions.length ||
      nextOptions.some((option, index) => option !== beforeOptions[index])
    ) {
      changedFields.push('options');
    }
    if (nextAnswer !== current.answer) changedFields.push('answer');
    if (nextExplain !== current.explain) changedFields.push('explain');

    if (changedFields.length === 0) {
      return {
        id: current.id,
        changed: false,
        changedFields: [],
        message: '内容未变化',
        question: this.toQuestionFull(current),
      };
    }

    const now = new Date();
    const updated = await this.db.transaction(async (tx) => {
      const updatedRows = await tx
        .update(question)
        .set({
          stem: nextStem,
          options: nextOptions,
          optionCount: nextOptions.length,
          answer: nextAnswer,
          explain: nextExplain,
          patched: true,
          updatedAt: now,
        })
        .where(and(eq(question.id, id), eq(question.classId, classId)))
        .returning();
      if (updatedRows.length === 0) throw new NotFoundException('题目不存在');
      await tx.insert(questionChangeLog).values({
        classId,
        questionId: current.id,
        questionNo: current.id,
        groupNo: current.groupNo,
        word: current.word,
        changeType: 'update',
        beforeStem: current.stem,
        beforeOptions,
        beforeAnswer: current.answer,
        beforeExplain: current.explain,
        afterStem: nextStem,
        afterOptions: nextOptions,
        afterAnswer: nextAnswer,
        afterExplain: nextExplain,
        changedFields,
        reason,
        operatorName: '管理端',
      });
      return updatedRows[0];
    });
    return {
      id: updated.id,
      changed: true,
      changedFields,
      message: '题目已保存，下一次答题立即生效',
      question: this.toQuestionFull(updated),
    };
  }

  async listQuestionChangeLogs(
    classId: string,
    questionId: number,
  ): Promise<AdminQuestionChangeLogItem[]> {
    const id = Number(questionId);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestException('题目参数不正确');
    }
    const rows = await this.db
      .select()
      .from(questionChangeLog)
      .where(
        and(
          eq(questionChangeLog.classId, classId),
          eq(questionChangeLog.questionId, id),
        ),
      )
      .orderBy(desc(questionChangeLog.createdAt), desc(questionChangeLog.id))
      .limit(200);
    return rows.map((row) => ({
      id: row.id,
      questionId: row.questionId,
      questionNo: row.questionNo,
      groupNo: row.groupNo,
      word: row.word,
      changeType: row.changeType === 'create' ? 'create' : 'update',
      beforeStem: row.beforeStem,
      beforeOptions:
        row.beforeOptions === null ? null : parseOptions(row.beforeOptions),
      beforeAnswer: row.beforeAnswer,
      beforeExplain: row.beforeExplain,
      afterStem: row.afterStem,
      afterOptions: parseOptions(row.afterOptions),
      afterAnswer: row.afterAnswer,
      afterExplain: row.afterExplain,
      changedFields: row.changedFields.filter(isQuestionChangeField),
      reason: row.reason,
      operatorName: row.operatorName,
      createdAt: toIsoRequired(row.createdAt),
    }));
  }

  async updateReportStatus(
    classId: string,
    reportId: string,
    body: { status?: string },
  ): Promise<AdminUpdateReportStatusResponse> {
    const id = String(reportId ?? '').trim();
    if (!UUID_RE.test(id)) {
      throw new BadRequestException('报错记录参数不正确');
    }
    const statusRaw = String(body?.status ?? '');
    if (!isReportStatus(statusRaw)) {
      throw new BadRequestException('报错状态不正确');
    }
    const status: ReportStatus = statusRaw;
    const updated = await this.db
      .update(questionReport)
      .set({ status, updatedAt: new Date() })
      .where(
        and(eq(questionReport.id, id), eq(questionReport.classId, classId)),
      )
      .returning({ id: questionReport.id, status: questionReport.status });
    if (updated.length === 0) throw new NotFoundException('报错记录不存在');
    return {
      id: updated[0].id,
      status: isReportStatus(updated[0].status) ? updated[0].status : status,
    };
  }

  async updateClass(
    cls: StudyClassRow,
    body: AdminUpdateClassRequest,
  ): Promise<{ className: string; classCode: string }> {
    const patch: Partial<typeof studyClass.$inferInsert> = { updatedAt: new Date() };
    if (body.classCode !== undefined) {
      const code = normalizeTextInput(body.classCode);
      if (!code) throw new BadRequestException('班级码不能为空');
      if (code.length > 32) throw new BadRequestException('班级码最多 32 个字符');
      const duplicate = await this.db
        .select({ id: studyClass.id })
        .from(studyClass)
        .where(and(eq(studyClass.classCode, code), ne(studyClass.id, cls.id)))
        .limit(1);
      if (duplicate.length > 0) throw new ConflictException('该班级码已被占用');
      patch.classCode = code;
    }
    if (body.adminPassword !== undefined) {
      const pwd = String(body.adminPassword).trim();
      if (pwd.length < 4) throw new BadRequestException('管理口令至少 4 位');
      if (pwd.length > 64) throw new BadRequestException('管理口令最多 64 位');
      patch.adminPassword = pwd;
    }
    const updated = await this.db
      .update(studyClass)
      .set(patch)
      .where(eq(studyClass.id, cls.id))
      .returning();
    if (updated.length === 0) throw new NotFoundException('班级不存在');
    return { className: updated[0].name, classCode: updated[0].classCode };
  }

  private timestampSuffix(): string {
    const now = new Date();
    const pad = (n: number): string => String(n).padStart(2, '0');
    return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  }

  private async buildExportTable(
    classId: string,
    type: Exclude<AdminExportType, 'all'>,
  ): Promise<CsvTable> {
    if (type === 'users') {
      const users = await this.statsService.getAdminUsers(classId);
      return {
        headers: ['昵称', '首次进入时间', '最后活跃时间', '累计作答数', '答对数', '正确率(%)'],
        rows: users.map((u) => [
          u.nickname,
          formatDateTime(u.firstSeenAt),
          formatDateTime(u.lastActiveAt),
          u.totalAnswered,
          u.correctCount,
          u.accuracy,
        ]),
      };
    }
    if (type === 'sessions') {
      const sessions = await this.statsService.getAdminSessions(classId);
      return {
        headers: [
          '练习ID', '昵称', '模式', '范围', '计划题量', '实际作答', '答对数量',
          '正确率(%)', '开始时间', '结束时间', '耗时(秒)',
        ],
        rows: sessions.map((s) => [
          s.id,
          s.nickname,
          getSessionModeLabel(s.mode),
          s.scopeText,
          s.plannedCount,
          s.totalAnswered,
          s.correctCount,
          s.accuracy,
          formatDateTime(s.startTime),
          formatDateTime(s.endTime),
          s.durationSeconds ?? '',
        ]),
      };
    }
    if (type === 'answers') {
      const rows = await this.db
        .select({
          id: answerDetail.id,
          sessionId: answerDetail.sessionId,
          nickname: student.nickname,
          questionId: answerDetail.questionId,
          word: question.word,
          stem: question.stem,
          selectedOption: answerDetail.selectedOption,
          isCorrect: answerDetail.isCorrect,
          answeredAt: answerDetail.answeredAt,
        })
        .from(answerDetail)
        .innerJoin(student, eq(student.id, answerDetail.studentId))
        .innerJoin(question, eq(question.id, answerDetail.questionId))
        .where(eq(answerDetail.classId, classId))
        .orderBy(desc(answerDetail.answeredAt))
        .limit(5000);
      return {
        headers: ['明细ID', '练习ID', '昵称', '题目ID', '实词', '题干', '所选选项', '是否正确', '作答时间'],
        rows: rows.map((r) => [
          r.id,
          r.sessionId,
          r.nickname,
          r.questionId,
          r.word,
          r.stem,
          r.selectedOption,
          r.isCorrect ? '正确' : '错误',
          formatDateTime(r.answeredAt),
        ]),
      };
    }
    if (type === 'wrong_questions') {
      const rows = await this.db
        .select({
          nickname: student.nickname,
          questionId: wrongQuestion.questionId,
          word: question.word,
          stem: question.stem,
          wrongCount: wrongQuestion.wrongCount,
          correctCount: wrongQuestion.correctCount,
          lastWrongAt: wrongQuestion.lastWrongAt,
          source: wrongQuestion.source,
        })
        .from(wrongQuestion)
        .innerJoin(student, eq(student.id, wrongQuestion.studentId))
        .innerJoin(question, eq(question.id, wrongQuestion.questionId))
        .where(eq(wrongQuestion.classId, classId))
        .orderBy(desc(wrongQuestion.wrongCount), desc(wrongQuestion.lastWrongAt))
        .limit(5000);
      return {
        headers: ['昵称', '题目ID', '实词', '题干', '累计答错次数', '累计答对次数', '最近答错时间', '来源'],
        rows: rows.map((r) => [
          r.nickname,
          r.questionId,
          r.word,
          r.stem,
          r.wrongCount,
          r.correctCount,
          formatDateTime(r.lastWrongAt),
          WRONG_QUESTION_SOURCE_LABELS[isWrongQuestionSource(r.source) ? r.source : 'normal'],
        ]),
      };
    }
    if (type === 'question_reports') {
      const reports = await this.statsService.getAdminReports(classId);
      const rows: CsvRow[] = [];
      for (const item of reports) {
        for (const report of item.reports) {
          rows.push([
            item.questionId,
            item.word,
            item.stem,
            item.reportPeople,
            report.nickname,
            report.note,
            REPORT_STATUS_LABELS[report.status],
            formatDateTime(report.reportedAt),
          ]);
        }
      }
      return {
        headers: ['题目ID', '实词', '题干', '标记人数', '标记人', '备注', '状态', '最近标记时间'],
        rows,
      };
    }
    if (type === 'questions') {
      const rows = await this.db
        .select()
        .from(question)
        .where(eq(question.classId, classId))
        .orderBy(asc(question.id))
        .limit(1000);
      return {
        headers: ['题目ID', '分组', '实词', '选项数', '题干', '选项', '正确答案', '解析', '被标记'],
        rows: rows.map((q) => [
          q.id,
          q.groupNo,
          q.word,
          q.optionCount,
          q.stem,
          parseOptions(q.options).join(' | '),
          q.answer,
          q.explain,
          q.patched ? '是' : '否',
        ]),
      };
    }
    if (type === 'question_change_logs') {
      const rows = await this.db
        .select()
        .from(questionChangeLog)
        .where(eq(questionChangeLog.classId, classId))
        .orderBy(desc(questionChangeLog.createdAt), desc(questionChangeLog.id))
        .limit(5000);
      return {
        headers: [
          '日志ID', '题目ID', '题号', '分组', '实词', '变更类型',
          '改动前题干', '改动前选项', '改动前答案', '改动前解析',
          '改动后题干', '改动后选项', '改动后答案', '改动后解析',
          '变动字段', '原因', '操作人', '修改时间',
        ],
        rows: rows.map((r) => [
          r.id,
          r.questionId,
          r.questionNo,
          r.groupNo,
          r.word,
          QUESTION_CHANGE_TYPE_LABELS[
            r.changeType === 'create' ? 'create' : 'update'
          ],
          r.beforeStem ?? '',
          r.beforeOptions === null ? '' : parseOptions(r.beforeOptions).join(' | '),
          r.beforeAnswer ?? '',
          r.beforeExplain ?? '',
          r.afterStem,
          parseOptions(r.afterOptions).join(' | '),
          r.afterAnswer,
          r.afterExplain,
          r.changedFields
            .filter(isQuestionChangeField)
            .map((field) => QUESTION_CHANGE_FIELD_LABELS[field])
            .join('、'),
          r.reason,
          r.operatorName,
          formatDateTime(r.createdAt),
        ]),
      };
    }
    // class_wrong
    const wrongs = await this.statsService.getClassWrongForClass(classId);
    return {
      headers: ['题目ID', '实词', '题干', '错误人数', '错误次数'],
      rows: wrongs.map((w) => [w.questionId, w.word, w.stem, w.wrongPeople, w.wrongTimes]),
    };
  }

  async exportData(
    cls: StudyClassRow,
    type: AdminExportType,
  ): Promise<AdminExportResponse> {
    const suffix = this.timestampSuffix();
    if (type === 'all') {
      // 清空门禁使用“全部数据”导出：一次拿到用户、练习、明细、错题、标记，导出成功后才写记录
      const tables: CsvTable[] = [];
      const types: Exclude<AdminExportType, 'all'>[] = [
        'users',
        'sessions',
        'answers',
        'wrong_questions',
        'question_reports',
      ];
      for (const itemType of types) {
        const table = await this.buildExportTable(cls.id, itemType);
        tables.push({ ...table, title: `【${ADMIN_EXPORT_LABELS[itemType]}】` });
      }
      const combined = combineTables(tables);
      const rowCount = tables.reduce((sum, table) => sum + table.rows.length, 0);
      const inserted = await this.db
        .insert(adminExportLog)
        .values({ classId: cls.id, kind: 'all', rowCount })
        .returning();
      return {
        exportId: inserted[0].id,
        filename: `文言实词_全部数据_${suffix}.csv`,
        rowCount,
        csv: combined,
      };
    }
    const table = await this.buildExportTable(cls.id, type);
    return {
      exportId: null,
      filename: `文言实词_${ADMIN_EXPORT_LABELS[type]}_${suffix}.csv`,
      rowCount: table.rows.length,
      csv: tableToCsv(table),
    };
  }

  async clearPracticeData(
    cls: StudyClassRow,
    exportId: string,
  ): Promise<AdminClearResponse> {
    const id = String(exportId ?? '').trim();
    if (!id) {
      throw new BadRequestException('请先成功导出全部数据 CSV，再执行清空');
    }
    const cutoff = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const logRows = await this.db
      .select()
      .from(adminExportLog)
      .where(
        and(
          eq(adminExportLog.id, id),
          eq(adminExportLog.classId, cls.id),
          eq(adminExportLog.kind, 'all'),
          isNull(adminExportLog.usedAt),
          gt(adminExportLog.createdAt, cutoff),
        ),
      )
      .limit(1);
    // 只有 2 小时内成功导出过“全部数据”且导出记录未被使用，才允许清空；避免误点造成数据不可恢复
    if (logRows.length === 0) {
      throw new BadRequestException('清空前必须先成功导出一次全部数据 CSV');
    }

    return this.db.transaction(async (tx) => {
      const deletedAnswers = await tx
        .delete(answerDetail)
        .where(eq(answerDetail.classId, cls.id))
        .returning({ id: answerDetail.id });
      const deletedWrong = await tx
        .delete(wrongQuestion)
        .where(eq(wrongQuestion.classId, cls.id))
        .returning({ id: wrongQuestion.id });
      const deletedReports = await tx
        .delete(questionReport)
        .where(eq(questionReport.classId, cls.id))
        .returning({ id: questionReport.id });
      const deletedSessions = await tx
        .delete(practiceSession)
        .where(eq(practiceSession.classId, cls.id))
        .returning({ id: practiceSession.id });
      // 清空后把导出记录标记为已使用，防止同一份导出被重复用于多次清空
      await tx
        .update(adminExportLog)
        .set({ usedAt: new Date(), updatedAt: new Date() })
        .where(eq(adminExportLog.id, id));
      return {
        deletedSessions: deletedSessions.length,
        deletedAnswers: deletedAnswers.length,
        deletedWrongQuestions: deletedWrong.length,
        deletedReports: deletedReports.length,
      };
    });
  }
}
