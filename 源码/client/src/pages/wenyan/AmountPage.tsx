import { useMemo, useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { wenyan } from '@client/src/api';
import {
  isPracticeMode,
  QUICK_QUESTION_COUNTS,
  WORD_GROUPS,
  type PracticeMode,
} from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { STALE_TIME } from '@/lib/query-options';
import { beginPractice } from '@/lib/quiz-flow';
import { scrollOnFocus } from '@/lib/wenyan';
import { useStudentSession } from '@/hooks/use-student-session';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import PrimaryButton from '@/components/wenyan/PrimaryButton';
import { Input } from '@/components/ui/input';

const AmountPage = () => {
  const session = useStudentSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const rawMode = searchParams.get('mode') ?? '';
  const rawGroupId = searchParams.get('groupId') ?? '';
  const word = searchParams.get('word') ?? '';
  const rawCount = Number(searchParams.get('count'));
  const initialCountText =
    Number.isInteger(rawCount) && rawCount > 0 ? String(rawCount) : '10';

  const mode: PracticeMode | null = isPracticeMode(rawMode) ? rawMode : null;
  const groupNo = Number(rawGroupId);
  const groupDef = useMemo(
    () => WORD_GROUPS.find((group) => group.groupNo === groupNo),
    [groupNo],
  );

  const groupsQuery = useQuery({
    queryKey: ['wenyan', 'groups'],
    queryFn: () => wenyan.fetchGroups(),
    enabled: !!session && (mode === 'group' || mode === 'all'),
    staleTime: STALE_TIME.groups,
  });

  const [countText, setCountText] = useState(initialCountText);
  const [formError, setFormError] = useState('');

  const startMutation = useMutation({
    mutationFn: (request: {
      mode: PracticeMode;
      groupNo?: number;
      word?: string;
      count: number;
    }) => beginPractice(session?.studentId ?? '', request),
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
      setFormError(getApiErrorMessage(error, '开始练习失败，请重试'));
    },
  });

  if (!session) {
    return <Navigate to="/" replace />;
  }

  // R8-19（决策 212）：篇目练习没有「选择题量」这一步（整篇全量）——手敲或旧链接带 mode=work 直接送回篇目列表
  if (mode === 'work') {
    return <Navigate to="/dictionary?tab=works" replace />;
  }

  if (!mode || (mode === 'group' && !groupDef) || (mode === 'word' && !word) || mode === 'wrong_review') {
    return (
      <PageShell title="选择题量" backTo="/select">
        <Panel className="text-center">
          <p className="text-sm text-wy-muted">练习范围不正确，请重新选择。</p>
          <PrimaryButton className="mt-4" onClick={() => navigate('/select')}>
            返回选择范围
          </PrimaryButton>
        </Panel>
      </PageShell>
    );
  }

  const groupSummary = groupsQuery.data?.find((group) => group.groupNo === groupNo);
  const totalQuestionCount = groupsQuery.data
    ? groupsQuery.data.reduce((sum, group) => sum + group.questionCount, 0)
    : undefined;

  let scopeTitle = '全部实词随机';
  let availableCount: number | undefined = totalQuestionCount;
  if (mode === 'group') {
    scopeTitle = groupDef ? `${groupDef.name} ${groupDef.wordRange}` : '分组练习';
    availableCount = groupSummary?.questionCount;
  } else if (mode === 'word') {
    scopeTitle = `实词「${word}」`;
    availableCount = undefined;
  }

  const backTo = mode === 'word' ? '/words' : '/select';

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = Number(countText);
    if (!Number.isInteger(parsed) || parsed < 1) {
      setFormError('请输入大于 0 的题目数量');
      return;
    }
    setFormError('');
    const finalCount =
      availableCount && availableCount > 0 ? Math.min(parsed, availableCount) : parsed;
    startMutation.mutate({
      mode,
      groupNo: mode === 'group' ? groupNo : undefined,
      word: mode === 'word' ? word : undefined,
      count: finalCount,
    });
  };

  const handleCountChange = (value: string) => {
    setCountText(value.replace(/\D/g, '').slice(0, 3));
    setFormError('');
  };

  return (
    <PageShell title="选择题量" subtitle={scopeTitle} backTo={backTo}>
      <Panel className="mb-4">
        <p className="text-sm text-wy-muted">本次练习范围</p>
        <p className="mt-1 text-base font-semibold text-white">{scopeTitle}</p>
        {availableCount ? (
          <p className="mt-1 text-xs text-wy-muted">
            该范围共 {availableCount} 题，超出时会按实际题量开始
          </p>
        ) : (
          <p className="mt-1 text-xs text-wy-muted">
            实际题量不超过该词可用题目数量
          </p>
        )}
      </Panel>

      <Panel>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div>
            <label
              htmlFor="questionCount"
              className="mb-2 block text-sm font-medium text-wy-muted"
            >
              本次练习题目数量
            </label>
            <Input
              id="questionCount"
              value={countText}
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
                const active = countText === String(quick);
                return (
                  <button
                    key={quick}
                    type="button"
                    onClick={() => handleCountChange(String(quick))}
                    className={`min-h-11 rounded-xl border text-base font-semibold transition-colors ${
                      active
                        ? 'border-wy-primary-hover bg-wy-primary text-white'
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
            {startMutation.isPending ? '正在准备题目…' : '确认开始'}
          </PrimaryButton>
        </form>
      </Panel>
    </PageShell>
  );
};

export default AmountPage;
