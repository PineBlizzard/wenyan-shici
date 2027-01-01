import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Info } from 'lucide-react';
import { wenyan } from '@client/src/api';
import {
  QUICK_QUESTION_COUNTS,
  WORD_GROUPS,
  type SenseMasteryItem,
  type StartPracticeRequest,
  type WrongQuestionItem,
} from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { STALE_TIME } from '@/lib/query-options';
import { beginPractice } from '@/lib/quiz-flow';
import { scrollOnFocus } from '@/lib/wenyan';
import { useStudentSession } from '@/hooks/use-student-session';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import PrimaryButton from '@/components/wenyan/PrimaryButton';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import EmptyState from '@/components/wenyan/EmptyState';
import { Input } from '@/components/ui/input';

interface WrongGroupCount {
  groupNo: number;
  name: string;
  wordRange: string;
  count: number;
}

interface WrongWordSummary {
  word: string;
  groupNo: number;
  wrongTimes: number;
  senseCount: number;
  questionCount: number;
}

type ScopeMode = 'group' | 'sense';

const WrongReviewSetupPage = () => {
  const session = useStudentSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const rawGroupNo = Number(searchParams.get('groupId'));
  const initialGroupNo =
    Number.isInteger(rawGroupNo) &&
    WORD_GROUPS.some((group) => group.groupNo === rawGroupNo)
      ? rawGroupNo
      : null;
  const rawCount = Number(searchParams.get('count'));
  const initialCountText =
    Number.isInteger(rawCount) && rawCount > 0 ? String(rawCount) : null;
  const [scopeMode, setScopeMode] = useState<ScopeMode>('group');
  const [selectedGroupNo, setSelectedGroupNo] = useState<number | null>(initialGroupNo);
  const [countText, setCountText] = useState<string | null>(initialCountText);
  const [formError, setFormError] = useState('');
  const [senseWord, setSenseWord] = useState<string | null>(null);
  const [selectedSenses, setSelectedSenses] = useState<string[]>([]);

  const wrongQuery = useQuery({
    queryKey: ['wenyan', 'wrongQuestions', session?.studentId],
    queryFn: () => wenyan.fetchWrongQuestions(session?.studentId ?? ''),
    enabled: !!session,
    staleTime: STALE_TIME.wrongQuestions,
  });

  const senseQuery = useQuery({
    queryKey: ['wenyan', 'senseMastery', session?.studentId],
    queryFn: () => wenyan.fetchSenseMastery(session?.studentId ?? ''),
    enabled: !!session,
    staleTime: STALE_TIME.senseMastery,
  });

  const totalCount = wrongQuery.data?.length ?? 0;

  const groupCounts = useMemo<WrongGroupCount[]>(() => {
    const counts = new Map<number, number>();
    (wrongQuery.data ?? []).forEach((item: WrongQuestionItem) => {
      counts.set(item.groupNo, (counts.get(item.groupNo) ?? 0) + 1);
    });
    return WORD_GROUPS.map((group) => ({
      groupNo: group.groupNo,
      name: group.name,
      wordRange: group.wordRange,
      count: counts.get(group.groupNo) ?? 0,
    }));
  }, [wrongQuery.data]);

  const senseItems = useMemo<SenseMasteryItem[]>(
    () => (senseQuery.data?.items ?? []).filter((item) => item.wrongTimes > 0),
    [senseQuery.data],
  );

  // 有义项错题的实词：按组序排，同组内错得多、错得广的在前
  const wrongWords = useMemo<WrongWordSummary[]>(() => {
    const map = new Map<string, WrongWordSummary>();
    senseItems.forEach((item) => {
      const current = map.get(item.word);
      if (current) {
        current.wrongTimes += item.wrongTimes;
        current.senseCount += 1;
        current.questionCount += item.wrongQuestionIds.length;
      } else {
        map.set(item.word, {
          word: item.word,
          groupNo: item.groupNo,
          wrongTimes: item.wrongTimes,
          senseCount: 1,
          questionCount: item.wrongQuestionIds.length,
        });
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => a.groupNo - b.groupNo || b.wrongTimes - a.wrongTimes,
    );
  }, [senseItems]);

  const wordSenses = useMemo<SenseMasteryItem[]>(
    () =>
      senseItems
        .filter((item) => item.word === senseWord)
        .sort((a, b) => b.wrongTimes - a.wrongTimes),
    [senseItems, senseWord],
  );

  const sensePool = useMemo(() => {
    const ids = new Set<number>();
    wordSenses
      .filter((item) => selectedSenses.includes(item.answer))
      .forEach((item) => item.wrongQuestionIds.forEach((id) => ids.add(id)));
    return ids.size;
  }, [wordSenses, selectedSenses]);

  const selectedGroup =
    selectedGroupNo === null
      ? null
      : groupCounts.find((group) => group.groupNo === selectedGroupNo) ?? null;
  const activeGroup = selectedGroup && selectedGroup.count > 0 ? selectedGroup : null;
  const activeGroupNo = activeGroup ? activeGroup.groupNo : null;

  const maxCount =
    scopeMode === 'sense'
      ? sensePool
      : activeGroup
        ? activeGroup.count
        : totalCount;

  const effectiveCountText = countText ?? String(Math.min(10, Math.max(maxCount, 1)));
  const scopeTitle =
    scopeMode === 'sense'
      ? senseWord
        ? `实词「${senseWord}」· 已选 ${selectedSenses.length} 个义项`
        : '按义项（先选实词）'
      : activeGroup
        ? `${activeGroup.name} ${activeGroup.wordRange}`
        : '全部错题';

  const startMutation = useMutation({
    mutationFn: (request: StartPracticeRequest) =>
      beginPractice(session?.studentId ?? '', request),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['wenyan', 'unfinished', session?.studentId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['wenyan', 'sessions', session?.studentId],
      });
      navigate('/quiz');
    },
    onError: (error: unknown) => {
      setFormError(getApiErrorMessage(error, '开始错题重做失败，请重试'));
    },
  });

  // 切档/换词后，题量回到该范围的合理默认值，避免沿用上一档的旧数字
  useEffect(() => {
    setFormError('');
  }, [scopeMode, senseWord, activeGroupNo]);

  if (!session) {
    return <Navigate to="/" replace />;
  }

  if (wrongQuery.isLoading) {
    return (
      <PageShell title="错题重做" subtitle="先选范围，再定题量" backTo="/menu">
        <LoadingSkeleton />
      </PageShell>
    );
  }

  if (wrongQuery.isError) {
    return (
      <PageShell title="错题重做" subtitle="先选范围，再定题量" backTo="/menu">
        <ErrorState
          message={getApiErrorMessage(
            wrongQuery.error,
            '错题数据加载失败，请重试',
          )}
          onRetry={() => wrongQuery.refetch()}
        />
      </PageShell>
    );
  }

  if (totalCount === 0) {
    return (
      <PageShell title="错题重做" subtitle="先选范围，再定题量" backTo="/menu">
        <EmptyState
          title="还没有错题"
          description="先去刷题，答错的题目会长期保留在这里供你重做。"
          action={
            <PrimaryButton asChild>
              <Link to="/select">开始刷题</Link>
            </PrimaryButton>
          }
        />
      </PageShell>
    );
  }

  const handleScopeSelect = (groupNo: number | null) => {
    const nextMax =
      groupNo === null
        ? totalCount
        : groupCounts.find((group) => group.groupNo === groupNo)?.count ?? 0;
    if (nextMax <= 0) return;
    setSelectedGroupNo(groupNo);
    setCountText(String(Math.min(10, nextMax)));
    setFormError('');
  };

  const handleSenseWordSelect = (word: string) => {
    setSenseWord(word);
    setSelectedSenses([]);
    setCountText(null);
    setFormError('');
  };

  const applySenseSelection = (next: string[]) => {
    setSelectedSenses(next);
    const ids = new Set<number>();
    wordSenses
      .filter((item) => next.includes(item.answer))
      .forEach((item) => item.wrongQuestionIds.forEach((id) => ids.add(id)));
    setCountText(next.length > 0 ? String(Math.min(10, Math.max(ids.size, 1))) : null);
    setFormError('');
  };

  const handleSenseToggle = (answer: string) => {
    const next = selectedSenses.includes(answer)
      ? selectedSenses.filter((item) => item !== answer)
      : [...selectedSenses, answer];
    applySenseSelection(next);
  };

  const handleSenseSelectAll = () => {
    const all = wordSenses.map((item) => item.answer);
    applySenseSelection(selectedSenses.length === all.length ? [] : all);
  };

  const handleCountChange = (value: string) => {
    setCountText(value.replace(/\D/g, '').slice(0, 3));
    setFormError('');
  };

  const handleQuickCount = (quick: number) => {
    if (quick > maxCount) return;
    setCountText(String(quick));
    setFormError('');
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = Number(effectiveCountText);
    if (scopeMode === 'sense') {
      if (!senseWord) {
        setFormError('请先选择一个实词');
        return;
      }
      if (selectedSenses.length === 0) {
        setFormError('请至少勾选 1 个义项');
        return;
      }
      if (!Number.isInteger(parsed) || parsed < 1) {
        setFormError('请输入大于 0 的题目数量');
        return;
      }
      if (parsed > maxCount) {
        setFormError(`题量不能超过当前范围的 ${maxCount} 道错题`);
        return;
      }
      setFormError('');
      startMutation.mutate({
        mode: 'wrong_review',
        word: senseWord,
        senses: selectedSenses,
        count: parsed,
      });
      return;
    }
    if (!Number.isInteger(parsed) || parsed < 1) {
      setFormError('请输入大于 0 的题目数量');
      return;
    }
    if (parsed > maxCount) {
      setFormError(`题量不能超过当前范围的 ${maxCount} 道错题`);
      return;
    }
    setFormError('');
    startMutation.mutate({
      mode: 'wrong_review',
      groupNo: activeGroupNo ?? undefined,
      count: parsed,
    });
  };

  const tabClass = (active: boolean) =>
    `min-h-11 flex-1 rounded-xl border px-3 text-sm font-semibold transition-colors ${
      active
        ? 'border-wy-primary-hover bg-wy-primary text-white'
        : 'border-white/10 bg-white/5 text-white hover:border-wy-primary-hover/60 hover:bg-white/10'
    }`;

  return (
    <PageShell title="错题重做" subtitle="先选范围，再定题量" backTo="/menu">
      <div className="mb-3">
        <Panel className="border-wy-info/30 bg-wy-info/10 p-3">
          <p className="flex items-start gap-2 text-xs leading-relaxed text-wy-muted">
            <Info className="mt-0.5 size-4 shrink-0 text-wy-info" />
            做对不会减少错题数，错题会长期保留。抽取时优先抽错得更多、更久没练的题。
          </p>
        </Panel>
      </div>

      <Panel className="mb-3">
        <h2 className="text-base font-semibold">① 选范围</h2>

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => setScopeMode('group')}
            aria-pressed={scopeMode === 'group'}
            className={tabClass(scopeMode === 'group')}
          >
            按分组
          </button>
          <button
            type="button"
            onClick={() => setScopeMode('sense')}
            aria-pressed={scopeMode === 'sense'}
            className={tabClass(scopeMode === 'sense')}
          >
            按义项
          </button>
        </div>

        {scopeMode === 'group' ? (
          <div className="mt-3 space-y-2">
            <button
              type="button"
              onClick={() => handleScopeSelect(null)}
              aria-pressed={activeGroupNo === null}
              className={`flex min-h-11 w-full items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                activeGroupNo === null
                  ? 'border-wy-primary-hover bg-wy-primary/35 text-white'
                  : 'border-white/10 bg-white/5 text-white hover:border-wy-primary-hover/60 hover:bg-white/10'
              }`}
            >
              <span className="min-w-0 flex-1 text-sm font-medium">全部错题</span>
              <span className="shrink-0 text-xs text-wy-muted">{totalCount} 道</span>
              {activeGroupNo === null ? (
                <Check className="size-4 shrink-0 text-white" />
              ) : null}
            </button>

            {groupCounts.map((group) => {
              const disabled = group.count === 0;
              const selected = activeGroupNo === group.groupNo;
              return (
                <button
                  key={group.groupNo}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleScopeSelect(group.groupNo)}
                  aria-pressed={selected}
                  className={`flex min-h-11 w-full items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                    disabled
                      ? 'cursor-not-allowed border-white/5 bg-white/[0.02] text-wy-muted opacity-50'
                      : selected
                        ? 'border-wy-primary-hover bg-wy-primary/35 text-white'
                        : 'border-white/10 bg-white/5 text-white hover:border-wy-primary-hover/60 hover:bg-white/10'
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {group.name} {group.wordRange}
                  </span>
                  <span className="shrink-0 text-xs text-wy-muted">
                    {group.count} 道
                  </span>
                  {selected ? (
                    <Check className="size-4 shrink-0 text-white" />
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {senseQuery.isLoading ? <LoadingSkeleton /> : null}

            {wrongWords.length === 0 && !senseQuery.isLoading ? (
              <p className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-wy-muted">
                还没有义项级错题数据。答错题后，这里会按「实词 × 义项」列出来。
              </p>
            ) : (
              <>
                <p className="text-xs text-wy-muted">
                  只列出有义项错题的实词，共{' '}
                  <span className="tnum font-semibold text-white">
                    {wrongWords.length}
                  </span>{' '}
                  个
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {wrongWords.map((item) => {
                    const selected = senseWord === item.word;
                    return (
                      <button
                        key={item.word}
                        type="button"
                        onClick={() => handleSenseWordSelect(item.word)}
                        aria-pressed={selected}
                        className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl border text-center transition-colors ${
                          selected
                            ? 'border-wy-primary-hover bg-wy-primary/35 text-white'
                            : 'border-white/10 bg-white/5 text-white hover:border-wy-primary-hover/60 hover:bg-white/10'
                        }`}
                      >
                        <span className="text-lg font-bold leading-none">
                          {item.word}
                        </span>
                        <span className="text-[11px] text-wy-muted">
                          错 {item.wrongTimes} 次 · {item.senseCount} 义项
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {senseWord ? (
              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">
                    {senseWord} 的义项（可多选）
                  </h3>
                  <button
                    type="button"
                    onClick={handleSenseSelectAll}
                    className="shrink-0 rounded-lg border border-white/10 px-2 py-1 text-xs text-wy-muted hover:text-white"
                  >
                    {selectedSenses.length === wordSenses.length ? '清空' : '全选'}
                  </button>
                </div>
                <div className="mt-2 space-y-2">
                  {wordSenses.map((sense) => {
                    const checked = selectedSenses.includes(sense.answer);
                    return (
                      <button
                        key={sense.answer}
                        type="button"
                        onClick={() => handleSenseToggle(sense.answer)}
                        aria-pressed={checked}
                        className={`flex min-h-11 w-full items-start gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                          checked
                            ? 'border-wy-primary-hover bg-wy-primary/30 text-white'
                            : 'border-white/10 bg-white/[0.03] text-white hover:border-wy-primary-hover/60'
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border ${
                            checked
                              ? 'border-wy-primary-hover bg-wy-primary text-white'
                              : 'border-white/25'
                          }`}
                        >
                          {checked ? <Check className="size-3.5" /> : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-sm font-medium leading-relaxed">
                            {sense.answer}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-wy-muted">
                            错过 {sense.wrongTimes} 次 · 答对 {sense.correctTimes} 次 ·{' '}
                            {sense.wrongQuestionIds.length} 道错题
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[11px] text-wy-muted">
                  同一道题只会算一次，多选义项不会重复计数。
                </p>
              </div>
            ) : null}
          </div>
        )}
      </Panel>

      <Panel>
        <h2 className="text-base font-semibold">② 选题量</h2>
        <p className="mt-2 text-sm text-wy-muted">
          当前范围共{' '}
          <span className="tnum font-semibold text-white">{maxCount}</span> 道错题
        </p>
        <p className="mt-1 text-xs text-wy-muted">
          范围：{scopeTitle}
          {scopeMode === 'sense' && selectedSenses.length === 0
            ? '（勾选义项后才能开始）'
            : '，超出时会按实际错题数开始'}
        </p>

        <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
          <div>
            <label
              htmlFor="wrongReviewCount"
              className="mb-2 block text-sm font-medium text-wy-muted"
            >
              本次练习题目数量
            </label>
            <Input
              id="wrongReviewCount"
              value={effectiveCountText}
              onChange={(event) => handleCountChange(event.target.value)}
              onFocus={scrollOnFocus}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              maxLength={3}
              placeholder="输入题目数量"
              className="wy-input tnum h-14 w-full text-center text-2xl font-bold"
            />
          </div>

          <div>
            <p className="mb-2 text-xs text-wy-muted">快捷题量</p>
            <div className="grid grid-cols-4 gap-2">
              {QUICK_QUESTION_COUNTS.map((quick) => {
                const disabled = startMutation.isPending || quick > maxCount;
                const active = effectiveCountText === String(quick) && !disabled;
                return (
                  <button
                    key={quick}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleQuickCount(quick)}
                    className={`min-h-11 rounded-xl border text-base font-semibold transition-colors ${
                      active
                        ? 'border-wy-primary-hover bg-wy-primary text-white'
                        : disabled
                          ? 'cursor-not-allowed border-white/5 bg-white/[0.02] text-wy-muted opacity-50'
                          : 'border-white/10 bg-white/5 text-white hover:border-wy-primary-hover/60 hover:bg-white/10'
                    }`}
                  >
                    {quick}
                  </button>
                );
              })}
            </div>
          </div>

          {formError ? (
            <p className="rounded-lg border border-wy-danger/40 bg-wy-danger/10 px-3 py-2 text-sm text-wy-danger">
              {formError}
            </p>
          ) : null}

          <PrimaryButton
            type="submit"
            className="min-h-12 text-base"
            disabled={startMutation.isPending}
          >
            {startMutation.isPending ? '正在准备题目…' : '开始错题重做'}
          </PrimaryButton>
        </form>
      </Panel>
    </PageShell>
  );
};

export default WrongReviewSetupPage;
