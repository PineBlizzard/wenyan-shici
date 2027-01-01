/**
 * 触感反馈（决策 112）。
 *
 * 只有安卓 Chrome / 部分安卓内嵌浏览器支持 `navigator.vibrate`；
 * **iOS Safari 与多数微信 / 飞书 WebView 不支持，那里没有振动属正常**，
 * 视觉兜底在 `OptionButton` 的 `active:scale-[0.985]` + 边框提亮上。
 *
 * 时长口径（方案 2.4）：按下 10ms；答对 `[0,10,30,18]`；答错 `[0,24,40,24]`。
 * 不要写 ≥30ms 的连续长振，系统会当异常处理。
 */
type HapticPattern = number | number[];

const canVibrate = (): boolean =>
  typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

const buzz = (pattern: HapticPattern): void => {
  if (!canVibrate()) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // 被策略拦掉就静默跳过：这是锦上添花，不能影响答题
  }
};

/** 按下选项 */
export const hapticTap = (): void => buzz(10);

/** 答对 */
export const hapticCorrect = (): void => buzz([0, 10, 30, 18]);

/** 答错 */
export const hapticWrong = (): void => buzz([0, 24, 40, 24]);

/** 给验收/调试用：当前环境到底能不能振 */
export const hapticsSupported = canVibrate;
