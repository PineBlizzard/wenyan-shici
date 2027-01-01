/**
 * 公告栏小工具（R8-09 / 决策 198）
 *
 * 「新」点口径：主菜单拿到的最新一条 `publishedAt` 晚于本机已读标记 → 标题旁亮「新」。
 * 标记键 `wy:ann_seen_v1` 存的是「最近一次看到的最新一条 publishedAt」（ISO 字符串，可直接字典序比较）。
 * 不挂学生 id：公告按班级隔离、同一台设备上换号也是同一只浏览器，旧标记只会让「新」点更早消失，不会错报。
 */
export const ANN_SEEN_KEY = 'wy:ann_seen_v1';

/** 读已读标记；读不到 / 隐私模式 → 空串（等价「从没看过」，最新一条带「新」点） */
export function readAnnSeen(): string {
  try {
    return window.localStorage.getItem(ANN_SEEN_KEY) ?? '';
  } catch {
    return '';
  }
}

/** 进公告栏时调用：把已读标记推到最新一条的 publishedAt（只前进不后退） */
export function markAnnSeen(publishedAt: string): void {
  if (!publishedAt) return;
  try {
    const prev = readAnnSeen();
    if (!prev || publishedAt > prev) {
      window.localStorage.setItem(ANN_SEEN_KEY, publishedAt);
    }
  } catch {
    // 隐私模式写不了：下次进主菜单仍带「新」点，不影响读公告
  }
}

/** 公告卡片上的日号（本地时区 MM-DD，如 12-31）；解析失败返回空串 */
export function formatAnnouncementDay(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${month}-${day}`;
}
