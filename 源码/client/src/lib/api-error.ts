/**
 * 从接口错误中取出给用户看的文案（catch、toast.error、页面错误态统一用它）。
 *
 * 后端异常结构：{ error: { code, message, fieldErrors?: { 字段: ['错误'] } } }，顶层没有 message。
 * 读取顺序：后端业务文案 / fieldErrors → 超时 → 离线或无响应 → 5xx → 调用方兜底文案。
 * 不读 axios 的 error.message（它是 "Request failed with status code 400" 这类英文）。
 */
interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    fieldErrors?: Record<string, string[] | undefined>;
  };
}

interface ApiErrorLike {
  code?: string;
  message?: string;
  response?: {
    status?: number;
    data?: ApiErrorBody;
  };
}

const TIMEOUT_MESSAGE = '请求超时，网络慢的时候可以稍等再试';
const NETWORK_MESSAGE = '网络好像断了，检查一下网络再试';
const SERVER_MESSAGE = '服务暂时不可用，稍后重试';

const GENERIC_SERVER_MESSAGES = [
  'internal server error',
  'bad gateway',
  'service unavailable',
  'gateway timeout',
];

function isTimeoutError(error: ApiErrorLike): boolean {
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return true;
  return typeof error.message === 'string' && /timeout/i.test(error.message);
}

export function getApiErrorMessage(
  error: unknown,
  fallback = '操作失败，请稍后重试',
): string {
  if (typeof error !== 'object' || error === null) return fallback;
  const apiError = error as ApiErrorLike;
  const detail = apiError.response?.data?.error;
  const status = apiError.response?.status;

  if (typeof detail?.message === 'string' && detail.message.trim()) {
    const message = detail.message.trim();
    const isGenericServerText =
      typeof status === 'number' &&
      status >= 500 &&
      GENERIC_SERVER_MESSAGES.includes(message.toLowerCase());
    if (!isGenericServerText) return message;
  }

  for (const messages of Object.values(detail?.fieldErrors ?? {})) {
    const first = Array.isArray(messages)
      ? messages.find((m) => typeof m === 'string' && m.trim())
      : undefined;
    if (first) return first;
  }

  if (isTimeoutError(apiError)) return TIMEOUT_MESSAGE;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return NETWORK_MESSAGE;
  }
  if (!apiError.response) return NETWORK_MESSAGE;
  if (typeof status === 'number' && status >= 500) return SERVER_MESSAGE;

  return fallback;
}
