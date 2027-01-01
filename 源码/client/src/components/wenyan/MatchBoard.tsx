import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import type { MatchPairResult, MatchScreen } from '@shared/api.interface';
import { cn } from '@/lib/utils';
import { hapticTap } from '@/lib/haptics';
import { buildMatchArc, type MatchArc } from '@/lib/match-geometry';

interface MatchBoardProps {
  screen: MatchScreen;
  /** 例句下标 → 义项文本；一对一占用由父组件维护 */
  links: Record<number, string>;
  selectedLeft: number | null;
  /** 提交后才有：逐对结果（按 questionId 对回去） */
  results: MatchPairResult[] | null;
  /** 提交中 / 已提交：整盘锁住，只可读 */
  locked?: boolean;
  onPickLeft: (index: number) => void;
  onPickRight: (sense: string) => void;
}

/** 例句里被考的实词高亮（决策 106）：按 `word` 运行时切，不存字符偏移 */
const HighlightedSentence = ({ text, word }: { text: string; word: string }) => {
  if (!word) return <>{text}</>;
  const parts = text.split(word);
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {part}
          {index < parts.length - 1 ? <mark className="wy-match-hl">{word}</mark> : null}
        </Fragment>
      ))}
    </>
  );
};

/**
 * 义项配对棋盘（方案 5.1–5.3，交互按 D 方案样张 v3）。
 *
 * 只负责"长什么样 + 用户点了谁"，判定一律用服务端回来的 `results`：
 * - 左列例句完整换行（`overflow-wrap:anywhere`），出处 10.5px 灰字贴句下；
 * - 右列义项，一对一占用，已占用的行文字压暗；
 * - 弧线端点每次 `getBoundingClientRect()` 现算，`ResizeObserver` 盯棋盘尺寸，
 *   旋转、键盘弹起、字体加载完都重算（A23 专测）。
 */
