import { useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Flame, Timer, Zap } from 'lucide-react';
import { wenyan } from '@client/src/api';
import {
  DEFAULT_TIMED_DURATION,
  TIMED_BONUS_CAP,
  TIMED_BONUS_MIN_COMBO,
  TIMED_BONUS_SECONDS,
  TIMED_DURATIONS,
  TIMED_MAX_PLANNED,
  TIMED_PENALTY_SECONDS,
  WORD_GROUPS,
  type TimedDuration,
} from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { STALE_TIME } from '@/lib/query-options';
import { beginPractice } from '@/lib/quiz-flow';
import { useStudentSession } from '@/hooks/use-student-session';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import PrimaryButton from '@/components/wenyan/PrimaryButton';

const ALL_GROUPS = 0;

const ChallengeSetupPage = () => {
  const session = useStudentSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [groupNo, setGroupNo] = useState<number>(ALL_GROUPS);
  const [durationSec, setDurationSec] = useState<TimedDuration>(DEFAULT_TIMED_DURATION);
  const [formError, setFormError] = useState('');

  const groupsQuery = useQuery({
    queryKey: ['wenyan', 'groups'],
    queryFn: () => wenyan.fetchGroups(),
    enabled: !!session,
    staleTime: STALE_TIME.groups,
  });

  const countByGroup = useMemo(() => {
    const map = new Map<number, number>();
    for (const group of groupsQuery.data ?? []) {
      map.set(group.groupNo, group.questionCount);
    }
    return map;
  }, [groupsQuery.data]);

  const scopeCount =
    groupNo === ALL_GROUPS
      ? (groupsQuery.data ?? []).reduce((sum, group) => sum + group.questionCount, 0) ||
        undefined
      : countByGroup.get(groupNo);

  const startMutation = useMutation({
    mutationFn: () =>
      beginPractice(session?.studentId ?? '', {
        mode: 'timed',
        groupNo: groupNo === ALL_GROUPS ? undefined : groupNo,
        durationSec,
      }),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['wenyan', 'sessions', session?.studentId],
      });
      navigate('/quiz');
    },
    onError: (error: unknown) => {
      setFormError(getApiErrorMessage(error, '开局失败，请重试'));
    },
  });

  if (!session) {
    return <Navigate to="/" replace />;
  }

  return (
    <PageShell title="限时冲刺" subtitle="答得又快又准" backTo="/games">
      <Panel className="mb-4">
        <div className="flex items-start gap-3">
          <Zap className="mt-0.5 size-5 shrink-0 text-wy-warning" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">玩法</p>
            <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-wy-muted">
              <li>· 答对 +1 分，答错不得分，且立刻扣 {TIMED_PENALTY_SECONDS} 秒</li>
              <li>
                · 连击 {TIMED_BONUS_MIN_COMBO} 题起，每题加 {TIMED_BONUS_SECONDS} 秒（不递增）
              </li>
              <li>· 一局最多加 {TIMED_BONUS_CAP} 秒，扣到 0 就结束</li>
              <li>· 最多出 {TIMED_MAX_PLANNED} 题，题目答完即结算，不重复出题</li>
              <li>· 时间到自动结算，这一局照常进限时榜</li>
            </ul>
          </div>
        </div>
      </Panel>

      <Panel className="mb-4">
        <p className="mb-2 text-sm font-medium text-wy-muted">选择范围</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => setGroupNo(ALL_GROUPS)}
            className={`min-h-11 rounded-xl border px-2 text-sm font-medium transition-colors ${
              groupNo === ALL_GROUPS
                ? 'border-wy-primary-hover bg-wy-primary text-white'
                : 'border-white/10 bg-white/5 text-wy-muted hover:bg-white/10 hover:text-white'
            }`}
          >
            全部实词
          </button>
          {WORD_GROUPS.map((group) => {
            const active = groupNo === group.groupNo;
            return (
              <button
                key={group.groupNo}
                type="button"
                onClick={() => setGroupNo(group.groupNo)}
                className={`flex min-h-11 flex-col items-center justify-center rounded-xl border px-2 py-1 text-sm transition-colors ${
                  active
                    ? 'border-wy-primary-hover bg-wy-primary text-white'
                    : 'border-white/10 bg-white/5 text-white hover:bg-white/10'
                }`}
              >
                <span className="font-medium">第 {group.groupNo} 组</span>
                <span className="text-[10px] text-wy-muted">
                  {countByGroup.get(group.groupNo) ?? '—'} 题
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-wy-muted">
          {scopeCount
            ? `该范围共 ${scopeCount} 题，本局最多出 ${Math.min(scopeCount, TIMED_MAX_PLANNED)} 题`
            : '题目加载中…'}
        </p>
      </Panel>

      <Panel className="mb-4">
        <p className="mb-2 text-sm font-medium text-wy-muted">选择时长</p>
        <div className="grid grid-cols-2 gap-2">
          {TIMED_DURATIONS.map((option) => {
            const active = durationSec === option;
            return (
              <button
                key={option}
                type="button"
                onClick={() => setDurationSec(option)}
                className={`flex min-h-[72px] flex-col items-center justify-center rounded-xl border transition-colors ${
                  active
                    ? 'border-wy-primary-hover bg-wy-primary text-white'
                    : 'border-white/10 bg-white/5 text-white hover:bg-white/10'
                }`}
              >
                <span className="flex items-center gap-1 text-xl font-bold">
                  <Timer className="size-4" />
                  {option}
                  <span className="text-sm font-normal">秒</span>
                </span>
                <span className="mt-0.5 text-[11px] text-wy-muted">
                  最多加到 {option + TIMED_BONUS_CAP} 秒
                </span>
              </button>
            );
          })}
        </div>
      </Panel>

      {formError ? (
        <p className="mb-3 rounded-lg border border-wy-danger/40 bg-wy-danger/10 px-3 py-2 text-sm text-wy-danger">
          {formError}
        </p>
      ) : null}

      <PrimaryButton
        type="button"
        className="min-h-12 text-base"
        disabled={startMutation.isPending || groupsQuery.isLoading}
        onClick={() => {
          setFormError('');
          startMutation.mutate();
        }}
      >
        <Flame className="size-4" />
        {startMutation.isPending ? '正在准备题目…' : '开始冲刺'}
      </PrimaryButton>

      <p className="mt-3 text-center text-xs leading-relaxed text-wy-muted">
        限时局不留断点：关掉页面这一局就结束，也不会出现在主菜单的「未完成练习」里。
      </p>
    </PageShell>
  );
};

export default ChallengeSetupPage;
