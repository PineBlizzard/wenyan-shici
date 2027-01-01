import { useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight, TriangleAlert } from 'lucide-react';
import { WORD_GROUPS, type AdminQuestionStat } from '@shared/api.interface';
import Panel from '@/components/wenyan/Panel';
import QuestionAccordionCard from '@/components/wenyan/QuestionAccordionCard';
import {
  aggregateWrongGroups,
  getWordTotalMap,
  groupItemsByWord,
  type AdminGroupStats,
} from './admin-stats-utils';

interface AdminWrongGroupViewProps {
  items: AdminQuestionStat[];
}

const AdminWrongGroupView = ({ items }: AdminWrongGroupViewProps) => {
  const [selectedGroupNo, setSelectedGroupNo] = useState<number | null>(null);
  const [selectedWord, setSelectedWord] = useState<string | null>(null);

  const groups = useMemo(() => aggregateWrongGroups(items), [items]);
  const selectedGroupDef = useMemo(
    () => WORD_GROUPS.find((group) => group.groupNo === selectedGroupNo) ?? null,
    [selectedGroupNo],
  );

  const groupItems = useMemo(
    () =>
      selectedGroupNo === null
        ? []
        : items.filter((item) => item.groupNo === selectedGroupNo),
    [items, selectedGroupNo],
  );

  const wordSections = useMemo(() => {
    if (!selectedGroupDef) return [];
    return groupItemsByWord(groupItems, selectedGroupDef, (item) => item.wrongTimes);
  }, [groupItems, selectedGroupDef]);

  const wordTotals = useMemo(
    () => getWordTotalMap(groupItems, (item) => item.wrongTimes),
    [groupItems],
  );

  const displayedSections = useMemo(
    () =>
      selectedWord
        ? wordSections.filter((section) => section.word === selectedWord)
        : wordSections,
    [wordSections, selectedWord],
  );

  if (selectedGroupDef === null) {
    return (
      <div>
        <p className="mb-3 text-xs leading-relaxed text-wy-muted">
          按六个分组归类错题，点开分组查看组内实词错题；暂无错题的分组会置灰显示。
        </p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((group: AdminGroupStats) => {
            const empty = group.questionCount === 0;
            return (
              <button
                key={group.groupNo}
                type="button"
                disabled={empty}
                onClick={() => {
                  setSelectedGroupNo(group.groupNo);
                  setSelectedWord(null);
                }}
                className={`min-h-[96px] w-full rounded-2xl border p-4 text-left transition-colors ${
                  empty
                    ? 'cursor-not-allowed border-white/5 bg-white/5 text-wy-muted'
                    : 'border-white/10 bg-wy-card hover:border-wy-danger/60 hover:bg-white/5'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className={`text-base font-semibold ${empty ? 'text-wy-muted' : 'text-white'}`}>
                      {group.title}
                    </p>
                    <p className="mt-1 text-xs text-wy-muted">
                      {empty
                        ? '本组暂时没有错题记录'
                        : `涉及 ${group.activeWordCount} 个实词`}
                    </p>
                  </div>
                  {empty ? (
                    <span className="shrink-0 rounded-lg bg-white/10 px-2 py-1 text-xs text-wy-muted">
                      暂无错题
                    </span>
                  ) : (
                    <ChevronRight className="mt-1 size-5 shrink-0 text-wy-muted" />
                  )}
                </div>
                {!empty ? (
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-white/5 px-2 py-2 text-center">
                      <p className="text-[11px] text-wy-muted">涉及实词</p>
                      <p className="tnum mt-0.5 text-base font-bold">
                        {group.activeWordCount}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/5 px-2 py-2 text-center">
                      <p className="text-[11px] text-wy-muted">错题</p>
                      <p className="tnum mt-0.5 text-base font-bold">
                        {group.questionCount}
                      </p>
                    </div>
                    <div className="rounded-xl bg-wy-danger/10 px-2 py-2 text-center">
                      <p className="text-[11px] text-wy-muted">共错次数</p>
                      <p className="tnum mt-0.5 text-base font-bold text-wy-danger">
                        {group.totalCount}
                      </p>
                    </div>
                  </div>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const currentGroup = groups.find((group) => group.groupNo === selectedGroupDef.groupNo);

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          setSelectedGroupNo(null);
          setSelectedWord(null);
        }}
        className="mb-3 flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-medium text-white transition-colors hover:bg-white/10"
      >
        <ArrowLeft className="size-4" />
        返回分组列表
      </button>

      <Panel className="mb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-base font-semibold">{selectedGroupDef.name} {selectedGroupDef.wordRange}</p>
            <p className="mt-1 text-xs text-wy-muted">
              涉及 {currentGroup?.activeWordCount ?? 0} 个实词 · 错题{' '}
              {currentGroup?.questionCount ?? 0} 道 · 共错{' '}
              {currentGroup?.totalCount ?? 0} 次
            </p>
          </div>
          <TriangleAlert className="size-5 shrink-0 text-wy-danger" />
        </div>
      </Panel>

      <div className="mb-4">
        <p className="mb-2 text-xs text-wy-muted">按实词筛选</p>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-10">
          <button
            type="button"
            onClick={() => setSelectedWord(null)}
            className={`min-h-11 rounded-xl border px-2 text-sm font-medium transition-colors ${
              selectedWord === null
                ? 'border-wy-primary-hover bg-wy-primary text-white'
                : 'border-white/10 bg-white/5 text-wy-muted hover:bg-white/10 hover:text-white'
            }`}
          >
            全部
          </button>
          {selectedGroupDef.words.map((word) => {
            const count = wordTotals.get(word) ?? 0;
            const active = selectedWord === word;
            return (
              <button
                key={word}
                type="button"
                onClick={() => setSelectedWord(word)}
                className={`flex min-h-11 flex-col items-center justify-center rounded-xl border px-2 py-1 transition-colors ${
                  active
                    ? 'border-wy-primary-hover bg-wy-primary text-white'
                    : count === 0
                      ? 'border-white/5 bg-white/5 text-wy-muted/60 hover:bg-white/10'
                      : 'border-white/10 bg-white/5 text-white hover:bg-white/10'
                }`}
              >
                <span className="text-sm font-medium">{word}</span>
                <span className={`tnum text-[10px] ${active ? 'text-white/80' : 'text-wy-muted'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {displayedSections.length === 0 ? (
        <Panel className="py-8 text-center text-sm text-wy-muted">
          {selectedWord ? `实词「${selectedWord}」暂无错题` : '该分组暂无错题'}
        </Panel>
      ) : (
        <div className="space-y-5">
          {displayedSections.map((section) => (
            <section key={section.word} className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-base font-semibold">
                  <span className="rounded-lg bg-wy-primary/40 px-2 py-0.5 text-sm">
                    {section.word}
                  </span>
                </h3>
                <span className="text-xs text-wy-muted">
                  错题 {section.items.length} 道 · 共错 {section.totalCount} 次
                </span>
              </div>
              {section.items.map((item: AdminQuestionStat) => (
                <QuestionAccordionCard
                  key={item.questionId}
                  header={
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tnum rounded-lg bg-white/10 px-2 py-0.5 text-xs text-wy-muted">
                        #{item.questionId}
                      </span>
                      <span className="rounded-lg bg-wy-danger/20 px-2 py-0.5 text-xs font-semibold text-wy-danger">
                        错了 {item.wrongPeople} 人
                      </span>
                      <span className="rounded-lg bg-white/10 px-2 py-0.5 text-xs text-wy-muted">
                        共错 {item.wrongTimes} 次
                      </span>
                      {/* D6 来源构成：默认刷题 / 限时冲刺各错几次；老错题没有来源记录 */}
                      <span className="rounded-lg bg-white/5 px-2 py-0.5 text-xs text-wy-muted">
                        来源：
                        {(item.sources ?? []).length === 0
                          ? '未记录'
                          : (item.sources ?? [])
                              .map((source) => `${source.modeLabel} ${source.wrongCount}`)
                              .join(' · ')}
                      </span>
                    </div>
                  }
                  stem={item.stem}
                  options={item.options}
                  answer={item.answer}
                  explain={item.explain}
                />
              ))}
            </section>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminWrongGroupView;