const MatchBoard = ({
  screen,
  links,
  selectedLeft,
  results,
  locked = false,
  onPickLeft,
  onPickRight,
}: MatchBoardProps) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const leftRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const rightRefs = useRef(new Map<string, HTMLButtonElement>());
  const [arcs, setArcs] = useState<MatchArc[]>([]);

  // questionId 对结果：左列每一句只知道自己的题号
  const resultById = new Map<number, MatchPairResult>();
  for (const item of results ?? []) resultById.set(item.questionId, item);
  // 行状态只表达"这条线判得对不对"，不额外标"某句的正解"（决策 131）：
  // 5 句 × 5 义项、一对一占用，提交时 5 个义项必然全被连上，
  // 所以"没人连的正确义项"这一态在结构上不可能出现；硬标只会让一行同时红又绿。
  // 正解由页面下方的「第 N 句应连「X」」文字给。

  const measure = useCallback(() => {
    const board = boardRef.current;
    if (!board) return;
    const boardRect = board.getBoundingClientRect();
    // 首帧 / 隐藏标签页里宽度是 0，别拿 0 去算坐标（会画出一条压在最上边的线）
    if (!boardRect.width || !boardRect.height) return;
    const next: MatchArc[] = [];
    for (const [rawIndex, sense] of Object.entries(links)) {
      const index = Number(rawIndex);
      const leftEl = leftRefs.current[index];
      const rightEl = rightRefs.current.get(sense);
      if (!leftEl || !rightEl) continue;
      const item = resultById.get(screen.examples[index]?.questionId ?? -1);
      next.push(
        buildMatchArc(
          index,
          boardRect,
          leftEl.getBoundingClientRect(),
          rightEl.getBoundingClientRect(),
          item ? (item.isCorrect ? 'hit' : 'miss') : 'pending',
        ),
      );
    }
    setArcs(next);
    // resultById 每次渲染都是新 Map，不进依赖；它的内容只由 results 决定
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [links, results, screen]);

  useEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(board);
    // 行是棋盘的子节点，高度变化会改变棋盘高度 → 上面那个 observer 已经覆盖；
    // 但列内重排不改变棋盘尺寸时（宽度不变、总高不变、行高互换）也要重算一次，
    // 这种情形只有字体加载完会碰到，单独接一次。
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => measure());
    }
    const handleViewport = () => measure();
    window.addEventListener('resize', handleViewport);
    window.addEventListener('orientationchange', handleViewport);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', handleViewport);
      window.removeEventListener('orientationchange', handleViewport);
    };
  }, [measure]);

  const ownerOf = new Map<string, number>();
  for (const [rawIndex, sense] of Object.entries(links)) {
    ownerOf.set(sense, Number(rawIndex));
  }

  return (
    <div ref={boardRef} className="wy-match-board">
      <div className="wy-match-col">
        {screen.examples.map((example, index) => {
          const item = resultById.get(example.questionId);
          const linked = links[index] !== undefined;
          return (
            <button
              key={example.questionId}
              type="button"
              ref={(el) => {
                leftRefs.current[index] = el;
              }}
              aria-pressed={selectedLeft === index}
              aria-label={`例句 ${index + 1}：${example.example}`}
              onClick={() => {
                if (locked) return;
                hapticTap();
                onPickLeft(index);
              }}
              className={cn(
                'wy-match-row',
                selectedLeft === index && 'wy-match-row--sel',
                linked && !item && 'wy-match-row--linked',
                item && (item.isCorrect ? 'wy-match-row--hit' : 'wy-match-row--miss'),
              )}
            >
              <span className="wy-match-sentence">
                <HighlightedSentence text={example.example} word={screen.word} />
              </span>
              {example.source ? (
                <span className="wy-match-source">—— {example.source}</span>
              ) : null}
              <span
                className={cn(
                  'wy-match-dot wy-match-dot--left',
                  item
                    ? item.isCorrect
                      ? 'wy-match-dot--hit'
                      : 'wy-match-dot--miss'
                    : linked && 'wy-match-dot--pending',
                )}
              />
            </button>
          );
        })}
      </div>

      <div aria-hidden="true" />

      <div className="wy-match-col">
        {screen.senses.map((sense) => {
          const owner = ownerOf.get(sense);
          const item =
            owner === undefined
              ? undefined
              : resultById.get(screen.examples[owner]?.questionId ?? -1);
          const occupied = owner !== undefined;
          return (
            <button
              key={sense}
              type="button"
              ref={(el) => {
                if (el) rightRefs.current.set(sense, el);
                else rightRefs.current.delete(sense);
              }}
              aria-pressed={occupied}
              aria-label={`义项：${sense}`}
              onClick={() => {
                if (locked) return;
                hapticTap();
                onPickRight(sense);
              }}
              className={cn(
                'wy-match-row',
                occupied && !item && 'wy-match-row--linked',
                item && (item.isCorrect ? 'wy-match-row--hit' : 'wy-match-row--miss'),
                occupied && !results && 'opacity-60',
              )}
            >
              <span className="wy-match-sense">{sense}</span>
              <span
                className={cn(
                  'wy-match-dot wy-match-dot--right',
                  item
                    ? item.isCorrect
                      ? 'wy-match-dot--hit'
                      : 'wy-match-dot--miss'
                    : occupied && 'wy-match-dot--pending',
                )}
              />
            </button>
          );
        })}
      </div>

      {/* 不给 width/height/viewBox：盒子由 `inset:0` 直接等于棋盘，用户坐标即 px，
          尺寸永远跟着棋盘走。写了 width/height 属性就会把测量值钉死在元素上，
          一旦某一帧算错（旋转、键盘弹起、隐藏标签页里宽度为 0），
          这条 100% 宽的绝对定位层就会比棋盘宽，凭空撑出一条横向滚动。 */}
      <svg className="wy-match-arcs" aria-hidden="true">
        {arcs.map((arc) => (
          <path
            key={arc.key}
            d={arc.d}
            className={cn(
              'wy-match-arc',
              arc.state === 'hit' && 'wy-match-arc--hit',
              arc.state === 'miss' && 'wy-match-arc--miss',
            )}
          />
        ))}
      </svg>
    </div>
  );
};

export default MatchBoard;
