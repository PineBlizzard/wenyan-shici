import { Link } from 'react-router-dom';
import { ChevronRight, Link2, ShieldCheck, Timer } from 'lucide-react';
import PageShell from '@/components/wenyan/PageShell';

/**
 * 游戏模式入口（决策 107）。
 *
 * 三种玩法（限时冲刺 / 连击闯关 / 义项配对）统一从这里进，主菜单只留一张「游戏模式」大卡。
 * R6-0 只放已在线的限时冲刺，R6-1 补连击闯关，R6-3 补齐义项配对。
 */
const GamesPage = () => {
  return (
    <PageShell title="游戏模式" subtitle="换个玩法练同一批实词" backTo="/menu">
      <div className="space-y-3">
        <Link
          to="/challenge"
          className="flex min-h-[72px] w-full items-center gap-3 rounded-2xl border border-wy-primary-hover/60 bg-wy-primary/35 p-4 text-left transition-colors hover:bg-wy-primary/50"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-wy-primary/50 text-white">
            <Timer className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold">限时冲刺</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-wy-muted">
              60 / 120 秒抢答，答错扣时、连击加时
            </span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-wy-muted" />
        </Link>

        <Link
          to="/combo"
          className="flex min-h-[72px] w-full items-center gap-3 rounded-2xl border border-white/10 bg-wy-card p-4 text-left transition-colors hover:border-wy-primary-hover/60 hover:bg-white/5"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-wy-warning/20 text-wy-warning">
            <ShieldCheck className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold">连击闯关</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-wy-muted">
              D1–D8 稳定度，答错回退一档，连对 24 题通关
            </span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-wy-muted" />
        </Link>

        <Link
          to="/match"
          className="flex min-h-[72px] w-full items-center gap-3 rounded-2xl border border-white/10 bg-wy-card p-4 text-left transition-colors hover:border-wy-primary-hover/60 hover:bg-white/5"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-wy-gold/15 text-wy-gold">
            <Link2 className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold">义项配对</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-wy-muted">
              3 屏 15 对，左边例句右边义项，连对才算
            </span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-wy-muted" />
        </Link>
      </div>

      <p className="mt-4 text-center text-xs text-wy-muted">
        三种玩法共用同一套题库；游戏局的成绩不进排行榜
      </p>
    </PageShell>
  );
};

export default GamesPage;
