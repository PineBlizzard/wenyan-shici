import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Navigate,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BookOpen, ChevronLeft, ChevronRight, MapPinOff, Play } from 'lucide-react';

import { wenyan } from '@client/src/api';
import type {
  WorkAnchorMatch,
  WorkBlockQuestion,
  WorkDetail,
  WorkQuestionBlock,
} from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { STALE_TIME } from '@/lib/query-options';
import { beginPractice, buildResumeQuizState } from '@/lib/quiz-flow';
import { loadQuizState, saveQuizState } from '@/lib/wenyan';
import { useStudentSession } from '@/hooks/use-student-session';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import PrimaryButton from '@/components/wenyan/PrimaryButton';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import WorkQuestionDrawer from '@/components/wenyan/WorkQuestionDrawer';

/** 稳定空数组：blocks 没拿到时引用不变，避免 memo/effect 每渲染重算 */
const EMPTY_BLOCKS: WorkQuestionBlock[] = [];

interface Paragraph {
  text: string;
  /** 该段在 fullText 里的起始偏移（段落之间以 \n 连接，偏移要含分隔符） */
  start: number;
}

/** 按 \n 切段并算出每段在全文里的绝对偏移 —— 锚点是绝对偏移，必须换算到段内 */
function splitParagraphs(fullText: string): Paragraph[] {
  const paragraphs: Paragraph[] = [];
  let cursor = 0;
  for (const text of fullText.split('\n')) {
    paragraphs.push({ text, start: cursor });
    cursor += text.length + 1;
  }
  return paragraphs;
}

/**
 * 与某段相交的高亮块（绝对偏移 → 段内下标）。
 * 服务端保证 blocks 区间两两不重叠、按 start 升序；跨段的块在每段各画一段，
 * `endsHere` 只在最后一段为真 —— 「N 题 ▾」chip 只挂一次，不会一段一个。
 */
interface BlockSlice {
  blockIndex: number;
  from: number;
  to: number;
  endsHere: boolean;
}

/**
 * 把一段文字里的出题句渲染成金底 <mark>，并在块尾紧跟「N 题 ▾」chip。
 * - 普通块：bg-wy-gold 金底 + 深色字；当前题所在块再加 ring-2 ring-white/85。
 * - 只有 chip 是按钮（点了开「本处出题」抽屉），mark 本体不绑 click，方便长按选中文本。
 */
function renderParagraph(
  paragraph: Paragraph,
  blocks: WorkQuestionBlock[],
  currentBlockIndexes: ReadonlySet<number>,
  activeBlockIndex: number | null,
  onOpenBlock: (blockIndex: number) => void,
): ReactNode[] {
  const paragraphEnd = paragraph.start + paragraph.text.length;
  const slices: BlockSlice[] = [];
  blocks.forEach((block, blockIndex) => {
    if (block.end <= paragraph.start || block.start >= paragraphEnd) return;
    const from = Math.max(block.start, paragraph.start) - paragraph.start;
    const to = Math.min(block.end, paragraphEnd) - paragraph.start;
    if (to > from) {
      slices.push({ blockIndex, from, to, endsHere: block.end <= paragraphEnd });
    }
  });
  if (slices.length === 0) return [paragraph.text];

  slices.sort((a, b) => a.from - b.from || a.to - b.to);

  const nodes: ReactNode[] = [];
  let cursor = 0;
  slices.forEach((slice) => {
    // 防御：万一有重叠，跳过已经被前一个块画掉的部分
    if (slice.to <= cursor) return;
    const from = Math.max(slice.from, cursor);
    if (from > cursor) nodes.push(paragraph.text.slice(cursor, from));

    const block = blocks[slice.blockIndex];
    const isCurrent = currentBlockIndexes.has(slice.blockIndex);
    nodes.push(
      <mark
        key={`b-${slice.blockIndex}-${from}`}
        data-block={slice.blockIndex}
        className={`rounded-[4px] bg-wy-gold px-0.5 font-medium text-[#1A1A2E] ${
          isCurrent ? 'font-semibold ring-2 ring-white/85' : ''
        }`}
      >
        {paragraph.text.slice(from, slice.to)}
      </mark>,
    );

    if (slice.endsHere && block) {
      const count = block.questionIds.length;
      const isActive = slice.blockIndex === activeBlockIndex;
      nodes.push(
        <button
          key={`c-${slice.blockIndex}`}
          type="button"
          onClick={() => onOpenBlock(slice.blockIndex)}
          aria-label={`查看本处题目（${count} 题）`}
          className={`ml-0.5 inline-flex min-h-6 select-none items-center rounded-md border px-1.5 align-middle text-[11px] font-semibold leading-none transition-colors ${
            isActive
              ? 'border-wy-gold bg-wy-gold text-[#1A1A2E]'
              : 'border-wy-gold/50 bg-wy-gold/15 text-wy-gold active:bg-wy-gold/30'
          }`}
        >
          {count > 1 ? `${count} 题 ▾` : '▾'}
        </button>,
      );
    }
    cursor = slice.to;
  });
  if (cursor < paragraph.text.length) nodes.push(paragraph.text.slice(cursor));
  return nodes;
}

