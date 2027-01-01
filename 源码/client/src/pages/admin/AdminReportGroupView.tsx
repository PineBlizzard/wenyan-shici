import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, ChevronRight, Flag } from 'lucide-react';
import { wenyan } from '@client/src/api';
import {
  REPORT_STATUSES,
  REPORT_STATUS_LABELS,
  WORD_GROUPS,
  type AdminQuestionReportItem,
  type QuestionReportEntry,
  type ReportStatus,
} from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { formatDateTime } from '@/lib/wenyan';
import Panel from '@/components/wenyan/Panel';
import QuestionAccordionCard from '@/components/wenyan/QuestionAccordionCard';
import { Switch } from '@/components/ui/switch';
import {
  aggregateReportGroups,
  getWordTotalMap,
  groupItemsByWord,
  type AdminGroupStats,
} from './admin-stats-utils';

interface AdminReportGroupViewProps {
  items: AdminQuestionReportItem[];
  password: string;
}

const statusActiveClass: Record<ReportStatus, string> = {
  pending: 'border-wy-warning/60 bg-wy-warning/20 text-wy-warning',
  fixed: 'border-wy-success/60 bg-wy-success/20 text-wy-success',
  not_bug: 'border-white/30 bg-white/15 text-white',
};

const AdminReportGroupView = ({
  items,
  password,
}: AdminReportGroupViewProps) => {
  const queryClient = useQueryClient();
  const [selectedGroupNo, setSelectedGroupNo] = useState<number | null>(null);
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const statusMutation = useMutation({
    mutationFn: (vars: { reportId: string; status: ReportStatus }) =>
      wenyan.adminUpdateQuestionReportStatus(password, vars.reportId, vars.status),
    retry: false,
    onSuccess: (_result, vars) => {
      toast.success(`已更新为「${REPORT_STATUS_LABELS[vars.status]}」`);
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'questionReports', password],
      });
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '更新状态失败，请重试'));
    },
  });

  const visibleItems: AdminQuestionReportItem[] = useMemo(() => {
    return items
      .map((item: AdminQuestionReportItem): AdminQuestionReportItem => {
        const reports = showAll
          ? item.reports
          : item.reports.filter(
              (report: QuestionReportEntry) => report.status === 'pending',
            );
        return { ...item, reports };
      })
      .filter((item: AdminQuestionReportItem) => item.reports.length > 0);
  }, [items, showAll]);

  const groups = useMemo(
    () => aggregateReportGroups(visibleItems),
    [visibleItems],
  );
  const selectedGroupDef = useMemo(
    () => WORD_GROUPS.find((group) => group.groupNo === selectedGroupNo) ?? null,
    [selectedGroupNo],
  );

  const groupItems = useMemo(
    () =>
      selectedGroupNo === null
        ? []
        : visibleItems.filter((item) => item.groupNo === selectedGroupNo),
    [visibleItems, selectedGroupNo],
  );

  const wordSections = useMemo(() => {
    if (!selectedGroupDef) return [];
    return groupItemsByWord(
      groupItems,
      selectedGroupDef,
      (item: AdminQuestionReportItem) => item.reports.length,
    );
  }, [groupItems, selectedGroupDef]);

  const wordTotals = useMemo(
    () =>
      getWordTotalMap(
        groupItems,
        (item: AdminQuestionReportItem) => item.reports.length,
      ),
    [groupItems],
  );

  const displayedSections = useMemo(
    () =>
      selectedWord
        ? wordSections.filter((section) => section.word === selectedWord)
        : wordSections,
    [wordSections, selectedWord],
  );

  const filterBar = (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
      <p className="min-w-0 flex-1 text-xs leading-relaxed text-wy-muted">
        {showAll
          ? '当前显示全部上报（含已修复和不是 bug）。'
          : '默认只展示待处理上报，已修复和不是 bug 的上报已隐藏。'}
      </p>
      <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 text-sm font-medium text-white">
        <Switch
          checked={showAll}
          onCheckedChange={setShowAll}
          aria-label="显示全部上报"
        />
        显示全部
      </label>
    </div>
  );

  if (selectedGroupDef === null) {
    return (
      <div>
        {filterBar}
        <p className="mb-3 text-xs leading-relaxed text-wy-muted">
          同学在答题反馈区提交报错后汇总到这里，按六个分组归类；点开分组查看组内实词和题目上报明细。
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
                    : 'border-white/10 bg-wy-card hover:border-wy-warning/60 hover:bg-white/5'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p
                      className={`text-base font-semibold ${
                        empty ? 'text-wy-muted' : 'text-white'
                      }`}
                    >
                      {group.title}
                    </p>
                    <p className="mt-1 text-xs text-wy-muted">
                      {empty
                        ? showAll
                          ? '本组暂时没有题目被标记'
                          : '本组暂无待处理标记'
                        : `涉及 ${group.activeWordCount} 个实词`}
                    </p>
                  </div>
                  {empty ? (
                    <span className="shrink-0 rounded-lg bg-white/10 px-2 py-1 text-xs text-wy-muted">
                      {showAll ? '暂无标记' : '暂无待处理'}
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
                      <p className="text-[11px] text-wy-muted">被标记题目</p>
                      <p className="tnum mt-0.5 text-base font-bold">
                        {group.questionCount}
                      </p>
                    </div>
                    <div className="rounded-xl bg-wy-warning/10 px-2 py-2 text-center">
                      <p className="text-[11px] text-wy-muted">
                        {showAll ? '上报条数' : '待处理条数'}
                      </p>
                      <p className="tnum mt-0.5 text-base font-bold text-wy-warning">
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

  const currentGroup = groups.find(
    (group) => group.groupNo === selectedGroupDef.groupNo,
  );

  return (
    <div>
      {filterBar}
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
            <p className="text-base font-semibold">
              {selectedGroupDef.name} {selectedGroupDef.wordRange}
            </p>
            <p className="mt-1 text-xs text-wy-muted">
              涉及 {currentGroup?.activeWordCount ?? 0} 个实词 · 被标记题目{' '}
              {currentGroup?.questionCount ?? 0} 道 ·{' '}
              {showAll ? '上报' : '待处理'}{' '}
              {currentGroup?.totalCount ?? 0} 条
            </p>
          </div>
          <Flag className="size-5 shrink-0 text-wy-warning" />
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
                <span
                  className={`tnum text-[10px] ${
                    active ? 'text-white/80' : 'text-wy-muted'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {displayedSections.length === 0 ? (
        <Panel className="py-8 text-center text-sm text-wy-muted">
          {selectedWord
            ? `实词「${selectedWord}」暂无${showAll ? '标记' : '待处理标记'}`
            : `该分组暂无${showAll ? '标记' : '待处理标记'}`}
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
                  被标记 {section.items.length} 道 · 共 {section.totalCount} 条
                </span>
              </div>
              {section.items.map((item: AdminQuestionReportItem) => (
                <QuestionAccordionCard
                  key={item.questionId}
                  header={
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tnum rounded-lg bg-white/10 px-2 py-0.5 text-xs text-wy-muted">
                          #{item.questionId}
                        </span>
                        <span className="rounded-lg bg-wy-warning/20 px-2 py-0.5 text-xs font-semibold text-wy-warning">
                          待处理 {item.pendingCount} 条
                        </span>
                        <span className="rounded-lg bg-wy-success/20 px-2 py-0.5 text-xs font-semibold text-wy-success">
                          已修复 {item.fixedCount} 条
                        </span>
                        <span className="rounded-lg bg-white/10 px-2 py-0.5 text-xs font-semibold text-wy-muted">
                          不是 bug {item.notBugCount} 条
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-wy-muted">
                        {showAll
                          ? `共 ${item.reports.length} 条上报`
                          : `当前显示 ${item.reports.length} 条待处理`}{' '}
                        · 最近 {formatDateTime(item.lastReportedAt)}
                      </p>
                    </div>
                  }
                  stem={item.stem}
                  options={item.options}
                  answer={item.answer}
                  explain={item.explain}
                >
                  <div className="space-y-2">
                    <p className="text-xs text-wy-muted">上报记录</p>
                    {item.reports.map((report: QuestionReportEntry) => {
                      const saving =
                        statusMutation.isPending &&
                        statusMutation.variables?.reportId === report.id;
                      return (
                        <div
                          key={report.id}
                          className="rounded-xl border border-white/10 bg-white/5 p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-white">
                              {report.nickname}
                            </span>
                            <span className="text-xs text-wy-muted">
                              {formatDateTime(report.reportedAt)}
                            </span>
                          </div>
                          <p className="mt-2 break-words text-sm leading-relaxed text-wy-muted">
                            {report.note || '未填备注'}
                          </p>
                          <div className="mt-2 grid grid-cols-3 gap-2">
                            {REPORT_STATUSES.map((status: ReportStatus) => {
                              const active = report.status === status;
                              return (
                                <button
                                  key={status}
                                  type="button"
                                  aria-pressed={active}
                                  disabled={statusMutation.isPending}
                                  onClick={() => {
                                    if (!active && !statusMutation.isPending) {
                                      statusMutation.mutate({
                                        reportId: report.id,
                                        status,
                                      });
                                    }
                                  }}
                                  className={`min-h-11 rounded-xl border px-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                                    active
                                      ? statusActiveClass[status]
                                      : 'border-white/10 bg-white/5 text-wy-muted hover:bg-white/10 hover:text-white'
                                  }`}
                                >
                                  {saving
                                    ? '保存中…'
                                    : REPORT_STATUS_LABELS[status]}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </QuestionAccordionCard>
              ))}
            </section>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminReportGroupView;
