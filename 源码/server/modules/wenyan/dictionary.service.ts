import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PG_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, asc, eq, sql } from 'drizzle-orm';
import { answerDetail, question, studyClass } from '@server/database/schema';
import {
  DictionarySense,
  DictionaryWordDetail,
  DictionaryWordGroup,
  DictionaryWordListResponse,
  DictionaryWordSummary,
  MasteryGroupNode,
  MasteryMapResponse,
  MasteryWordNode,
  QuestionFull,
  SenseMasteryItem,
  SenseMasteryResponse,
  WORD_GROUPS,
} from '@shared/api.interface';
import { findStudentOrThrow, parseOptions } from './wenyan.helpers';

interface WordStat {
  senseCount: number;
  questionCount: number;
}

@Injectable()
export class DictionaryService {
  constructor(@Inject(PG_DATABASE) private readonly db: PostgresJsDatabase) {}

  private async requireClassId(): Promise<string> {
    const rows = await this.db
      .select({ id: studyClass.id })
      .from(studyClass)
      .limit(1);
    if (rows.length === 0) {
      throw new NotFoundException('班级尚未初始化');
    }
    return rows[0].id;
  }

  async getWordList(): Promise<DictionaryWordListResponse> {
    const classId = await this.requireClassId();
    const rows = await this.db
      .select({
        groupNo: question.groupNo,
        word: question.word,
        senseCount: sql<number>`count(distinct ${question.answer})::int`,
        questionCount: sql<number>`count(*)::int`,
      })
      .from(question)
      .where(eq(question.classId, classId))
      .groupBy(question.groupNo, question.word);

    const statMap = new Map<string, WordStat>();
    for (const row of rows) {
      statMap.set(`${row.groupNo}:${row.word}`, {
        senseCount: Number(row.senseCount),
        questionCount: Number(row.questionCount),
      });
    }

    const groups: DictionaryWordGroup[] = WORD_GROUPS.map((def) => {
      const words: DictionaryWordSummary[] = def.words.map((word: string) => {
        const stat = statMap.get(`${def.groupNo}:${word}`);
        return {
          word,
          groupNo: def.groupNo,
          groupName: def.name,
          wordRange: def.wordRange,
          senseCount: stat?.senseCount ?? 0,
          questionCount: stat?.questionCount ?? 0,
        };
      });
      return {
        groupNo: def.groupNo,
        name: def.name,
        wordRange: def.wordRange,
        words,
        wordCount: words.length,
        questionCount: words.reduce(
          (sum: number, item: DictionaryWordSummary) => sum + item.questionCount,
          0,
        ),
      };
    });

    return {
      groups,
      totalWords: groups.reduce(
        (sum: number, group: DictionaryWordGroup) => sum + group.wordCount,
        0,
      ),
      totalQuestions: groups.reduce(
        (sum: number, group: DictionaryWordGroup) => sum + group.questionCount,
        0,
      ),
    };
  }

  async getWordDetail(rawWord: string): Promise<DictionaryWordDetail> {
    const word = String(rawWord ?? '').trim();
    if (!word) {
      throw new NotFoundException('该字不在本题库 120 实词内');
    }
    const groupDef = WORD_GROUPS.find((group) => group.words.includes(word));
    if (!groupDef) {
      throw new NotFoundException('该字不在本题库 120 实词内');
    }

    const classId = await this.requireClassId();
    const rows = await this.db
      .select()
      .from(question)
      .where(and(eq(question.classId, classId), eq(question.word, word)))
      .orderBy(asc(question.id));
    if (rows.length === 0) {
      throw new NotFoundException('该实词暂无题目');
    }

    const senseMap = new Map<string, DictionarySense>();
    for (const row of rows) {
      const answer = row.answer.trim();
      const fullQuestion: QuestionFull = {
        id: row.id,
        word: row.word,
        groupNo: row.groupNo,
        stem: row.stem,
        options: parseOptions(row.options),
        optionCount: row.optionCount,
        answer,
        explain: row.explain,
        type: row.type,
        patched: row.patched,
      };
      const existing = senseMap.get(answer);
      if (existing) {
        existing.examCount += 1;
        existing.questions.push(fullQuestion);
      } else {
        senseMap.set(answer, {
          answer,
          examCount: 1,
          questions: [fullQuestion],
        });
      }
    }

    const senses = Array.from(senseMap.values()).sort(
      (a: DictionarySense, b: DictionarySense) =>
        b.examCount - a.examCount || a.questions[0].id - b.questions[0].id,
    );

    return {
      word,
      groupNo: groupDef.groupNo,
      groupName: groupDef.name,
      wordRange: groupDef.wordRange,
      senseCount: senses.length,
      questionCount: rows.length,
      senses,
    };
  }

