import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Flame, ShieldCheck, Trophy } from 'lucide-react';
import {
  COMBO_MAX_QUESTIONS,
  COMBO_MAX_TIER,
  COMBO_TIER_TARGETS,
  comboLabel,
} from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { beginPractice } from '@/lib/quiz-flow';
import { loadComboBest } from '@/lib/combo';
import { useStudentSession } from '@/hooks/use-student-session';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import PrimaryButton from '@/components/wenyan/PrimaryButton';

/**
 * 连击闯关开局页（决策 97 / 98）。
 *
 * 只做"说明 + 开始"，没有任何选项：范围锁死全部实词，题量锁死 40，档位由
 * 服务端返回的题序推进。所以它不是第二个 ChallengeSetupPage——那里要选组、
 * 选时长，这里没有可选的。
 */
const ComboStartPage = () => {
  const session = useStudentSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const best = session ? loadComboBest(session.studentId) : null;

  const startMutation = useMutation({
    mutationFn: () => beginPractice(session?.studentId ?? '', { mode: 'combo' }),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['wenyan', 'sessions', session?.studentId],
      });
      navigate('/quiz');
    },
    onError: (error: unknown) => {
      // 开局失败没有表单可标红，直接用 toast；这一页只有一个按钮
      toast.error(getApiErrorMessage(error, '开局失败，请重试'));
    },
  });

  if (!session) {
    return <Navigate to="/" replace />;
  }

  return (
    <PageShell title="连击闯关" subtitle="连对越久，档位越稳" backTo="/games">
      <Panel className="mb-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-wy-warning" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">玩法（稳定度，不是难度）</p>
            <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-wy-muted">
              <li>· 答对升一档，答错回退一档；D1 时只清连击，不会掉出游戏</li>
              <li>· 从 D1 到 {comboLabel(COMBO_MAX_TIER)} 一共要连对 24 题，达成即通关</li>
              <li>· 一局最多出 {COMBO_MAX_QUESTIONS} 题，通关或答满就结算，先到先结</li>
              <li>· 答错的题会进错题本；这一局不进排行榜</li>
            </ul>
          </div>
        </div>
      </Panel>

      <Panel className="mb-4">
        <p className="mb-2 text-sm font-medium text-wy-muted">档位表</p>
        <div className="space-y-1.5">
          {COMBO_TIER_TARGETS.map((step, index) => {
            const tier = index + 1;
            const cumulative = COMBO_TIER_TARGETS.slice(0, tier).reduce(
              (sum, value) => sum + value,
              0,
            );
            return (
              <div
                key={tier}
                className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs"
              >
                <span className="font-semibold text-white">{comboLabel(tier)}</span>
                <span className="text-wy-muted">
                  本档连对 {step} 题 · 累计 {cumulative} 题
                </span>
                {tier === COMBO_MAX_TIER ? (
                  <span className="text-wy-warning">通关</span>
                ) : (
                  <span className="text-wy-muted" aria-hidden="true">
                    —
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </Panel>

      <Panel className="mb-4 flex items-center justify-between text-xs text-wy-muted">
        <span className="flex items-center gap-1.5">
          <Trophy className="size-3.5" />
          最高档只存在这台手机上，不参与榜单、不同步
        </span>
        <span>
          历史最好：
          <span className="font-semibold text-white">
            {best ? comboLabel(best.tier) : '还没有'}
          </span>
        </span>
      </Panel>

      <PrimaryButton
        type="button"
        className="min-h-12 text-base"
        disabled={startMutation.isPending}
        onClick={() => startMutation.mutate()}
      >
        <Flame className="size-4" />
        {startMutation.isPending ? '正在准备题目…' : '开始闯关'}
      </PrimaryButton>

      <p className="mt-3 text-center text-xs leading-relaxed text-wy-muted">
        中途退出按已答的题结算，不会留在主菜单的「未完成练习」里。
        <Link to="/games" className="ml-1 underline underline-offset-2 hover:text-white">
          换个玩法
        </Link>
      </p>
    </PageShell>
  );
};

export default ComboStartPage;
