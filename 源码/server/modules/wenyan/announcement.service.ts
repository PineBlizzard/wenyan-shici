import { PG_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { count, desc, eq, and, gt } from 'drizzle-orm';
import {
  type AdminAnnouncementDeleteResponse,
  type AdminAnnouncementRequest,
  type AdminAnnouncementResponse,
  type AnnouncementItem,
  type AnnouncementListResponse,
} from '@shared/api.interface';
import { announcement, studyClass } from '../../database/schema';
import { findStudentOrThrow, toIsoRequired } from './wenyan.helpers';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 公告长度上限（决策 197 / 方案 §5.2）：标题 60、正文 2000；学生端 limit 默认 30、clamp 1–50 */
export const ANNOUNCEMENT_TITLE_MAX = 60;
export const ANNOUNCEMENT_BODY_MAX = 2000;
const STUDENT_DEFAULT_LIMIT = 30;
const LIST_MAX = 50;
/**
 * R8 决策 224（平台网关双发兜底）：网关会把一次 POST 投递两次（Trace 实测间隔 4.6–145ms，
 * 用户侧实测「发一条公告、列表出现两条同标题」）。同班 + 同标题 + 同正文在窗口内已发布过
 * 就认定是重复投递，原样返回那一条、不新建第二条。800ms 与 practice.service.ts 的
 * START_DUPLICATE_WINDOW_MS 同一来由。
 */
const ANNOUNCEMENT_DUPLICATE_WINDOW_MS = 800;

type AnnouncementRow = typeof announcement.$inferSelect;

function toItem(row: AnnouncementRow): AnnouncementItem {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    publishedAt: toIsoRequired(row.publishedAt),
  };
}

function clampLimit(raw: string | number | undefined): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n)) return STUDENT_DEFAULT_LIMIT;
  return Math.min(LIST_MAX, Math.max(1, n));
}

/** 标题/正文统一校验（create 两项必填；update 只校验传了的字段） */
function normalizeTitle(value: unknown): string {
  const title = String(value ?? '').trim();
  if (!title) throw new BadRequestException('请输入公告标题');
  if (title.length > ANNOUNCEMENT_TITLE_MAX) {
    throw new BadRequestException(`公告标题最多 ${ANNOUNCEMENT_TITLE_MAX} 个字`);
  }
  return title;
}

function normalizeBody(value: unknown): string {
  const body = String(value ?? '').trim();
  if (!body) throw new BadRequestException('请输入公告正文');
  if (body.length > ANNOUNCEMENT_BODY_MAX) {
    throw new BadRequestException(`公告正文最多 ${ANNOUNCEMENT_BODY_MAX} 个字`);
  }
  return body;
}

@Injectable()
export class AnnouncementService {
  constructor(@Inject(PG_DATABASE) private readonly db: PostgresJsDatabase) {}

  /**
   * 学生端（R8-08，决策 195）：必带 studentId → findStudentOrThrow 取 classId → 只返回本班公告。
   * `items` 为前 limit 条（默认 30，clamp 1–50），`total` 为本班总数（供「查看全部 N 条」）。
   * 排序 published_at desc, id desc（同毫秒发布的两条也有稳定顺序）。
   */
  async listForStudent(
    studentId: string | undefined,
    limitRaw?: string | number,
  ): Promise<AnnouncementListResponse> {
    const stu = await findStudentOrThrow(this.db, studentId);
    const limit = clampLimit(limitRaw);
    const rows = await this.db
      .select()
      .from(announcement)
      .where(eq(announcement.classId, stu.classId))
      .orderBy(desc(announcement.publishedAt), desc(announcement.id))
      .limit(limit);
    const [totalRow] = await this.db
      .select({ total: count() })
      .from(announcement)
      .where(eq(announcement.classId, stu.classId));
    return {
      items: rows.map(toItem),
      total: Number(totalRow?.total ?? 0),
    };
  }

