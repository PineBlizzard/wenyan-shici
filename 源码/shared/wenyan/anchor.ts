/**
 * 篇目锚点匹配（R7-B2，决策 170/171）
 *
 * 五级策略，按顺序短路，命中即返回：
 *   level 1 整句命中
 *   level 2 按「……」分段，各段都在、且顺序不乱 → 取首段起点到末段终点
 *   level 3 同长度窗口编辑距离 ≤1（一字之差，如「欤/与」「出/去」）
 *   level 4 最长公共片段 ≥6 字（短引文、括缩写）
 *   level 5 落空 → **返回空数组**，不返回 {start:0} 哨兵
 *
 * 只在运行时算，**不落库、不保存任何持久化偏移**（决策 171）。
 * 坐标是「原文坐标」（含标点），前端直接按它切全文。
 */

export interface AnchorMatch {
  /** 原文中起止下标（含头不含尾） */
  start: number;
  end: number;
}

export type AnchorLevel = 1 | 2 | 3 | 4 | 5;

export interface AnchorResult {
  matches: AnchorMatch[];
  level: AnchorLevel;
  total: number;
}

const MIN_COMMON_FRAGMENT = 6;

/** 去标点：只留汉字、字母、数字；返回归一化文本 + 反查原下标的映射 */
export function stripForMatch(input: string): { text: string; map: number[] } {
  const chars: string[] = [];
  const map: number[] = [];
  let i = 0;
  for (const ch of input) {
    const idx = i;
    i += ch.length;
    if (/[\u3400-\u4dbf\u4e00-\u9fff0-9A-Za-z]/.test(ch)) {
      chars.push(ch);
      map.push(idx);
    }
  }
  return { text: chars.join(''), map };
}

function toOriginalRange(map: number[], startIdx: number, length: number): AnchorMatch {
  const start = map[startIdx];
  const lastIdx = startIdx + length - 1;
  const end = map[lastIdx] + 1;
  return { start, end };
}

/** 等长、差异恰好一处且落在首字或末字 */
function isEdgeVariant(window: string, quote: string): boolean {
  if (window.length !== quote.length) return false;
  let diffAt = -1;
  for (let i = 0; i < window.length; i += 1) {
    if (window[i] !== quote[i]) {
      if (diffAt >= 0) return false;
      diffAt = i;
    }
  }
  return diffAt === 0 || diffAt === window.length - 1;
}

/** longer 删掉一个字能否变成 shorter */
function isOneDeletion(longer: string, shorter: string): boolean {
  if (longer.length !== shorter.length + 1) return false;
  let i = 0;
  while (i < shorter.length && longer[i] === shorter[i]) i += 1;
  return longer.slice(i + 1) === shorter.slice(i);
}

function allOccurrences(haystack: string, needle: string): number[] {
  const hits: number[] = [];
  if (!needle) return hits;
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at < 0) break;
    hits.push(at);
    from = at + 1;
  }
  return hits;
}

/** 找引文里最长、且在全文**只出现一次**的公共片段（从长到短，第一个命中的就是最优） */
function uniqueCommonFragment(
  quote: string,
  full: string,
  minLen: number,
): { at: number; len: number } | null {
  const maxLen = Math.min(quote.length, 48);
  for (let len = maxLen; len >= minLen; len -= 1) {
    for (let i = 0; i + len <= quote.length; i += 1) {
      const sub = quote.slice(i, i + len);
      const at = full.indexOf(sub);
      if (at < 0) continue;
      if (full.indexOf(sub, at + 1) < 0) return { at, len };
    }
  }
  return null;
}

/**
 * 在 fullText 里找 quote 的位置。
 * quote 为空（题 73 那种「篇名写在 stem 里、没有引文」）→ level 5 + 空数组。
 */
export function locateAll(fullText: string, quote: string | null | undefined): AnchorResult {
  const rawQuote = (quote ?? '').trim();
  const full = stripForMatch(fullText ?? '');
  const q = stripForMatch(rawQuote);
  const miss: AnchorResult = { matches: [], level: 5, total: 0 };
  if (!full.text || !q.text) return miss;

  // level 1：整句命中（可能多处）
  const exact = allOccurrences(full.text, q.text);
  if (exact.length > 0) {
    const matches = exact.map((at) => toOriginalRange(full.map, at, q.text.length));
    return { matches, level: 1, total: matches.length };
  }

  // level 2：按「……」分段，各段都在且顺序不乱
  const segments = rawQuote
    .split(/…+|\.{3,}|。{3,}/)
    .map((part) => stripForMatch(part).text)
    .filter((part) => part.length > 0);
  if (segments.length >= 2) {
    let cursor = 0;
    let startIdx = -1;
    let endIdx = -1;
    let ok = true;
    for (const seg of segments) {
      const at = full.text.indexOf(seg, cursor);
      if (at < 0) {
        ok = false;
        break;
      }
      if (startIdx < 0) startIdx = at;
      endIdx = at + seg.length - 1;
      cursor = at + seg.length;
    }
    if (ok && startIdx >= 0 && endIdx >= startIdx) {
      const matches = [toOriginalRange(full.map, startIdx, endIdx - startIdx + 1)];
      return { matches, level: 2, total: 1 };
    }
  }

  // level 3：只认「同一句的用字出入」，不认「换字成句」
  //   a) 等长、且唯一的差异落在首字或末字（欤/与、出/去 这类）
  //   b) 差一个字（漏字/多字，如原文「何坐？」曰：「坐盗」对题库「何坐？坐盗」）
  // 句中换一个字的（「放逐屈原」对「放为？屈原」）不算同一句，留给 level 5 兜底
  const qLen = q.text.length;
  if (qLen >= 3) {
    for (let at = 0; at + qLen <= full.text.length; at += 1) {
      const window = full.text.slice(at, at + qLen);
      if (isEdgeVariant(window, q.text)) {
        const matches = [toOriginalRange(full.map, at, qLen)];
        return { matches, level: 3, total: 1 };
      }
    }
    for (let at = 0; at + qLen + 1 <= full.text.length; at += 1) {
      const window = full.text.slice(at, at + qLen + 1);
      if (isOneDeletion(window, q.text)) {
        const matches = [toOriginalRange(full.map, at, qLen + 1)];
        return { matches, level: 3, total: 1 };
      }
    }
    for (let at = 0; at + qLen - 1 <= full.text.length; at += 1) {
      const window = full.text.slice(at, at + qLen - 1);
      if (window.length >= 3 && isOneDeletion(q.text, window)) {
        const matches = [toOriginalRange(full.map, at, qLen - 1)];
        return { matches, level: 3, total: 1 };
      }
    }
  }

  // level 4：唯一的长公共片段
  // 短引文（≤8 字）门槛放到 3 字——「胡不归」这种题库缩写只会剩 3 字；
  // 长引文维持 6 字。无论哪种，片段必须在全文**只出现一次**：
  // 「放逐屈原」这类概括语能碰上的只有「屈原」，而它在屈原列传里出现 10 次 → 判落空。
  const minLen = qLen <= 8 ? 3 : MIN_COMMON_FRAGMENT;
  if (qLen >= minLen) {
    const frag = uniqueCommonFragment(q.text, full.text, minLen);
    if (frag) {
      const matches = [toOriginalRange(full.map, frag.at, frag.len)];
      return { matches, level: 4, total: 1 };
    }
  }

  return miss;
}
