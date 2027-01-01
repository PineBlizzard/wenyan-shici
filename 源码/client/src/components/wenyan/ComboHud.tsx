import { useEffect, useRef, useState } from 'react';
import {
  COMBO_MAX_TIER,
  COMBO_TIER_TARGETS,
  comboLabel,
  comboTargetOf,
} from '@shared/api.interface';
import type { ComboBest, ComboProgress } from '@/lib/combo';

interface ComboHudProps {
  progress: ComboProgress;
  /** 历史最高档（localStorage），没打过为空 */
  best: ComboBest | null;
  /** 续做局（本地状态丢了、靠服务端接回来的）：档位只能从 D1 起算，明说一句 */
  resumed?: boolean;
}

/**
 * 连击闯关的档位条（决策 97 / 102）。
 *
 * 术语：对外只叫「稳定度」，不叫难度——题库没有难度标记，"越往上越难"是假的，
 * 真实含义是"要连对多少题才算稳住"。
 *
 * 动效基线（沿用用户定的口径）：回档只做 **4px 下沉 + 变灰 300ms**，
 * 不缩放、不闪烁、不铺全屏。
 */
const ComboHud = ({ progress, best, resumed = false }: ComboHudProps) => {
  const [dropKey, setDropKey] = useState(0);
  const prevTierRef = useRef(progress.tier);

  useEffect(() => {
    if (progress.tier < prevTierRef.current) setDropKey((key) => key + 1);
    prevTierRef.current = progress.tier;
  }, [progress.tier]);

  const target = comboTargetOf(progress.tier);

  return (
    <div className="mb-3" role="status" aria-live="polite">
      <div className="mb-1.5 flex items-center justify-between text-sm">
        <span className="font-semibold text-white">
          稳定度{' '}
          <span className="tnum text-wy-warning">{comboLabel(progress.tier)}</span>
          <span className="ml-1 text-xs font-normal text-wy-muted">
            本档 {progress.progress}/{target}
          </span>
        </span>
        <span className="text-xs text-wy-muted">
          连击 <span className="tnum font-semibold text-white">{progress.streak}</span>
          {best ? (
            <>
              {' · '}最好 <span className="tnum">{comboLabel(best.tier)}</span>
            </>
          ) : null}
        </span>
      </div>

      <div
        key={dropKey}
        className={`flex gap-1 ${dropKey > 0 ? 'wy-combo-drop' : ''}`}
        aria-hidden="true"
      >
        {COMBO_TIER_TARGETS.map((step, index) => {
          const tier = index + 1;
          const passed = tier < progress.tier;
          const active = tier === progress.tier;
          return (
            <span
              key={tier}
              title={`${comboLabel(tier)}：本档连对 ${step} 题`}
              className={`h-2 flex-1 rounded-full transition-colors duration-200 ${
                passed
                  ? 'bg-wy-primary-hover'
                  : active
                    ? 'bg-wy-warning'
                    : 'bg-white/10'
              }`}
            />
          );
        })}
      </div>

      <p className="mt-1.5 text-[11px] text-wy-muted">
        {resumed ? '续做局 · 档位从 D1 重新起算 · ' : ''}
        {progress.tier >= COMBO_MAX_TIER
          ? `再连对 ${Math.max(0, target - progress.progress)} 题通关`
          : '答错回退一档，D1 不再回退'}
      </p>
    </div>
  );
};

export default ComboHud;
