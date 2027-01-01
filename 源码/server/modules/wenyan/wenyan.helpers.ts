import { NotFoundException } from '@nestjs/common';
import { and, eq, notInArray } from 'drizzle-orm';
import type { PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { student } from '@server/database/schema';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 验收/测试账号昵称白名单。
 *
 * 断言脚本（scripts\08_接口断言.py --mode write）固定用「验收临时」这个账号跑写路径，
 * 每跑一轮都会留下几条练习与作答。这些数据本人可见没关系，但不能出现在学生看的
 * 班级排行榜与班级共用错题本里，否则学生会看到一个人叫「验收临时」排在榜上。
 *
 * 三条口径（写死在这里，别各页各写一份）：
 *   1. 榜单与班级错题：按昵称排除（覆盖历史遗留数据，不只是新写入的）；
 *   2. 管理端：照常显示，但要能一眼认出来——所以验收账号的练习 scope_text 会加 `[验收] ` 前缀；
 *   3. 个人记录与个人统计：不排除，本人看自己的数据不会困惑。
 */
export const VERIFY_NICKNAMES = ['验收临时'];

export function isVerifyNickname(nickname: string | null | undefined): boolean {
  return VERIFY_NICKNAMES.includes(String(nickname ?? '').trim());
}

/** 学生可见口径的排除条件：昵称不在验收白名单里 */
export function excludeVerifyStudents() {
  return notInArray(student.nickname, VERIFY_NICKNAMES);
}

/** 验收账号的练习范围文案前缀，用于管理端辨认 */
export const VERIFY_SCOPE_PREFIX = '[验收] ';

/**
 * 反解 `scope_text` 前先剥掉验收前缀（第七轮收尾补）。
 *
 * 前缀是给管理端「一眼认出来」用的纯展示装饰，但 `scope_text` 同时也是服务端
 * 反解练习范围的唯一依据（`resolveResumePool` 用 `^实词「(.+)」$` 取实词、用
 * `${group.name} ${group.wordRange}` 全等取分组）。加了前缀以后这两处都匹配不上，
 * 续做接口返回空的 `remainingQuestions`——本机续做走本地状态看不出来，只有
 * 「换设备 / 清缓存」才会拿到一局 0 题的空局。
 */
export function stripVerifyScopePrefix(scopeText: string): string {
  const text = String(scopeText ?? '');
  return text.startsWith(VERIFY_SCOPE_PREFIX) ? text.slice(VERIFY_SCOPE_PREFIX.length) : text;
}

export function parseOptions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item: unknown): item is string => typeof item === 'string');
}

export function accuracyOf(correct: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((correct / total) * 1000) / 10;
}

export function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function toIso(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function toIsoRequired(value: Date | string): string {
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

export function formatDateTime(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value);
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}:${map.second}`;
}

export async function findStudentOrThrow(
  db: PostgresJsDatabase,
  studentId: string | undefined,
): Promise<typeof student.$inferSelect> {
  if (!studentId || !UUID_RE.test(studentId)) {
    throw new NotFoundException('用户信息不存在，请重新进入班级');
  }
  const rows = await db.select().from(student).where(eq(student.id, studentId)).limit(1);
  if (rows.length === 0) {
    throw new NotFoundException('用户信息不存在，请重新进入班级');
  }
  return rows[0];
}

export async function findStudentInClass(
  db: PostgresJsDatabase,
  studentId: string,
  classId: string,
): Promise<typeof student.$inferSelect> {
  const rows = await db
    .select()
    .from(student)
    .where(and(eq(student.id, studentId), eq(student.classId, classId)))
    .limit(1);
  if (rows.length === 0) {
    throw new NotFoundException('用户不存在或不属于当前班级');
  }
  return rows[0];
}
