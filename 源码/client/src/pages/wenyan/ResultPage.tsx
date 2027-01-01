import { Link } from 'react-router-dom';
import { BookMarked, Flame, Link2, RotateCcw, ShieldCheck, Timer, Trophy } from 'lucide-react';
import { COMBO_MAX_TIER, MATCH_TOTAL_PAIRS, comboLabel } from '@shared/api.interface';
import {
  formatAccuracy,
  formatDuration,
  getResultTier,
  loadLastResult,
} from '@/lib/wenyan';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import PrimaryButton from '@/components/wenyan/PrimaryButton';
import EmptyState from '@/components/wenyan/EmptyState';

const ResultPage = () => {
  const summary = loadLastResult();

  if (!summary) {
    return (
      <PageShell title="练习结果" backTo="/menu">
        <EmptyState
          title="暂无结算结果"
          description="去完成一次练习后，这里会显示正确率和答题统计。"
          action={
            <PrimaryButton asChild>
              <Link to="/menu">返回主菜单</Link>
            </PrimaryButton>
          }
        />
      </PageShell>
    );
  }

  const total = summary.totalAnswered > 0 ? summary.totalAnswered : summary.plannedCount;
  const correct = summary.correctCount;
  const wrong = Math.max(0, total - correct);
  const accuracy = summary.accuracy;

  // 限时局：只看得分、连击和时间，不给"正确率等级"那套话术
  if (summary.mode === 'timed') {
    const timed = summary.timed;
    // 限时分支不用 plannedCount 兜底（决策 92）：零作答就说零作答，
    // 否则一局没答的会显示"共作答 60 题 · 答错 60 题"，和库里的 totalAnswered=0 冲突。
    const timedTotal = summary.totalAnswered;
    const timedWrong = Math.max(0, timedTotal - summary.correctCount);
    const avgSec =
      timedTotal > 0 && summary.durationSeconds ? summary.durationSeconds / timedTotal : null;
    return (
      <PageShell title="限时冲刺" subtitle={summary.scopeText}>
        <Panel className="mb-3 border-2 border-wy-primary-hover/60 py-6 text-center">
          <p className="flex items-center justify-center gap-2 text-sm text-wy-muted">
            <Flame className="size-4 text-wy-warning" />
            本局答对
          </p>
          <p className="tnum mt-1 text-5xl font-bold text-white">{correct}</p>
          <p className="mt-2 text-sm text-wy-muted">
            共作答 {timedTotal} 题 · 答错 {timedWrong} 题 · 正确率 {formatAccuracy(accuracy)}
          </p>
          {timed?.exhausted ? (
            <p className="mt-3 rounded-lg bg-wy-success/15 px-3 py-1.5 text-xs font-semibold text-wy-success">
              本轮题目已答完
            </p>
          ) : null}
        </Panel>

        <div className="mb-3 grid grid-cols-3 gap-3">
          <Panel className="p-3 text-center">
            <p className="text-xs text-wy-muted">最高连击</p>
            <p className="tnum mt-1 text-2xl font-bold text-wy-warning">
              {timed?.maxCombo ?? 0}
            </p>
          </Panel>
          <Panel className="p-3 text-center">
            <p className="text-xs text-wy-muted">平均每题</p>
            <p className="tnum mt-1 text-2xl font-bold">
              {avgSec === null ? '—' : avgSec.toFixed(1)}
            </p>
            <p className="text-[10px] text-wy-muted">秒</p>
          </Panel>
          <Panel className="p-3 text-center">
            <p className="text-xs text-wy-muted">加时 / 扣时</p>
            <p className="tnum mt-1 text-base font-bold">
              <span className="text-wy-success">+{timed?.bonusSec ?? 0}</span>
              <span className="text-wy-muted"> / </span>
              <span className="text-wy-danger">−{timed?.penaltySec ?? 0}</span>
            </p>
            <p className="text-[10px] text-wy-muted">秒</p>
          </Panel>
        </div>

        <Panel className="mb-4 flex items-center justify-between text-xs text-wy-muted">
          <span className="flex items-center gap-1.5">
            <Timer className="size-3.5" />
            本局用时：{formatDuration(summary.durationSeconds)}
          </span>
          <span>这局已计入限时榜</span>
        </Panel>

        <p className="mb-3 text-center text-xs text-wy-gold">
          本局获得学分 <span className="tnum font-semibold">+{summary.creditGained ?? 0}</span>
        </p>

        <div className="space-y-3">
          <PrimaryButton asChild className="min-h-12 text-base">
            <Link to="/challenge">
              <RotateCcw className="size-4" />
              再来一局
            </Link>
          </PrimaryButton>
          <PrimaryButton tone="secondary" asChild className="min-h-12 text-base">
            <Link to="/leaderboard">
              <Trophy className="size-4" />
              查看限时榜
            </Link>
          </PrimaryButton>
          <PrimaryButton tone="secondary" asChild className="min-h-12 text-base">
            <Link to="/menu">返回首页</Link>
          </PrimaryButton>
        </div>
      </PageShell>
    );
  }

  // 连击闯关：只看得分与档位，不给"正确率等级"那套话术，也没有排行入口（决策 99）
  if (summary.mode === 'combo') {
    const comboMeta = summary.combo;
    const maxTier = comboMeta?.maxTier ?? 1;
    return (
      <PageShell title="连击闯关" subtitle={summary.scopeText}>
        <Panel className="mb-3 border-2 border-wy-primary-hover/60 py-6 text-center">
          <p className="flex items-center justify-center gap-2 text-sm text-wy-muted">
            <ShieldCheck className="size-4 text-wy-warning" />
            本局稳定度
          </p>
          <p className="tnum mt-1 text-5xl font-bold text-white">{comboLabel(maxTier)}</p>
          <p className="mt-2 text-sm text-wy-muted">
            共作答 {summary.totalAnswered} 题 · 答对 {correct} 题 · 正确率{' '}
            {formatAccuracy(accuracy)}
          </p>
          {comboMeta?.cleared ? (
            <p className="mt-3 rounded-lg bg-wy-success/15 px-3 py-1.5 text-xs font-semibold text-wy-success">
              通关：连对 24 题达成 D{COMBO_MAX_TIER}
            </p>
          ) : (
            <p className="mt-3 rounded-lg bg-white/5 px-3 py-1.5 text-xs text-wy-muted">
              答满 {summary.plannedCount} 题收工，最高到 {comboLabel(maxTier)}
            </p>
          )}
        </Panel>

        <div className="mb-3 grid grid-cols-3 gap-3">
          <Panel className="p-3 text-center">
            <p className="text-xs text-wy-muted">最长连击</p>
            <p className="tnum mt-1 text-2xl font-bold text-wy-warning">
              {comboMeta?.maxStreak ?? 0}
            </p>
          </Panel>
          <Panel className="p-3 text-center">
            <p className="text-xs text-wy-muted">本局用时</p>
            <p className="tnum mt-1 text-2xl font-bold">
              {formatDuration(summary.durationSeconds)}
            </p>
          </Panel>
          <Panel className="p-3 text-center">
            <p className="text-xs text-wy-muted">历史最好</p>
            <p className="tnum mt-1 text-2xl font-bold text-white">
              {comboMeta?.bestTier ? comboLabel(comboMeta.bestTier) : '—'}
            </p>
            <p className="text-[10px] text-wy-muted">只存本机</p>
          </Panel>
        </div>

        <Panel className="mb-4 text-xs text-wy-muted">
          这一局不进排行榜；答错的题已进错题本，可以单独重做。
        </Panel>

        <p className="mb-3 text-center text-xs text-wy-gold">
          本局获得学分 <span className="tnum font-semibold">+{summary.creditGained ?? 0}</span>
        </p>

        <div className="space-y-3">
          <PrimaryButton asChild className="min-h-12 text-base">
            <Link to="/combo">
              <RotateCcw className="size-4" />
              再来一局
            </Link>
          </PrimaryButton>
          <PrimaryButton tone="secondary" asChild className="min-h-12 text-base">
            <Link to="/wrong-book">
              <BookMarked className="size-4" />
              看错题本
            </Link>
          </PrimaryButton>
          <PrimaryButton tone="secondary" asChild className="min-h-12 text-base">
            <Link to="/menu">返回首页</Link>
          </PrimaryButton>
        </div>
      </PageShell>
    );
  }

  // 义项配对：15 对的口径（A26），不给"正确率等级"话术，也没有排行入口（决策 99 / 127）
  if (summary.mode === 'match') {
    // 一屏 5 对一提交，全交完就是 15；中途走掉按实际提交的对数算，不拿 plannedCount 兜底
    const totalPairs = summary.totalAnswered > 0 ? summary.totalAnswered : MATCH_TOTAL_PAIRS;
    const wrongPairs = Math.max(0, totalPairs - correct);
    return (
      <PageShell title="义项配对" subtitle={summary.scopeText}>
        <Panel className="mb-3 border-2 border-wy-gold/40 py-6 text-center">
          <p className="flex items-center justify-center gap-2 text-sm text-wy-muted">
            <Link2 className="size-4 text-wy-gold" />
            本局连对
          </p>
          <p className="tnum mt-1 text-5xl font-bold text-white">{correct}</p>
          <p className="mt-2 text-sm text-wy-muted">
            共 {totalPairs} 对 · 连错 {wrongPairs} 对 · 正确率 {formatAccuracy(accuracy)}
          </p>
        </Panel>

        <div className="mb-3 grid grid-cols-3 gap-3">
          <Panel className="p-3 text-center">
            <p className="text-xs text-wy-muted">总对数</p>
            <p className="tnum mt-1 text-2xl font-bold">{totalPairs}</p>
          </Panel>
          <Panel className="p-3 text-center">
            <p className="text-xs text-wy-muted">连对</p>
            <p className="tnum mt-1 text-2xl font-bold text-wy-success">{correct}</p>
          </Panel>
          <Panel className="p-3 text-center">
            <p className="text-xs text-wy-muted">连错</p>
            <p className="tnum mt-1 text-2xl font-bold text-wy-danger">{wrongPairs}</p>
          </Panel>
        </div>

        <Panel className="mb-4 text-xs leading-relaxed text-wy-muted">
          这一局只算自己的成绩；连错的 {wrongPairs} 对已进错题本，可以单独重做。
        </Panel>

        <p className="mb-3 text-center text-xs text-wy-gold">
          本局获得学分 <span className="tnum font-semibold">+{summary.creditGained ?? 0}</span>
        </p>

        <div className="space-y-3">
          <PrimaryButton asChild className="min-h-12 text-base">
            <Link to="/match">
              <RotateCcw className="size-4" />
              再来一局
            </Link>
          </PrimaryButton>
          <PrimaryButton tone="secondary" asChild className="min-h-12 text-base">
            <Link to="/wrong-book">
              <BookMarked className="size-4" />
              看错题本
            </Link>
          </PrimaryButton>
          <PrimaryButton tone="secondary" asChild className="min-h-12 text-base">
            <Link to="/menu">返回首页</Link>
          </PrimaryButton>
        </div>
      </PageShell>
    );
  }

  const tier = getResultTier(accuracy);

  return (
    <PageShell title="练习结果" subtitle={summary.scopeText}>
      <Panel
        className="mb-3 border-2 py-6 text-center"
        style={{ borderColor: tier.border, backgroundColor: tier.background }}
      >
        <p className="text-2xl font-bold" style={{ color: tier.color }}>
          {tier.title}
        </p>
        <p
          className="tnum mt-3 text-5xl font-bold"
          style={{ color: tier.color }}
        >
          {formatAccuracy(accuracy)}
        </p>
        <p className="mt-2 text-sm text-wy-muted">本次正确率</p>
        <p className="mt-3 text-xs text-wy-muted">{tier.description}</p>
      </Panel>

      <p className="mb-3 text-center text-xs text-wy-gold">
        本局获得学分 <span className="tnum font-semibold">+{summary.creditGained ?? 0}</span>
      </p>

      <div className="mb-3 grid grid-cols-3 gap-3">
        <Panel className="p-3 text-center">
          <p className="text-xs text-wy-muted">总题数</p>
          <p className="tnum mt-1 text-2xl font-bold">{total}</p>
        </Panel>
        <Panel className="p-3 text-center">
          <p className="text-xs text-wy-muted">答对</p>
          <p className="tnum mt-1 text-2xl font-bold text-wy-success">{correct}</p>
        </Panel>
        <Panel className="p-3 text-center">
          <p className="text-xs text-wy-muted">答错</p>
          <p className="tnum mt-1 text-2xl font-bold text-wy-danger">{wrong}</p>
        </Panel>
      </div>

      <Panel className="mb-4 flex items-center justify-between text-xs text-wy-muted">
        <span>范围：{summary.scopeText}</span>
        <span>耗时：{formatDuration(summary.durationSeconds)}</span>
      </Panel>

      <div className="space-y-3">
        <PrimaryButton
          tone="secondary"
          asChild
          className="min-h-12 text-base"
        >
          <Link to="/select">重新选择分组</Link>
        </PrimaryButton>
        <PrimaryButton asChild className="min-h-12 text-base">
          <Link to="/wrong-review">
            <RotateCcw className="size-4" />
            重做错题
          </Link>
        </PrimaryButton>
        <PrimaryButton tone="secondary" asChild className="min-h-12 text-base">
          <Link to="/menu">返回首页</Link>
        </PrimaryButton>
      </div>
    </PageShell>
  );
};

export default ResultPage;