/**
 * 单篇全文页（方案 18–21 节第七轮 B 侧；第八轮 R8-11 改版）
 *
 * - 原文页内直接标出全篇出题句（金底高亮块）：`GET /api/works/:id/question-anchors`；
 *   0 块（如《汉书》选段）不显示「出题句 0 处」，整篇就是纯原文。
 * - 每个高亮块尾挂「N 题 ▾」chip（单题只显示「▾」）→ 打开 WorkQuestionDrawer 看本处出题。
 * - 带 `?qid=` 时才问这一题的锚点：定位条「第 n/N 处」+ 上一处 / 下一处照旧，
 *   当前题命中的块额外加白 ring。level 5 不显示 n/N，只给一句说明；quote 为空连定位条都不给。
 * - 译文与原文同页、按段折叠（默认全收起），段下「译文 ▾ / 收起译文 ▴」，顶部可一键全部展开 / 收起。
 * - 底部「练这一篇（N 题）」：mode='work'，整篇全量，不进「上次配置卡」；
 *   已有未完成练习时与其它入口一致，提示后带去 /quiz 续做。
 * - 全文为空（该篇尚未补内容）降级成一行说明，不报错。
 */
const WorkPage = () => {
  const session = useStudentSession();
  const location = useLocation();
  const navigate = useNavigate();
  const params = useParams();
  const [searchParams] = useSearchParams();
  const [current, setCurrent] = useState(0);
  /** 当前展开的「本处出题」块下标（null = 抽屉未打开） */
  const [activeBlockIndex, setActiveBlockIndex] = useState<number | null>(null);
  /** 已展开译文的段下标（默认全收起；换篇清空） */
  const [openTranslations, setOpenTranslations] = useState<Set<number>>(
    () => new Set(),
  );
  const scrolledFor = useRef<string>('');

  const workId = Number(params.id);
  const questionId = Number(searchParams.get('qid') ?? '') || null;
  const backTo = (location.state as { backTo?: string } | null)?.backTo ?? '/dictionary?tab=works';
  const workIdValid = Number.isFinite(workId) && workId > 0;

  const detailQuery = useQuery({
    queryKey: ['wenyan', 'work', workId],
    queryFn: () => wenyan.fetchWorkDetail(workId),
    enabled: workIdValid,
    staleTime: STALE_TIME.workDetail,
  });

  // R8-11：全篇出题句高亮块（与 detail 并行拉，谁先到先渲染）
  const blocksQuery = useQuery({
    queryKey: ['wenyan', 'workBlocks', workId],
    queryFn: () => wenyan.fetchWorkQuestionAnchors(workId),
    enabled: workIdValid,
    staleTime: STALE_TIME.workDetail,
  });

  const anchorQuery = useQuery({
    queryKey: ['wenyan', 'workAnchor', workId, questionId],
    queryFn: () => wenyan.fetchWorkAnchors(workId, questionId as number),
    enabled: !!questionId && detailQuery.isSuccess,
    staleTime: STALE_TIME.workDetail,
  });

  // 练这一篇（R8-19 决策 212）：流程与 DictionaryWordPage 的「练这个字」一致 ——
  // 本机有未完成局 → 直接进 /quiz；服务端有未完成局 → 落成本地续做局再进；都没有才开新局
  const practiceMutation = useMutation({
    mutationFn: async (vars: { studentId: string; workId: number }) => {
      const activeQuiz = loadQuizState(vars.studentId);
      if (activeQuiz) {
        return { resumed: true };
      }
      const unfinished = await wenyan.fetchUnfinishedPractice(vars.studentId);
      if (unfinished) {
        const state = buildResumeQuizState(unfinished, vars.studentId);
        saveQuizState(state);
        return { resumed: true };
      }
      await beginPractice(vars.studentId, {
        mode: 'work',
        workId: vars.workId,
      });
      return { resumed: false };
    },
    retry: false,
    onSuccess: (result) => {
      if (result.resumed) {
        toast.info('当前有一次未完成的练习，先把它做完');
      }
      navigate('/quiz');
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '开始练习失败，请重试'));
    },
  });

  const detail: WorkDetail | undefined = detailQuery.data;
  const anchor = questionId ? anchorQuery.data : undefined;
  const matches: WorkAnchorMatch[] = useMemo(
    () => (anchor && anchor.level !== 5 ? anchor.matches : []),
    [anchor],
  );
  const blocks: WorkQuestionBlock[] = blocksQuery.data?.blocks ?? EMPTY_BLOCKS;

  const paragraphs = useMemo(
    () => (detail ? splitParagraphs(detail.fullText) : []),
    [detail],
  );
  const translationParagraphs = useMemo(
    () => (detail ? splitParagraphs(detail.translation) : []),
    [detail],
  );

  // 当前题（?qid=）命中的块下标：上一处 / 下一处换的是 matches 里的哪一处
  const hitBlockIndexes = useMemo(() => {
    if (matches.length === 0 || blocks.length === 0) return [] as number[];
    return matches.map((match) =>
      blocks.findIndex((block) => match.end > block.start && match.start < block.end),
    );
  }, [matches, blocks]);

  const currentBlockIndexes = useMemo(() => {
    const set = new Set<number>();
    hitBlockIndexes.forEach((index) => {
      if (index >= 0) set.add(index);
    });
    return set;
  }, [hitBlockIndexes]);

  // 可展开译文的段（原文段数内、译文非空）；「全部展开 / 收起」只覆盖这些段
  const translatableIndexes = useMemo(() => {
    const list: number[] = [];
    if (!detail || !detail.translation.trim()) return list;
    const pairCount = Math.min(paragraphs.length, translationParagraphs.length);
    for (let index = 0; index < pairCount; index += 1) {
      if (translationParagraphs[index].text.trim()) list.push(index);
    }
    return list;
  }, [detail, paragraphs, translationParagraphs]);

  const allTranslationsOpen =
    translatableIndexes.length > 0 &&
    translatableIndexes.every((index) => openTranslations.has(index));

  const activeBlock =
    activeBlockIndex !== null ? (blocks[activeBlockIndex] ?? null) : null;
  const drawerQuestions = useMemo(() => {
    if (!activeBlock) return [] as WorkBlockQuestion[];
    const map = new Map<number, WorkBlockQuestion>();
    (blocksQuery.data?.questions ?? []).forEach((item) => map.set(item.id, item));
    return activeBlock.questionIds
      .map((id) => map.get(id))
      .filter((item): item is WorkBlockQuestion => Boolean(item));
  }, [activeBlock, blocksQuery.data]);

  // 换题 / 换篇时把「当前处」复位到第一处
  useEffect(() => {
    setCurrent(0);
  }, [workId, questionId]);

  // 换篇：清掉上一层的抽屉选中块与译文展开状态
  useEffect(() => {
    setActiveBlockIndex(null);
    setOpenTranslations(new Set());
  }, [workId]);

  // 滚到当前这一处所在的块：只滚一次（同一处不重复抢滚动位置，学生手动滚上去不会被拽回来）
  useEffect(() => {
    if (!detail || matches.length === 0) return;
    // 块还没到就等它（最多等一个请求），否则第一次定位会落空且再也没机会滚
    if (!blocksQuery.isSuccess) return;
    const key = `${workId}-${questionId}-${current}`;
    if (scrolledFor.current === key) return;
    scrolledFor.current = key;
    const blockIndex = hitBlockIndexes[current] ?? -1;
    const target =
      blockIndex >= 0 ? document.querySelector(`[data-block="${blockIndex}"]`) : null;
    target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [
    detail,
    blocksQuery.isSuccess,
    matches.length,
    hitBlockIndexes,
    current,
    workId,
    questionId,
  ]);

  const handleOpenBlock = useCallback((blockIndex: number) => {
    setActiveBlockIndex(blockIndex);
  }, []);

  const handleCloseDrawer = useCallback(() => {
    setActiveBlockIndex(null);
  }, []);

  const toggleTranslation = (index: number) => {
    setOpenTranslations((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const handleToggleAllTranslations = () => {
    setOpenTranslations(
      allTranslationsOpen ? new Set<number>() : new Set<number>(translatableIndexes),
    );
  };

  if (!session) {
    return <Navigate to="/" replace />;
  }

  if (!workIdValid) {
    return (
      <PageShell title="篇目原文" backTo="/dictionary?tab=works">
        <Panel className="py-8 text-center">
          <p className="text-base font-semibold text-white">篇目编号无效</p>
          <p className="mt-2 text-sm text-wy-muted">请从词典的「按篇目」里重新选一篇。</p>
        </Panel>
      </PageShell>
    );
  }

  const handlePractice = () => {
    if (!detail || detail.questionIds.length === 0 || practiceMutation.isPending) {
      return;
    }
    practiceMutation.mutate({ studentId: session.studentId, workId });
  };

  const subtitle = detail
    ? [detail.dynasty, detail.author, detail.genre].filter(Boolean).join(' · ')
    : undefined;

  const hasFullText = !!detail && detail.fullText.trim().length > 0;
  const hasTranslation = !!detail && detail.translation.trim().length > 0;
  const pairCount = Math.min(paragraphs.length, translationParagraphs.length);
  const translationMismatch =
    hasFullText && hasTranslation && translationParagraphs.length !== paragraphs.length;

  return (
    <PageShell
      title={detail?.displayTitle ?? '篇目原文'}
      subtitle={subtitle || undefined}
      backTo={backTo}
    >
      {detailQuery.isLoading ? <LoadingSkeleton /> : null}

      {detailQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(detailQuery.error, '篇目加载失败，请重试')}
          onRetry={() => detailQuery.refetch()}
        />
      ) : null}

      {detail ? (
        <>
          <Panel className="mb-3 flex items-center justify-between gap-2 p-3">
            <p className="min-w-0 flex-1 text-xs leading-relaxed text-wy-muted">
              {detail.paragraphCount} 段 · {detail.charCount} 字 · 本篇{' '}
              {detail.questionIds.length} 题
              {detail.isExcerpt ? ' · 选段' : ''}
              {blocks.length > 0 ? (
                <>
                  {' · '}
                  <span className="text-wy-gold">出题句 {blocks.length} 处</span>
                </>
              ) : null}
            </p>
            {translatableIndexes.length > 0 ? (
              <button
                type="button"
                onClick={handleToggleAllTranslations}
                className="min-h-8 shrink-0 rounded-lg bg-white/8 px-2.5 text-xs font-medium text-wy-muted transition-colors hover:bg-white/15 hover:text-white"
              >
                {allTranslationsOpen ? '全部收起译文' : '全部展开译文'}
              </button>
            ) : null}
          </Panel>

          {/* 定位条：只在「这题有引文」时出现 */}
          {anchor && anchor.quote ? (
            anchor.level === 5 || anchor.total === 0 ? (
              <Panel className="mb-3 flex items-start gap-2 border-white/8 bg-white/3 p-3">
                <MapPinOff className="mt-0.5 size-4 shrink-0 text-wy-muted" />
                <p className="text-xs leading-relaxed text-wy-muted">
                  没能在本篇里定位到这一句（可能在选段之外），已从开头显示全文。
                </p>
              </Panel>
            ) : (
              <Panel className="mb-3 flex items-center justify-between gap-2 p-3">
                <p className="text-xs text-wy-muted">
                  第 <span className="tnum font-semibold text-wy-gold">{current + 1}</span>
                  <span className="tnum">/{matches.length}</span> 处
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCurrent((index) => Math.max(0, index - 1))}
                    disabled={current === 0}
                    className="inline-flex min-h-9 items-center gap-0.5 rounded-lg bg-white/8 px-2 text-xs text-white disabled:opacity-40"
                  >
                    <ChevronLeft className="size-3.5" />
                    上一处
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCurrent((index) => Math.min(matches.length - 1, index + 1))
                    }
                    disabled={current >= matches.length - 1}
                    className="inline-flex min-h-9 items-center gap-0.5 rounded-lg bg-white/8 px-2 text-xs text-white disabled:opacity-40"
                  >
                    下一处
                    <ChevronRight className="size-3.5" />
                  </button>
                </div>
              </Panel>
            )
          ) : null}

          {hasFullText ? (
            <Panel className="mb-3 space-y-3">
              {paragraphs.map((paragraph, index) => {
                const translationText = translationParagraphs[index]?.text ?? '';
                const translated =
                  index < pairCount && translationText.trim().length > 0;
                const expanded = translated && openTranslations.has(index);
                return (
                  <div key={index}>
                    <p className="text-[15px] leading-8 tracking-wide text-white/92">
                      {renderParagraph(
                        paragraph,
                        blocks,
                        currentBlockIndexes,
                        activeBlockIndex,
                        handleOpenBlock,
                      )}
                    </p>
                    {translated ? (
                      <>
                        <button
                          type="button"
                          onClick={() => toggleTranslation(index)}
                          aria-expanded={expanded}
                          className="mt-1 inline-flex min-h-7 items-center rounded-md px-1 text-[11px] text-wy-muted transition-colors hover:text-white"
                        >
                          {expanded ? '收起译文 ▴' : '译文 ▾'}
                        </button>
                        {expanded ? (
                          <p className="mt-1 border-l border-white/10 pl-3 text-sm leading-7 text-wy-muted">
                            {translationText}
                          </p>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                );
              })}
            </Panel>
          ) : (
            <Panel className="mb-3 py-8 text-center">
              <BookOpen className="mx-auto mb-2 size-6 text-wy-muted" />
              <p className="text-sm text-wy-muted">这篇的全文还没补上，先看译文或去答题。</p>
            </Panel>
          )}

          {translationMismatch ? (
            <p className="mb-3 px-1 text-[11px] leading-relaxed text-wy-muted">
              译文段数与原文不一致（{translationParagraphs.length}/{paragraphs.length}
              ），已按段序对齐前 {pairCount} 段
            </p>
          ) : null}

          {!hasTranslation ? (
            <p className="mb-3 px-1 text-[11px] leading-relaxed text-wy-muted">
              本文暂未收录译文
            </p>
          ) : null}

          {detail.notes ? (
            <Panel className="mb-3 border-white/8 bg-white/3 p-3">
              <p className="text-xs leading-relaxed text-wy-muted">{detail.notes}</p>
            </Panel>
          ) : null}

          <Panel className="text-xs leading-relaxed text-wy-muted">
            本篇共 {detail.questionIds.length} 题，答题时题目上方会出现「看原文」，点了会直接跳到对应那一句。
          </Panel>

          {detail.questionIds.length > 0 ? (
            <PrimaryButton
              className="mt-3 min-h-12 text-base"
              onClick={handlePractice}
              disabled={practiceMutation.isPending}
            >
              <Play className="size-4" />
              {practiceMutation.isPending
                ? '正在准备题目…'
                : `练这一篇（${detail.questionIds.length} 题）`}
            </PrimaryButton>
          ) : null}
        </>
      ) : null}

      <WorkQuestionDrawer
        block={activeBlock}
        questions={drawerQuestions}
        onClose={handleCloseDrawer}
      />
    </PageShell>
  );
};

export default WorkPage;