  /**
   * 义项级掌握度：按 (word, answer) 聚合该学生的作答明细。
   * 数据源只有 answer_detail，不新增表；答对次数也返回，便于前端区分"错过但后来做对"。
   */
  async getSenseMastery(
    studentId: string | undefined,
    rawWord?: string,
  ): Promise<SenseMasteryResponse> {
    const stu = await findStudentOrThrow(this.db, studentId);
    const word = String(rawWord ?? '').trim();
    const conditions = [
      eq(answerDetail.studentId, stu.id),
      eq(question.classId, stu.classId),
    ];
    if (word) {
      conditions.push(eq(question.word, word));
    }

    const rows = await this.db
      .select({
        word: question.word,
        groupNo: question.groupNo,
        answer: question.answer,
        wrongTimes: sql<number>`count(*) filter (where ${answerDetail.isCorrect} = false)::int`,
        correctTimes: sql<number>`count(*) filter (where ${answerDetail.isCorrect} = true)::int`,
        wrongQuestionIds: sql<
          number[]
        >`coalesce(array_agg(distinct ${answerDetail.questionId}) filter (where ${answerDetail.isCorrect} = false), '{}')`,
      })
      .from(answerDetail)
      .innerJoin(question, eq(question.id, answerDetail.questionId))
      .where(and(...conditions))
      .groupBy(question.word, question.groupNo, question.answer);

    const items: SenseMasteryItem[] = rows
      .map((row) => ({
        word: row.word,
        groupNo: Number(row.groupNo),
        answer: row.answer,
        wrongTimes: Number(row.wrongTimes),
        correctTimes: Number(row.correctTimes),
        wrongQuestionIds: (row.wrongQuestionIds ?? []).map((id) => Number(id)),
      }))
      .filter((item) => item.wrongTimes > 0 || item.correctTimes > 0)
      .sort(
        (a, b) =>
          b.wrongTimes - a.wrongTimes ||
          a.groupNo - b.groupNo ||
          a.word.localeCompare(b.word, 'zh-Hans-CN') ||
          a.answer.localeCompare(b.answer, 'zh-Hans-CN'),
      );

    return {
      items,
      totalWrongTimes: items.reduce((sum, item) => sum + item.wrongTimes, 0),
    };
  }

  /**
   * 掌握地图（R5-4）：6 组 × 20 词的一次性批量聚合，只读、不加表。
   *
   * 口径与 getSenseMastery 一致：义项 = (word, answer) 去重，答对 1 次即算掌握；
   * 义项总数直接来自题库（question 表），所以新账号也能看到"还没开始"的完整地图。
   */
  async getMasteryMap(studentId: string | undefined): Promise<MasteryMapResponse> {
    const stu = await findStudentOrThrow(this.db, studentId);

    // ① 义项总数：题库里每个 (word, answer) 就是一条义项，与作答无关
    const senseRows = await this.db
      .select({
        word: question.word,
        answer: question.answer,
      })
      .from(question)
      .where(eq(question.classId, stu.classId))
      .groupBy(question.word, question.answer);

    const senseTotalMap = new Map<string, number>();
    for (const row of senseRows) {
      const word = row.word.trim();
      senseTotalMap.set(word, (senseTotalMap.get(word) ?? 0) + 1);
    }

    // ② 作答统计：一次 group by 拿到每个义项的答对/答错次数
    const statRows = await this.db
      .select({
        word: question.word,
        answer: question.answer,
        correctTimes: sql<number>`count(*) filter (where ${answerDetail.isCorrect} = true)::int`,
        wrongTimes: sql<number>`count(*) filter (where ${answerDetail.isCorrect} = false)::int`,
      })
      .from(answerDetail)
      .innerJoin(question, eq(question.id, answerDetail.questionId))
      .where(
        and(eq(answerDetail.studentId, stu.id), eq(question.classId, stu.classId)),
      )
      .groupBy(question.word, question.answer);

    const masteredMap = new Map<string, number>();
    const startedMap = new Map<string, boolean>();
    const wrongMap = new Map<string, number>();
    for (const row of statRows) {
      const word = row.word.trim();
      const correctTimes = Number(row.correctTimes);
      const wrongTimes = Number(row.wrongTimes);
      if (correctTimes > 0) {
        masteredMap.set(word, (masteredMap.get(word) ?? 0) + 1);
      }
      if (correctTimes > 0 || wrongTimes > 0) {
        startedMap.set(word, true);
      }
      if (wrongTimes > 0) {
        wrongMap.set(word, (wrongMap.get(word) ?? 0) + wrongTimes);
      }
    }

    const groups: MasteryGroupNode[] = WORD_GROUPS.map((def) => {
      const words: MasteryWordNode[] = def.words.map((word: string) => {
        const senseTotal = senseTotalMap.get(word) ?? 0;
        const senseMastered = Math.min(masteredMap.get(word) ?? 0, senseTotal);
        return {
          word,
          senseTotal,
          senseMastered,
          wrongTimes: wrongMap.get(word) ?? 0,
        };
      });
      const senseTotal = words.reduce(
        (sum: number, item: MasteryWordNode) => sum + item.senseTotal,
        0,
      );
      const senseMastered = words.reduce(
        (sum: number, item: MasteryWordNode) => sum + item.senseMastered,
        0,
      );
      return {
        groupNo: def.groupNo,
        name: def.name,
        wordRange: def.wordRange,
        words,
        wordCount: words.length,
        masteredWordCount: words.filter(
          (item: MasteryWordNode) =>
            item.senseTotal > 0 && item.senseMastered >= item.senseTotal,
        ).length,
        startedWordCount: words.filter((item: MasteryWordNode) =>
          startedMap.get(item.word),
        ).length,
        senseTotal,
        senseMastered,
        wrongTimes: words.reduce(
          (sum: number, item: MasteryWordNode) => sum + item.wrongTimes,
          0,
        ),
      };
    });

    return {
      groups,
      totalWords: groups.reduce(
        (sum: number, group: MasteryGroupNode) => sum + group.wordCount,
        0,
      ),
      masteredWordCount: groups.reduce(
        (sum: number, group: MasteryGroupNode) => sum + group.masteredWordCount,
        0,
      ),
      senseTotal: groups.reduce(
        (sum: number, group: MasteryGroupNode) => sum + group.senseTotal,
        0,
      ),
      senseMastered: groups.reduce(
        (sum: number, group: MasteryGroupNode) => sum + group.senseMastered,
        0,
      ),
      wrongTimes: groups.reduce(
        (sum: number, group: MasteryGroupNode) => sum + group.wrongTimes,
        0,
      ),
    };
  }
}
