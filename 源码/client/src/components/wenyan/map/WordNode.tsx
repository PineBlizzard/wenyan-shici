import type { MasteryWordNode } from '@shared/api.interface';

/** 进度环半径与节点半径（viewBox 单位，360×360 画布缩到手机宽度后约等于 px）
 *  20 个节点等分半径 143 的圆，相邻间距约 44.6 单位：环画到 20、命中区放到 22，
 *  视觉上留一点缝，触控区仍 ≥44 单位。 */
export const NODE_RING_RADIUS = 20;
export const NODE_RADIUS = 15;

interface WordNodeProps {
  word: MasteryWordNode;
  x: number;
  y: number;
  /** 是否已经进入"显示进度"状态：先画 0，再切到真值才会有生长动画 */
  showProgress: boolean;
  onSelect: (word: string) => void;
}

const ringColor = (node: MasteryWordNode): string => {
  if (node.senseMastered === 0) return 'rgba(184,197,214,0.30)';
  if (node.senseTotal > 0 && node.senseMastered >= node.senseTotal) return '#2ECC71';
  return '#7B4FB8';
};

/**
 * 二级视图里的一个实词节点：外环 = 已掌握义项 ÷ 总义项，环内是实词本身。
 * 点击进词条页（只读投影，不产生作答记录）。
 */
const WordNode = ({ word, x, y, showProgress, onSelect }: WordNodeProps) => {
  const ratio = word.senseTotal > 0 ? word.senseMastered / word.senseTotal : 0;
  const circumference = 2 * Math.PI * NODE_RING_RADIUS;
  const dash = circumference * (showProgress ? ratio : 0);
  const ring = ringColor(word);

  return (
    <g
      role="link"
      tabIndex={0}
      aria-label={`${word.word}，已掌握 ${word.senseMastered}/${word.senseTotal} 个义项`}
      onClick={() => onSelect(word.word)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(word.word);
        }
      }}
      className="cursor-pointer focus:outline-none"
    >
      {/* 命中区：透明实心圆，保证小屏也够手指点 */}
      <circle cx={x} cy={y} r={22} fill="transparent" />
      <circle
        cx={x}
        cy={y}
        r={NODE_RING_RADIUS}
        fill="none"
        stroke="rgba(255,255,255,0.10)"
        strokeWidth={2.6}
      />
      <circle
        cx={x}
        cy={y}
        r={NODE_RING_RADIUS}
        fill="none"
        stroke={ring}
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeDasharray={`${dash} ${circumference}`}
        transform={`rotate(-90 ${x} ${y})`}
        style={{ transition: 'stroke-dasharray 520ms ease-out' }}
      />
      <circle cx={x} cy={y} r={NODE_RADIUS} fill="#16213E" />
      <text
        x={x}
        y={y}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={14.5}
        fontWeight={600}
        fill={word.senseMastered > 0 ? '#FFFFFF' : '#B8C5D6'}
      >
        {word.word}
      </text>
    </g>
  );
};

export default WordNode;
