import type { MasteryGroupNode } from '@shared/api.interface';

/**
 * 掌握地图一级视图的六个区块（R5-4）。
 *
 * 为什么手写 path 而不是用图表库：六个区块是"地图"，不是数据图；
 * 而且 375px 的屏幕上要保证每块都是 ≥44px 的触控区，手写坐标最省事、零依赖。
 * 坐标基于 viewBox 0 0 360 452，六块互不重叠，留白给组名与分数。
 */
const REGION_SHAPES = [
  {
    path: 'M40,26 L150,16 L186,64 L168,126 L64,132 L22,86 Z',
    cx: 102,
    cy: 74,
  },
  {
    path: 'M212,44 L318,26 L348,84 L318,140 L224,132 L196,88 Z',
    cx: 272,
    cy: 86,
  },
  {
    path: 'M26,176 L128,158 L176,206 L160,272 L56,278 L14,226 Z',
    cx: 98,
    cy: 220,
  },
  {
    path: 'M212,186 L322,172 L350,232 L320,288 L222,282 L192,232 Z',
    cx: 272,
    cy: 232,
  },
  {
    path: 'M40,318 L146,302 L190,352 L170,424 L62,430 L22,372 Z',
    cx: 104,
    cy: 368,
  },
  {
    path: 'M210,326 L320,310 L350,372 L318,432 L216,426 L188,376 Z',
    cx: 272,
    cy: 372,
  },
] as const;

export interface RegionTone {
  fill: string;
  stroke: string;
  dashed: boolean;
}

/**
 * 掌握度 → 色阶。只用深色板里已有的紫/绿/黄/红，不引入新色，
 * 也不用 SVG filter 发光（低端机掉帧）。
 */
export function regionTone(group: MasteryGroupNode): RegionTone {
  if (group.startedWordCount === 0) {
    return {
      fill: 'rgba(255,255,255,0.04)',
      stroke: 'rgba(184,197,214,0.35)',
      dashed: true,
    };
  }
  const ratio = group.senseTotal > 0 ? group.senseMastered / group.senseTotal : 0;
  if (ratio >= 0.95) {
    return { fill: 'rgba(46,204,113,0.20)', stroke: '#2ECC71', dashed: false };
  }
  if (ratio >= 0.67) {
    return { fill: 'rgba(123,79,184,0.26)', stroke: '#7B4FB8', dashed: false };
  }
  if (ratio >= 0.34) {
    return { fill: 'rgba(243,156,18,0.18)', stroke: '#F39C12', dashed: false };
  }
  return { fill: 'rgba(231,76,60,0.16)', stroke: '#E74C3C', dashed: false };
}

interface GroupRegionProps {
  group: MasteryGroupNode;
  index: number;
  onSelect: (groupNo: number) => void;
}

const GroupRegion = ({ group, index, onSelect }: GroupRegionProps) => {
  const shape = REGION_SHAPES[index % REGION_SHAPES.length];
  const tone = regionTone(group);
  const started = group.startedWordCount > 0;
  const gap = group.wordCount - group.masteredWordCount;

  return (
    <g
      role="link"
      tabIndex={0}
      aria-label={`第 ${group.groupNo} 组 ${group.name}，已掌握 ${group.masteredWordCount}/${group.wordCount} 词`}
      onClick={() => onSelect(group.groupNo)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(group.groupNo);
        }
      }}
      className="cursor-pointer focus:outline-none"
    >
      <path
        d={shape.path}
        fill={tone.fill}
        stroke={tone.stroke}
        strokeWidth={1.6}
        strokeLinejoin="round"
        strokeDasharray={tone.dashed ? '6 6' : undefined}
      />
      <text
        x={shape.cx}
        y={shape.cy - 20}
        textAnchor="middle"
        fontSize={11}
        fill="#B8C5D6"
      >
        第 {group.groupNo} 组 · {group.wordRange}
      </text>
      <text
        x={shape.cx}
        y={shape.cy + 2}
        textAnchor="middle"
        fontSize={14.5}
        fontWeight={700}
        fill="#FFFFFF"
      >
        掌握 {group.masteredWordCount}/{group.wordCount}
      </text>
      <text
        x={shape.cx}
        y={shape.cy + 22}
        textAnchor="middle"
        fontSize={10.5}
        fill={started ? '#B8C5D6' : 'rgba(184,197,214,0.7)'}
      >
        {started ? `还差 ${gap} 词 · 错 ${group.wrongTimes} 次` : '未开始'}
      </text>
    </g>
  );
};

export default GroupRegion;
