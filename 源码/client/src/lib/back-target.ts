import { useLocation } from 'react-router-dom';

/**
 * 返回目标（决策 110）。
 *
 * 背景：`PageShell` 的 `backTo` 是写死的字符串，`DictionaryWordPage` 固定回
 * `/dictionary`，而它被 7 处链入（词典、答题抽屉、地图二级、我的统计、练习详情、
 * 错题本）—— 从哪儿点进去都回词典。
 *
 * 口径：**返回目标优先取来源页**（`location.state.from`），`backTo` 只作兜底；
 * **不用 `navigate(-1)`** —— 从外链/扫码直接进来时，`-1` 会把人退出站点。
 */
export interface BackState {
  from?: string;
}

const normalize = (value: unknown): string | null => {
  // 只认站内路径：既防外链注入，也防 `//evil.com` 被当成协议相对地址
  if (typeof value !== 'string') return null;
  if (!value.startsWith('/') || value.startsWith('//')) return null;
  return value;
};

/** 取「该回哪去」：来源页优先，没来源或来源就是当前页时用兜底 */
export const useBackTarget = (fallback: string): string => {
  const location = useLocation();
  const state = location.state as BackState | null;
  const from = normalize(state?.from);
  if (!from) return fallback;
  const here = `${location.pathname}${location.search}`;
  return from === here ? fallback : from;
};

/** 链出时带上来源页，供 `useBackTarget` 读取 */
export const backState = (location: {
  pathname: string;
  search?: string;
}): BackState => ({ from: `${location.pathname}${location.search ?? ''}` });
