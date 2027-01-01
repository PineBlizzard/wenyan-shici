import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PG_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { eq, sql } from 'drizzle-orm';
import { question, questionGroup, student, studyClass } from '@server/database/schema';
import {
  EnterClassRequest,
  EnterClassResponse,
  GroupSummary,
  WORD_GROUPS,
} from '@shared/api.interface';
import { validateClassCode, validateNickname } from '@shared/text';
import { toIsoRequired } from './wenyan.helpers';

@Injectable()
export class ClassService {
  constructor(@Inject(PG_DATABASE) private readonly db: PostgresJsDatabase) {}

  async enterClass(body: EnterClassRequest): Promise<EnterClassResponse> {
    const codeResult = validateClassCode(body?.classCode);
    if (!codeResult.ok) throw new BadRequestException(codeResult.message);
    const nickResult = validateNickname(body?.nickname);
    if (!nickResult.ok) throw new BadRequestException(nickResult.message);
    const classCode = codeResult.value;
    const nickname = nickResult.value;

    const classRows = await this.db
      .select()
      .from(studyClass)
      .where(eq(studyClass.classCode, classCode))
      .limit(1);
    if (classRows.length === 0) {
      throw new NotFoundException('班级码不存在，请检查后重试');
    }
    const cls = classRows[0];

    // 同一班级内昵称相同即视为同一个人：以 (class_id, nickname) 唯一键 upsert，换设备也能续上原记录
    const now = new Date();
    const studentRows = await this.db
      .insert(student)
      .values({ classId: cls.id, nickname, firstSeenAt: now, lastActiveAt: now })
      .onConflictDoUpdate({
        target: [student.classId, student.nickname],
        set: { lastActiveAt: now, updatedAt: now },
      })
      .returning();
    const stu = studentRows[0];

    return {
      studentId: stu.id,
      nickname: stu.nickname,
      classId: cls.id,
      className: cls.name,
      classCode: cls.classCode,
      firstSeenAt: toIsoRequired(stu.firstSeenAt),
      lastActiveAt: toIsoRequired(stu.lastActiveAt),
    };
  }

  async getGroups(): Promise<GroupSummary[]> {
    const clsRows = await this.db.select().from(studyClass).limit(1);
    if (clsRows.length === 0) {
      throw new NotFoundException('班级尚未初始化');
    }
    const cls = clsRows[0];
    const countRows = await this.db
      .select({ groupNo: question.groupNo, total: sql<number>`count(*)::int` })
      .from(question)
      .where(eq(question.classId, cls.id))
      .groupBy(question.groupNo);
    const countMap = new Map<number, number>();
    for (const row of countRows) countMap.set(row.groupNo, Number(row.total));

    const groupRows = await this.db
      .select()
      .from(questionGroup)
      .where(eq(questionGroup.classId, cls.id));
    const dbGroupMap = new Map<number, typeof questionGroup.$inferSelect>();
    for (const g of groupRows) dbGroupMap.set(g.groupNo, g);

    return WORD_GROUPS.map((def) => {
      const dbGroup = dbGroupMap.get(def.groupNo);
      const name = dbGroup?.name ?? def.name;
      const wordRange = dbGroup?.wordRange ?? def.wordRange;
      return {
        groupNo: def.groupNo,
        name,
        wordRange,
        title: `${name} ${wordRange}`,
        words: def.words,
        questionCount: countMap.get(def.groupNo) ?? 0,
      };
    });
  }
}
