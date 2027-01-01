import { PG_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, count, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import {
  type WorkAnchorResponse,
  type WorkBlockQuestion,
  type WorkDetail,
  type WorkListItem,
  type WorkListResponse,
  type WorkQuestionAnchorsResponse,
  type WorkQuestionBlock,
} from '@shared/api.interface';
import { question, work } from '../../database/schema';
import { locateAll } from '@shared/wenyan/anchor';
import { parseOptions } from './wenyan.helpers';

/** 7 个书名条目在列表里展示为「书名（选段）」（决策 174） */
const BOOK_TITLES = new Set([
  '论语',
  '孟子',
  '诗经',
  '史记',
  '汉书',
  '吕氏春秋',
  '战国策·赵策',
]);

/** 题库 stem 里的 `「引文」（出处）`，与 practice.service 的取法同口径 */
const EXCERPT_PATTERN = /「(.+?)」（(.+?)）/;

function extractQuote(stem: string): string | null {
  const hit = EXCERPT_PATTERN.exec(stem ?? '');
  if (!hit) return null;
  const raw = hit[1].trim();
  // 题 73 的题干是「《归去来兮辞并序》（篇名）」，括号里只有书名、没有句子：
  // 这不算可定位引文，按「无引文」处理（前端据此不给定位条，走纯阅读）
  if (!raw || /^《[^》]+》$/.test(raw)) return null;
  return raw;
}

interface WorkRowLite {
  id: number;
  title: string;
  author: string | null;
  dynasty: string | null;
  genre: string | null;
  charCount: number;
  isExcerpt: boolean;
  hash: string;
}

/**
 * 正文指纹（决策 173）：去掉所有空白与中英标点再取 md5。
 * 只去空白只合出 1 对（永遇乐 56/86）；再去标点才是内容侧实测的 2 对
 * （另一对是 24「庖丁解牛」/ 74「庄子·庖丁解牛」，差在标点）。
 */
function textKeyExpr() {
  return sql<string>`md5(regexp_replace(regexp_replace(${work.fullText}, '\\s', '', 'g'), '[，。；、：？！“”‘’（）《》…—·]', '', 'g'))`;
}

/** 篇目行（detail / 高亮块 / 出题池共用同一组列） */
interface WorkGroupRow {
  id: number;
  title: string;
  author: string | null;
  dynasty: string | null;
  genre: string | null;
  charCount: number;
  isExcerpt: boolean;
  notes: string | null;
  fullText: string;
  translation: string;
  paragraphCount: number;
}

export interface ResolvedWorkGroup {
  /** 主名那条（题多者；题数相同取 id 小） */
  main: WorkGroupRow;
  /** 同正文指纹的全部 work.id（升序，含被合并的别名） */
  ids: number[];
  /** 被并入的其它条目（不含 main，顺序同查询） */
  others: WorkGroupRow[];
}

/**
 * R8（方案 §8.2）：把 detail() 里的「正文指纹合并组」解析抽成共享函数并 export。
 * detail / questionAnchors / buildWorkPool / practice 的 work 模式与续做反解都走它，
 * 保证「哪几条 work 算同一篇、主名是谁」只有一份口径。
 * 找不到 workId → null（由调用方决定抛 404 还是 400）。
 */
export async function resolveWorkGroup(
  db: PostgresJsDatabase,
  workId: number,
): Promise<ResolvedWorkGroup | null> {
  const keyRows = await db
    .select({ key: textKeyExpr(), id: work.id })
    .from(work)
    .where(eq(work.id, workId))
    .limit(1);
  if (keyRows.length === 0) return null;
  const key = keyRows[0].key;

  const sameText = (await db
    .select({
      id: work.id,
      title: work.title,
      author: work.author,
      dynasty: work.dynasty,
      genre: work.genre,
      charCount: work.charCount,
      isExcerpt: work.isExcerpt,
      notes: work.notes,
      fullText: work.fullText,
      translation: work.translation,
      paragraphCount: work.paragraphCount,
    })
    .from(work)
    .where(sql`${textKeyExpr()} = ${key}`)) as WorkGroupRow[];
  if (sameText.length === 0) return null;
  const ids = sameText.map((item) => Number(item.id)).sort((a, b) => a - b);

  const counts = await db
    .select({ workId: question.workId, total: count() })
    .from(question)
    .where(inArray(question.workId, ids))
    .groupBy(question.workId);
  const countOf = new Map<number, number>();
  for (const item of counts) {
    if (item.workId != null) countOf.set(Number(item.workId), Number(item.total));
  }
  const sorted = [...sameText].sort(
    (a, b) =>
      (countOf.get(Number(b.id)) ?? 0) - (countOf.get(Number(a.id)) ?? 0) ||
      Number(a.id) - Number(b.id),
  );
  const main = sorted[0];
  if (!main) return null;
  const others = sameText.filter((item) => Number(item.id) !== Number(main.id));
  return { main, ids, others };
}

export interface WorkPool {
  /** 主名 work.id */
  workId: number;
  /** raw title（111 条唯一），scopeText 用它 */
  title: string;
  fullText: string;
  /** 整篇全部题，已按出题顺序排好（不 shuffle、不 slice） */
  pool: Array<typeof question.$inferSelect>;
}

/**
 * R8-19（决策 212）：某篇目的出题池，start 与 resume 共用这一份。
 * 取池：合并组内全部 work.id → 该班全部题 → 按「引文在本篇首次命中的 start 升序」排，
 * 未命中（level 5 / 无引文）置尾按题号升序。**整篇全量**，不读 count、不 slice。
 */
export async function buildWorkPool(
  db: PostgresJsDatabase,
  classId: string,
  workId: number,
): Promise<WorkPool | null> {
  const group = await resolveWorkGroup(db, workId);
  if (!group) return null;
  const rows = await db
    .select()
    .from(question)
    .where(and(eq(question.classId, classId), inArray(question.workId, group.ids)));
  const decorated = rows.map((row) => {
    const located = locateAll(group.main.fullText, extractQuote(row.stem));
    const first =
      located.matches.length > 0
        ? Math.min(...located.matches.map((item) => item.start))
        : null;
    return { row, first };
  });
  decorated.sort((a, b) => {
    if (a.first !== null && b.first !== null) return a.first - b.first || a.row.id - b.row.id;
    if (a.first !== null) return -1;
    if (b.first !== null) return 1;
    return a.row.id - b.row.id;
  });
  return {
    workId: Number(group.main.id),
    title: group.main.title,
    fullText: group.main.fullText,
    pool: decorated.map((item) => item.row),
  };
}

@Injectable()
export class WorkService {
  constructor(@Inject(PG_DATABASE) private readonly db: PostgresJsDatabase) {}

  /**
   * 列表（决策 173/174）：111 篇按正文指纹合并成 109 个入口。
   * 正文归一后全等的两对是内容侧已实测的（庖丁解牛 / 永遇乐），主名取题多者。
   */
  async list(): Promise<WorkListResponse> {
    const rows = (await this.db
      .select({
        id: work.id,
        title: work.title,
        author: work.author,
        dynasty: work.dynasty,
        genre: work.genre,
        charCount: work.charCount,
        isExcerpt: work.isExcerpt,
        hash: textKeyExpr(),
      })
      .from(work)
      .orderBy(asc(work.id))) as WorkRowLite[];

    const counts = await this.db
      .select({ workId: question.workId, total: count() })
      .from(question)
      .where(isNotNull(question.workId))
      .groupBy(question.workId);
    const countOf = new Map<number, number>();
    for (const row of counts) {
      if (row.workId != null) countOf.set(Number(row.workId), Number(row.total));
    }

    const groups = new Map<string, WorkRowLite[]>();
    for (const row of rows) {
      const list = groups.get(row.hash);
      if (list) list.push(row);
      else groups.set(row.hash, [row]);
    }

    const items: WorkListItem[] = [];
    for (const group of groups.values()) {
      // 主名取题多者；题数相同就取 id 小的（保证结果稳定，不随查询顺序变）
      const sorted = [...group].sort(
        (a, b) => (countOf.get(b.id) ?? 0) - (countOf.get(a.id) ?? 0) || a.id - b.id,
      );
      const main = sorted[0];
      const others = sorted.slice(1);
      const questionCount = sorted.reduce((sum, row) => sum + (countOf.get(row.id) ?? 0), 0);
      const baseTitle = BOOK_TITLES.has(main.title) ? `${main.title}（选段）` : main.title;
      items.push({
        id: main.id,
        displayTitle:
          others.length > 0
            ? `${baseTitle}（含 ${others.map((row) => row.title).join('、')}）`
            : baseTitle,
        author: main.author,
        dynasty: main.dynasty,
        genre: main.genre,
        charCount: main.charCount,
        questionCount,
        isExcerpt: main.isExcerpt,
        mergedInto: others.length > 0 ? others.map((row) => row.title).join('、') : null,
      });
    }

    items.sort((a, b) => a.id - b.id);
    return { items, total: items.length, rawTotal: rows.length };
  }

  /** 单篇：全文 + 译文 + 合并后的题号（被合并掉的 id 也能打开，统一解析到主名） */
  async detail(workId: number): Promise<WorkDetail> {
    // R8：合并组解析改走共享的 resolveWorkGroup（与 questionAnchors / buildWorkPool 同一口径）
    const group = await resolveWorkGroup(this.db, workId);
    if (!group) throw new NotFoundException('篇目不存在');
    const { main, ids, others } = group;

    const questionRows = await this.db
      .select({ id: question.id })
      .from(question)
      .where(inArray(question.workId, ids))
      .orderBy(asc(question.id));

    const baseTitle = BOOK_TITLES.has(main.title) ? `${main.title}（选段）` : main.title;
    return {
      id: Number(main.id),
      displayTitle:
        others.length > 0
          ? `${baseTitle}（含 ${others.map((item) => item.title).join('、')}）`
          : baseTitle,
      author: main.author,
      dynasty: main.dynasty,
      genre: main.genre,
      fullText: main.fullText,
      translation: main.translation,
      paragraphCount: main.paragraphCount,
      charCount: main.charCount,
      isExcerpt: main.isExcerpt,
      notes: main.notes,
      questionIds: questionRows.map((item) => Number(item.id)),
      mergedInto: others.length > 0 ? others.map((item) => item.title).join('、') : null,
    };
  }

  /**
   * R8-11（决策 202–204）：全篇出题句高亮块 + 被块引用的题，运行时算、不落库。
   * 算法：取合并组全部题 → 逐题 locateAll(main.fullText, extractQuote(stem)) → 收集 {start,end,id}
   * → 按 start,end 升序 → 区间并集合并（r.start <= 当前块.end 并入，end 取 max，questionIds 去重升序）。
   * 0 块（如《汉书》）返回 blocks: []，不是 404；篇目不存在才 404。
   */
  async questionAnchors(workId: number): Promise<WorkQuestionAnchorsResponse> {
    const group = await resolveWorkGroup(this.db, workId);
    if (!group) throw new NotFoundException('篇目不存在');
    const { main, ids } = group;

    const qRows = await this.db
      .select({
        id: question.id,
        word: question.word,
        stem: question.stem,
        options: question.options,
        answer: question.answer,
        explain: question.explain,
      })
      .from(question)
      .where(inArray(question.workId, ids))
      .orderBy(asc(question.id));

    const hits: Array<{ start: number; end: number; id: number }> = [];
    for (const row of qRows) {
      const located = locateAll(main.fullText, extractQuote(row.stem));
      for (const match of located.matches) {
        hits.push({ start: match.start, end: match.end, id: Number(row.id) });
      }
    }
    hits.sort((a, b) => a.start - b.start || a.end - b.end || a.id - b.id);

    const blocks: WorkQuestionBlock[] = [];
    for (const hit of hits) {
      const last = blocks[blocks.length - 1];
      if (last && hit.start <= last.end) {
        if (hit.end > last.end) last.end = hit.end;
        if (!last.questionIds.includes(hit.id)) last.questionIds.push(hit.id);
      } else {
        blocks.push({ start: hit.start, end: hit.end, questionIds: [hit.id] });
      }
    }
    const referenced = new Set<number>();
    for (const block of blocks) {
      block.questionIds.sort((a, b) => a - b);
      for (const id of block.questionIds) referenced.add(id);
    }
    const questions: WorkBlockQuestion[] = qRows
      .filter((row) => referenced.has(Number(row.id)))
      .map((row) => ({
        id: Number(row.id),
        word: row.word,
        stem: row.stem,
        options: parseOptions(row.options),
        answer: row.answer,
        explain: row.explain,
      }));

    return { workId: Number(main.id), blocks, questions };
  }

  /**
   * 该题引文在这一篇里的位置（决策 170/171）：只算不存。
   * level 5 时 matches 必为空数组 —— 前端据此显示「未能定位」，不要用 {start:0} 兜成"第 1 处"。
   */
  async anchors(workId: number, questionId: number): Promise<WorkAnchorResponse> {
    const rows = await this.db
      .select({ fullText: work.fullText })
      .from(work)
      .where(eq(work.id, workId))
      .limit(1);
    if (rows.length === 0) throw new NotFoundException('篇目不存在');

    const qRows = await this.db
      .select({ stem: question.stem, workId: question.workId })
      .from(question)
      .where(and(eq(question.id, questionId)))
      .limit(1);
    if (qRows.length === 0) throw new NotFoundException('题目不存在');
    if (qRows[0].workId == null) {
      return { questionId, quote: null, level: 5, total: 0, matches: [] };
    }

    const quote = extractQuote(qRows[0].stem);
    const result = locateAll(rows[0].fullText, quote);
    return {
      questionId,
      quote,
      level: result.level,
      total: result.total,
      matches: result.matches,
    };
  }
}
