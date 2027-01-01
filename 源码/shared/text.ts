export const CLASS_CODE_MAX_LENGTH = 32;
export const NICKNAME_MAX_LENGTH = 20;

const INVISIBLE_CHARS_RE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF]/g;
const TRIM_WHITESPACE_RE = /^[\s\u00A0\u3000]+|[\s\u00A0\u3000]+$/g;

export function stripInvisibleChars(value: string): string {
  return value.replace(INVISIBLE_CHARS_RE, '');
}

export function normalizeTextInput(value: unknown): string {
  return stripInvisibleChars(String(value ?? '')).replace(TRIM_WHITESPACE_RE, '');
}

const COMBINING_MARK_RE = /^\p{Mark}$/u;
const VARIATION_SELECTOR_RE = /^[\uFE00-\uFE0F]$/u;
const REGIONAL_INDICATOR_RE = /^[\u{1F1E6}-\u{1F1FF}]$/u;

function segmentGraphemes(value: string): string[] {
  const codePoints = Array.from(value);
  const clusters: string[] = [];
  let current = '';
  for (let i = 0; i < codePoints.length; i += 1) {
    const codePoint = codePoints[i];
    const previous = codePoints[i - 1] ?? '';
    const joinsPrevious =
      !!current &&
      (codePoint === '\u200D' ||
        previous === '\u200D' ||
        COMBINING_MARK_RE.test(codePoint) ||
        VARIATION_SELECTOR_RE.test(codePoint) ||
        (REGIONAL_INDICATOR_RE.test(previous) &&
          REGIONAL_INDICATOR_RE.test(codePoint)));
    if (joinsPrevious) {
      current += codePoint;
    } else {
      if (current) clusters.push(current);
      current = codePoint;
    }
  }
  if (current) clusters.push(current);
  return clusters;
}

export function graphemeLength(value: string): number {
  return segmentGraphemes(value).length;
}

export function truncateGraphemes(value: string, maxLength: number): string {
  return segmentGraphemes(value).slice(0, maxLength).join('');
}

export interface TextValidationResult {
  ok: boolean;
  value: string;
  message: string;
}

export function validateClassCode(raw: unknown): TextValidationResult {
  const rawText = String(raw ?? '');
  const cleaned = stripInvisibleChars(rawText);
  const value = cleaned.replace(TRIM_WHITESPACE_RE, '');
  if (!value) {
    return {
      ok: false,
      value,
      message: cleaned.length > 0 ? '班级码不能只有空格' : '请输入班级码',
    };
  }
  if (graphemeLength(value) > CLASS_CODE_MAX_LENGTH) {
    return {
      ok: false,
      value,
      message: `班级码最多 ${CLASS_CODE_MAX_LENGTH} 个字符`,
    };
  }
  return { ok: true, value, message: '' };
}

export function validateNickname(raw: unknown): TextValidationResult {
  const rawText = String(raw ?? '');
  const cleaned = stripInvisibleChars(rawText);
  const value = cleaned.replace(TRIM_WHITESPACE_RE, '');
  if (!value) {
    return {
      ok: false,
      value,
      message: cleaned.length > 0 ? '昵称不能只有空格' : '请输入昵称',
    };
  }
  if (!/[\p{L}\p{N}]/u.test(value)) {
    return {
      ok: false,
      value,
      message: '昵称不能只有空白和符号，请至少输入一个文字或数字',
    };
  }
  if (graphemeLength(value) > NICKNAME_MAX_LENGTH) {
    return {
      ok: false,
      value,
      message: `昵称最多 ${NICKNAME_MAX_LENGTH} 个字`,
    };
  }
  return { ok: true, value, message: '' };
}
