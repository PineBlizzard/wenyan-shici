import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { wenyan } from '@client/src/api';
import type { DictionarySense, SenseMasteryItem } from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { backState } from '@/lib/back-target';
import { STALE_TIME } from '@/lib/query-options';

/** 抽屉进退场时长（毫秒）；必须与下面三处 Tailwind 的 duration-[240ms] 保持一致 */
const DRAWER_TRANSITION_MS = 240;

interface WordSenseDrawerProps {
  /** 为 null 时不渲染；传入实词即展开该词的义项速查 */
  word: string | null;
  studentId: string;
  onClose: () => void;
}

/**
 * 答题页内嵌词典速查抽屉：不离开当前题，看完收起即可继续作答。
 * 只展示义项与本人的答错次数，完整词条（例句、全部题目）仍走 /dictionary/:word。
 */
const WordSenseDrawer = ({ word, studentId, onClose }: WordSenseDrawerProps) => {
  const location = useLocation();
  const detailQuery = useQuery({
    queryKey: ['wenyan', 'dictionaryWord', word],
    queryFn: () => wenyan.fetchDictionaryWordDetail(String(word)),
    enabled: !!word,
    staleTime: STALE_TIME.dictionaryWord,
  });

  const masteryQuery = useQuery({
    queryKey: ['wenyan', 'senseMastery', studentId, word],
    queryFn: () => wenyan.fetchSenseMastery(studentId, String(word)),
    enabled: !!word && !!studentId,
    staleTime: STALE_TIME.senseMastery,
  });

  // 进退场：`shown` 只是 CSS 开关，`word` 仍是"是否挂载"的唯一判据。
  // 收起时先播放 240ms 退场动画，动画播完才真正调用 onClose 卸载。
  const [shown, setShown] = useState(false);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (!word) {
      setShown(false);
      closingRef.current = false;
      return undefined;
    }
    closingRef.current = false;
    // 先以"收起"形态挂一帧，再切到展开，过渡才会真的播出来。
    // 连等两帧是给 iOS Safari 留的余量：单帧有时拿不到初始样式，会直接闪到终点。
    let second = 0;
    const first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(() => setShown(true));
    });
    return () => {
      window.cancelAnimationFrame(first);
      if (second) window.cancelAnimationFrame(second);
    };
  }, [word]);

  useEffect(
    () => () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    },
    [],
  );

  const requestClose = useCallback(() => {
    // 退场动画期间连点遮罩、连按收起，只按一次处理，不叠加定时器
    if (closingRef.current) return;
    closingRef.current = true;
    setShown(false);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onClose();
    }, DRAWER_TRANSITION_MS);
  }, [onClose]);

  useEffect(() => {
    if (!word) return undefined;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [word, requestClose]);

  if (!word) return null;

  const masteryMap = new Map<string, SenseMasteryItem>();
  (masteryQuery.data?.items ?? []).forEach((item) => {
    masteryMap.set(item.answer, item);
  });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button
        type="button"
        aria-label="关闭词典速查"
        onClick={requestClose}
        className={`absolute inset-0 bg-black/60 backdrop-blur-[1px] transition-opacity duration-[240ms] ease-out motion-reduce:transition-none ${
          shown ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`实词「${word}」词典速查`}
        className={`relative z-10 max-h-[min(46vh,400px)] w-full max-w-[520px] overflow-y-auto overscroll-contain rounded-t-2xl border-t border-white/15 bg-[#151823] px-4 pb-5 shadow-2xl transition-transform duration-[240ms] ease-out motion-reduce:transition-none ${
          shown ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        {/* 头部吸顶：抽屉必须收起才能作答，收起按钮不能随义项列表滚走 */}
        <div className="sticky top-0 z-10 -mx-4 bg-[#151823] px-4 pb-2 pt-3">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-bold">{word}</h2>
              <p className="mt-0.5 text-xs text-wy-muted">
                {detailQuery.data
                  ? `${detailQuery.data.groupName} ${detailQuery.data.wordRange} · ${detailQuery.data.senseCount} 个义项`
                  : '正在读取词条…'}
              </p>
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label="收起"
              className="flex min-h-10 shrink-0 items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-3 text-sm font-medium text-white transition-colors hover:bg-white/15"
            >
              <X className="size-4" />
              收起
            </button>
          </div>

          <p className="mt-1.5 text-[11px] text-wy-muted">
            速查不会中断本次练习，收起后继续答题
          </p>
        </div>

        {detailQuery.isError ? (
          <p className="rounded-lg border border-wy-danger/40 bg-wy-danger/10 px-3 py-2 text-sm text-wy-danger">
            {getApiErrorMessage(detailQuery.error, '词条加载失败，请重试')}
          </p>
        ) : null}

        <div className="space-y-2">
          {(detailQuery.data?.senses ?? []).map((sense: DictionarySense) => {
            const mastery = masteryMap.get(sense.answer.trim());
            return (
              <div
                key={sense.answer}
                className="rounded-xl border border-white/10 bg-white/5 px-3 py-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 break-words text-sm font-medium leading-relaxed">
                    {sense.answer}
                  </p>
                  <span className="shrink-0 text-xs text-wy-muted">
                    考过 {sense.examCount} 次
                  </span>
                </div>
                {mastery && mastery.wrongTimes > 0 ? (
                  <p className="mt-1 text-xs font-medium text-wy-danger">
                    这个义项你错过 {mastery.wrongTimes} 次
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>

        <Link
          to={`/dictionary/${encodeURIComponent(word)}`}
          state={backState(location)}
          onClick={onClose}
          className="mt-3 flex min-h-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-sm text-white transition-colors hover:bg-white/10"
        >
          打开完整词条（含例句与全部题目）
        </Link>
      </div>
    </div>
  );
};

export default WordSenseDrawer;
