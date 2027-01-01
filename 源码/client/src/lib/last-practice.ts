import dayjs from 'dayjs';
import {
  isPracticeMode,
  WORD_GROUPS,
  type PracticeMode,
} from '@shared/api.interface';

export interface LastPracticeConfigInput {
  mode: PracticeMode;
  groupNo?: number;
  word?: string;
  count: number;
}

export interface LastPracticeOwner {
  studentId: string;
  nickname: string;
  classId: string;
  classCode: string;
}

export interface LastPracticeConfig {
  mode: PracticeMode;
  groupNo: number | null;
  word: string | null;
  count: number;
  savedAt: string;
  studentId: string;
  nickname: string;
  classId: string;
  classCode: string;
}

const LAST_PRACTICE_KEY = 'wenyan_last_practice_config';

function isValidGroupNo(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    WORD_GROUPS.some((group) => group.groupNo === value)
  );
}

export function saveLastPracticeConfig(
  owner: LastPracticeOwner,
  input: LastPracticeConfigInput,
): void {
  if (!isPracticeMode(input.mode)) return;
  // R8-19（决策 212）：篇目练习没有 groupNo / word，写进来就是一张点开必报「练习范围不正确」的废卡
  if (input.mode === 'work') return;
  const count = Math.floor(Number(input.count));
  if (!Number.isInteger(count) || count < 1) return;
  if (input.mode === 'group' && !isValidGroupNo(input.groupNo)) return;
  if (input.mode === 'word' && !input.word?.trim()) return;
  if (
    input.mode === 'wrong_review' &&
    input.groupNo !== undefined &&
    !isValidGroupNo(input.groupNo)
  ) {
    return;
  }
  const config: LastPracticeConfig = {
    mode: input.mode,
    groupNo:
      input.groupNo !== undefined && isValidGroupNo(input.groupNo)
        ? input.groupNo
        : null,
    word: input.mode === 'word' ? String(input.word).trim() : null,
    count,
    savedAt: new Date().toISOString(),
    studentId: owner.studentId,
    nickname: owner.nickname,
    classId: owner.classId,
    classCode: owner.classCode,
  };
  localStorage.setItem(LAST_PRACTICE_KEY, JSON.stringify(config));
}

export function clearLastPracticeConfig(): void {
  localStorage.removeItem(LAST_PRACTICE_KEY);
}

export function loadLastPracticeConfig(
  owner: LastPracticeOwner,
): LastPracticeConfig | null {
  try {
    const raw = localStorage.getItem(LAST_PRACTICE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      clearLastPracticeConfig();
      return null;
    }
    const data = parsed as Partial<LastPracticeConfig>;
    const mode = typeof data.mode === 'string' ? data.mode : '';
    const count = Number(data.count);
    const savedAt = typeof data.savedAt === 'string' ? data.savedAt : '';
    if (
      !isPracticeMode(mode) ||
      // R8-19（决策 212）：work 永远不该出现在上次配置里（老版本写坏的存档直接清掉）
      mode === 'work' ||
      !Number.isInteger(count) ||
      count < 1 ||
      !savedAt ||
      !dayjs(savedAt).isValid()
    ) {
      clearLastPracticeConfig();
      return null;
    }
    if (
      data.studentId !== owner.studentId ||
      data.nickname !== owner.nickname ||
      data.classId !== owner.classId ||
      data.classCode !== owner.classCode
    ) {
      clearLastPracticeConfig();
      return null;
    }
    const groupNo = isValidGroupNo(data.groupNo) ? data.groupNo : null;
    const word =
      mode === 'word' && typeof data.word === 'string' && data.word.trim()
        ? data.word.trim()
        : null;
    if ((mode === 'group' && groupNo === null) || (mode === 'word' && word === null)) {
      clearLastPracticeConfig();
      return null;
    }
    return {
      mode,
      groupNo,
      word,
      count,
      savedAt,
      studentId: String(data.studentId),
      nickname: String(data.nickname),
      classId: String(data.classId),
      classCode: String(data.classCode),
    };
  } catch {
    clearLastPracticeConfig();
    return null;
  }
}

export function formatLastPracticeRelativeTime(iso: string): string {
  const date = dayjs(iso);
  if (!date.isValid()) return '';
  const now = dayjs();
  const seconds = Math.max(0, now.diff(date, 'second'));
  if (seconds < 60) return '刚刚';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} 天前`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} 个月前`;
  return `${Math.floor(months / 12)} 年前`;
}

export function getLastPracticeCardTitle(config: LastPracticeConfig): string {
  if (config.mode === 'group') {
    return `继续：第 ${config.groupNo ?? ''} 组 · ${config.count} 题`;
  }
  if (config.mode === 'word') {
    return `继续：实词「${config.word ?? ''}」· ${config.count} 题`;
  }
  if (config.mode === 'wrong_review') {
    const scope = config.groupNo ? `第 ${config.groupNo} 组` : '全部错题';
    return `继续：错题重做 · ${scope} · ${config.count} 题`;
  }
  return `继续：全部实词随机 · ${config.count} 题`;
}

export function getLastPracticeTarget(config: LastPracticeConfig): string {
  const params = new URLSearchParams();
  params.set('mode', config.mode);
  if (config.mode === 'wrong_review') {
    if (config.groupNo) params.set('groupId', String(config.groupNo));
  } else if (config.mode === 'group' && config.groupNo) {
    params.set('groupId', String(config.groupNo));
  } else if (config.mode === 'word' && config.word) {
    params.set('word', config.word);
  }
  params.set('count', String(config.count));
  return config.mode === 'wrong_review'
    ? `/wrong-review?${params.toString()}`
    : `/amount?${params.toString()}`;
}
