/**
 * 义项配对的连线几何（方案 5.2）。
 *
 * 端点**每次现算**：行高是自适应的（例句换行行数不同），屏幕旋转、键盘弹起、
 * 字体加载完都会让行高变一次，任何"渲染时算一次存下来"的做法都会错位。
 * 所以这里只提供纯函数，测量与重算交给 `MatchBoard` 的 ResizeObserver。
 *
 * 坐标系一律是**相对棋盘左上角**的 px，和 SVG 的 viewBox 同尺度，不做缩放换算。
 */

/** 中缝宽度：与 `index.css` 的 `grid-template-columns` 里那 26px 是同一个数 */
export const MATCH_MID_GAP = 26;

export type MatchArcState = 'pending' | 'hit' | 'miss';

export interface MatchArc {
  /** 例句下标，作 React key（一屏内一句只连一条线） */
  key: number;
  /** SVG path 的 `d` */
  d: string;
  state: MatchArcState;
}

const round = (value: number): number => Math.round(value * 10) / 10;

/**
 * 一条从例句行右缘连到义项行左缘的三次贝塞尔。
 *
 * 控制点取两端水平中点各一个，保证曲线在中缝里竖直穿过——中缝就是为它留的
 * 26px，所以曲线不会压到左右任何一侧的文字。
 */
export function buildMatchArc(
  key: number,
  board: DOMRect,
  from: DOMRect,
  to: DOMRect,
  state: MatchArcState,
): MatchArc {
  const x1 = round(from.right - board.left);
  const y1 = round(from.top - board.top + from.height / 2);
  const x2 = round(to.left - board.left);
  const y2 = round(to.top - board.top + to.height / 2);
  const mx = round((x1 + x2) / 2);
  return {
    key,
    state,
    d: `M${x1} ${y1} C${mx} ${y1},${mx} ${y2},${x2} ${y2}`,
  };
}