  /** 后台列表：本班全部公告（倒序，最多 50 条） */
  async listForAdmin(classId: string): Promise<AnnouncementListResponse> {
    const rows = await this.db
      .select()
      .from(announcement)
      .where(eq(announcement.classId, classId))
      .orderBy(desc(announcement.publishedAt), desc(announcement.id))
      .limit(LIST_MAX);
    const [totalRow] = await this.db
      .select({ total: count() })
      .from(announcement)
      .where(eq(announcement.classId, classId));
    return {
      items: rows.map(toItem),
      total: Number(totalRow?.total ?? 0),
    };
  }

  /** 后台发布（R8-09）：分班落到 class_id = 当前管理口令对应班级；published_at = now() */
  async create(
    classId: string,
    input: AdminAnnouncementRequest | undefined,
  ): Promise<AdminAnnouncementResponse> {
    const title = normalizeTitle(input?.title);
    const body = normalizeBody(input?.body);
    const now = new Date();
    // R8 决策 224 修订（2026-12-31）：查重 + 插入放同一事务，用 class 行的 .for('update') 行锁
    // 按「班级」串行 —— 两份投递只隔几十毫秒（实测 47ms）也只会建一条；后到的那份查到前一条，原样返回它。
    // 不用 pg_advisory_xact_lock / hashtextextended：线上平台库对那条 SQL 直接报 Failed query（发公告 500）。
    return this.db.transaction(async (tx) => {
      const locked = await tx
        .select({ id: studyClass.id })
        .from(studyClass)
        .where(eq(studyClass.id, classId))
        .for('update');
      if (locked.length === 0) throw new NotFoundException('班级不存在');
      const dup = await tx
        .select()
        .from(announcement)
        .where(
          and(
            eq(announcement.classId, classId),
            eq(announcement.title, title),
            eq(announcement.body, body),
            gt(
              announcement.publishedAt,
              new Date(now.getTime() - ANNOUNCEMENT_DUPLICATE_WINDOW_MS),
            ),
          ),
        )
        .orderBy(desc(announcement.publishedAt))
        .limit(1);
      if (dup.length > 0) return { item: toItem(dup[0]) };
      const inserted = await tx
        .insert(announcement)
        .values({
          classId,
          title,
          body,
          publishedAt: now,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      const row = inserted[0];
      if (!row) throw new NotFoundException('发布失败，请重试');
      return { item: toItem(row) };
    });
  }

  /** 后台编辑：只改 title/body，**不动 published_at**（决策 196）；不存在 404 */
  async update(
    classId: string,
    id: string,
    input: AdminAnnouncementRequest | undefined,
  ): Promise<AdminAnnouncementResponse> {
    if (!UUID_RE.test(String(id ?? ''))) throw new NotFoundException('公告不存在');
    const existing = await this.db
      .select()
      .from(announcement)
      .where(and(eq(announcement.id, id), eq(announcement.classId, classId)))
      .limit(1);
    if (existing.length === 0) throw new NotFoundException('公告不存在');

    const patch: { title?: string; body?: string; updatedAt: Date } = { updatedAt: new Date() };
    if (input?.title !== undefined) patch.title = normalizeTitle(input.title);
    if (input?.body !== undefined) patch.body = normalizeBody(input.body);

    const updated = await this.db
      .update(announcement)
      .set(patch)
      .where(and(eq(announcement.id, id), eq(announcement.classId, classId)))
      .returning();
    const row = updated[0] ?? existing[0];
    return { item: toItem(row) };
  }

  /** 后台删除：物理 DELETE（无软删），不存在 404 */
  async remove(classId: string, id: string): Promise<AdminAnnouncementDeleteResponse> {
    if (!UUID_RE.test(String(id ?? ''))) throw new NotFoundException('公告不存在');
    const deleted = await this.db
      .delete(announcement)
      .where(and(eq(announcement.id, id), eq(announcement.classId, classId)))
      .returning({ id: announcement.id });
    if (deleted.length === 0) throw new NotFoundException('公告不存在');
    return { deleted: true };
  }
}
