import {
  WORD_GROUPS,
  type AdminQuestionReportItem,
  type AdminQuestionStat,
  type WordGroupDef,
} from '@shared/api.interface';

export interface AdminGroupStats {
  groupNo: number;
  name: string;
  wordRange: string;
  title: string;
  words: string[];
  activeWordCount: number;
  questionCount: number;
  totalCount: number;
}

export interface AdminWordSection<T> {
  word: string;
  items: T[];
  totalCount: number;
}

interface GroupBucket {
  words: Set<string>;
  questionCount: number;
  totalCount: number;
}

/**
 * 按题目自身的 groupNo 字段归入六个固定分组（不是按实词字面去猜组）：
 * - 涉及实词数 = 组内出现过的 word 去重数量
 * - 题目数 = 归到该组的题目条数
 * - 合计次数 = 组内每道题的计数相加；错题排行传入 wrongTimes（后端已按错误作答明细聚合），
 *   标记清单传入 reportPeople（每道题被多少位同学标记）
 */
function aggregateGroups<T extends { groupNo: number; word: string }>(
  items: T[],
  getCount: (item: T) => number,
): AdminGroupStats[] {
  const buckets = new Map<number, GroupBucket>();
  for (const group of WORD_GROUPS) {
    buckets.set(group.groupNo, {
      words: new Set<string>(),
      questionCount: 0,
      totalCount: 0,
    });
  }

  for (const item of items) {
    const bucket = buckets.get(item.groupNo);
    if (!bucket) continue;
    bucket.words.add(item.word);
    bucket.questionCount += 1;
    bucket.totalCount += getCount(item);
  }

  return WORD_GROUPS.map((group: WordGroupDef) => {
    const bucket = buckets.get(group.groupNo) ?? {
      words: new Set<string>(),
      questionCount: 0,
      totalCount: 0,
    };
    return {
      groupNo: group.groupNo,
      name: group.name,
      wordRange: group.wordRange,
      title: `${group.name} ${group.wordRange}`,
      words: group.words,
      activeWordCount: bucket.words.size,
      questionCount: bucket.questionCount,
      totalCount: bucket.totalCount,
    };
  });
}

export function aggregateWrongGroups(items: AdminQuestionStat[]): AdminGroupStats[] {
  return aggregateGroups(items, (item) => item.wrongTimes);
}

export function aggregateReportGroups(
  items: AdminQuestionReportItem[],
): AdminGroupStats[] {
  return aggregateGroups(items, (item: AdminQuestionReportItem) => item.reports.length);
}

/**
 * 组内再按实词分段：用记录的 word 字段分组，段顺序沿用 WORD_GROUPS 里该组固定的 20 个词序，
 * 未在固定词表里的词兜底排在最后；每个实词的合计等于该词下各题 getCount 相加。
 */
export function groupItemsByWord<T extends { word: string }>(
  items: T[],
  groupDef: WordGroupDef,
  getCount: (item: T) => number,
): AdminWordSection<T>[] {
  const bucketMap = new Map<string, { items: T[]; totalCount: number }>();
  for (const item of items) {
    const bucket = bucketMap.get(item.word) ?? { items: [], totalCount: 0 };
    bucket.items.push(item);
    bucket.totalCount += getCount(item);
    bucketMap.set(item.word, bucket);
  }

  const sections: AdminWordSection<T>[] = [];
  for (const word of groupDef.words) {
    const bucket = bucketMap.get(word);
    if (bucket) {
      sections.push({ word, items: bucket.items, totalCount: bucket.totalCount });
      bucketMap.delete(word);
    }
  }
  for (const [word, bucket] of bucketMap) {
    sections.push({ word, items: bucket.items, totalCount: bucket.totalCount });
  }
  return sections;
}

export function getWordTotalMap<T extends { word: string }>(
  items: T[],
  getCount: (item: T) => number,
): Map<string, number> {
  const map = new Map<string, number>();
  for (const item of items) {
    map.set(item.word, (map.get(item.word) ?? 0) + getCount(item));
  }
  return map;
}
