import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import type { WorkBlockQuestion } from '@shared/api.interface';
import { backState } from '@/lib/back-target';
import QuestionAccordionCard from './QuestionAccordionCard';

/** 抽屉进退场时长（毫秒）；必须与下面 Tailwind 的 duration-[240ms] 保持一致 */
const DRAWER_TRANSITION_MS = 240;

/** 抽屉挂载后的防误触窗口：这段时间内不认「点遮罩」（触摸端合成 click 兜底，同 PetSheet 发版②验收 BUG-1 修法） */
const MASK_GUARD_MS = 350;

interface WorkQuestionDrawerProps {
  /** 为 null 时不渲染；传入即展开「本处出题」抽屉 */
  block: { questionIds: number[] } | null;
  /** 该块引用的题（已按 questionIds 顺序解析好） */
  questions: WorkBlockQuestion[];
  onClose: () => void;
}

/**
 * 篇目原文页的「本处出题」抽屉（R8-11）：点高亮句后的「N 题 ▾」弹出，
 * 逐题展示实词 / 题干 / 选项 / 答案 / 解析，不离开原文页。
 * 骨架照 WordSenseDrawer：fixed inset-0 z-40 + bg-black/60 遮罩 + max-w-[520px] 圆角上滑 240ms。
 * 遮罩用 onPointerDown 关闭（并带 350ms 防误触窗口），与 PetSheet 一致：
 * 触摸端抬手后浏览器补发的合成 click 不带 pointerdown，不会把刚弹出来的抽屉立刻关掉。
 */
const WorkQuestionDrawer = ({ block, questions, onClose }: WorkQuestionDrawerProps) => {
  const location = useLocation();
  const [shown, setShown] = useState(false);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  /** 本次展开的挂载时刻（Date.now()）：给「点遮罩」的 350ms 防误触窗口用 */
  const openedAtRef = useRef<number>(Date.now());

  // 进退场：`block` 是"是否挂载"的唯一判据；收起先播 240ms 退场动画，播完才调 onClose 卸载
  useEffect(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (!block) {
      setShown(false);
      closingRef.current = false;
      return undefined;
    }
    closingRef.current = false;
    openedAtRef.current = Date.now();
    // 先以"收起"形态挂一帧，再切到展开，过渡才会真的播出来（双 rAF 是给 iOS Safari 的余量）
    let second = 0;
    const first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(() => setShown(true));
    });
    return () => {
      window.cancelAnimationFrame(first);
      if (second) window.cancelAnimationFrame(second);
    };
  }, [block]);

  useEffect(
    () => () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    },
    [],
  );

  const requestClose = useCallback(
    (source: 'control' | 'mask' = 'control') => {
      // 退场动画期间连点遮罩、连按收起，只按一次处理，不叠加定时器
      if (closingRef.current) return;
      if (source === 'mask' && Date.now() - openedAtRef.current < MASK_GUARD_MS) return;
      closingRef.current = true;
      setShown(false);
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        onClose();
      }, DRAWER_TRANSITION_MS);
    },
    [onClose],
  );

  useEffect(() => {
    if (!block) return undefined;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [block, requestClose]);

  if (!block) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center">
      {/*
       * 遮罩：onPointerDown 关闭（只认落在遮罩自身、鼠标只认左键），
       * onClick 只接键盘激活（Enter / Space 触发的 click 的 detail 恒为 0）
       */}
      <button
        type="button"
        aria-label="关闭本处出题"
        onPointerDown={(event) => {
          if (event.currentTarget !== event.target) return;
          if (event.pointerType === 'mouse' && event.button !== 0) return;
          requestClose('mask');
        }}
        onClick={(event) => {
          if (event.detail === 0) requestClose();
        }}
        className={`absolute inset-0 cursor-default bg-black/60 backdrop-blur-[1px] transition-opacity duration-[240ms] ease-out motion-reduce:transition-none ${
          shown ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`本处出题（${questions.length} 题）`}
        className={`relative z-10 max-h-[min(70vh,520px)] w-full max-w-[520px] overflow-y-auto overscroll-contain rounded-t-2xl border-t border-white/15 bg-[#151823] px-4 pb-6 shadow-2xl transition-transform duration-[240ms] ease-out motion-reduce:transition-none ${
          shown ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        {/* 头部吸顶：题目列表可能很长，收起按钮不能随列表滚走 */}
        <div className="sticky top-0 z-10 -mx-4 bg-[#151823] px-4 pb-2 pt-3">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-bold">本处出题 · {questions.length} 题</h2>
              <p className="mt-0.5 text-xs text-wy-muted">
                原文高亮处的题目，点开可看选项、答案与解析
              </p>
            </div>
            <button
              type="button"
              onClick={() => requestClose()}
              aria-label="收起"
              className="flex min-h-10 shrink-0 items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-3 text-sm font-medium text-white transition-colors hover:bg-white/15"
            >
              <X className="size-4" />
              收起
            </button>
          </div>
        </div>

        {questions.length === 0 ? (
          <p className="rounded-lg border border-white/10 bg-white/5 px-3 py-4 text-center text-sm text-wy-muted">
            这处题目暂时取不到，请稍后重试。
          </p>
        ) : (
          <div className="space-y-2">
            {questions.map((item) => (
              <QuestionAccordionCard
                key={item.id}
                defaultExpanded
                header={
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-wy-primary/40 px-2 py-0.5 text-xs font-semibold text-white">
                      {item.word}
                    </span>
                    <span className="rounded-lg bg-white/10 px-2 py-0.5 text-xs font-semibold text-wy-muted">
                      题目 ID #{item.id}
                    </span>
                  </div>
                }
                stem={item.stem}
                options={item.options}
                answer={item.answer}
                explain={item.explain}
              >
                <Link
                  to={`/dictionary/${encodeURIComponent(item.word)}`}
                  state={backState(location)}
                  className="inline-flex min-h-9 items-center text-xs font-medium text-wy-primary-hover transition-colors hover:text-white"
                >
                  看实词「{item.word}」 ›
                </Link>
              </QuestionAccordionCard>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default WorkQuestionDrawer;
