import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { X } from 'lucide-react';

import {
  CHECKIN_REWARD,
  FEED_COST,
  FEED_GROWTH,
  PET_FORMS,
  petFormOf,
  type PetCheckinResponse,
  type PetFeedResponse,
  type PetSnapshot,
} from '@shared/api.interface';
import { feedPet, fetchPetCheckin } from '@/api/wenyan';
import { getApiErrorMessage } from '@/lib/api-error';
import { PET_ART } from '@/lib/pet-art';
import { pickCheckinLine, pickFeedLine, pickPetLine, PET_MAX_LEVEL_LINE } from '@/lib/pet-lines';

/** 抽屉进退场时长（与下面 Tailwind 的 duration-[240ms] 同数，骨架同 WordSenseDrawer） */
const DRAWER_TRANSITION_MS = 240;

/** 抽屉挂载后的防误触窗口：这段时间内不认「点遮罩」（触摸端双击后浏览器补发的合成 click 兜底，R8 发版②验收 BUG-1）；「收起」按钮与 Esc 不受限 */
const MASK_GUARD_MS = 350;

interface PetSheetProps {
  /** 父组件 useQuery 的宠物快照；null = 还没拉到 */
  pet: PetSnapshot | null;
  /** 父组件每次渲染现读的 studentId：喂养 / 签到写路径认它（换人即换 key，不跨账号） */
  studentId?: string;
  onClose: () => void;
  onFed: (next: PetFeedResponse, line: string, leveledUp: boolean) => void;
  onCheckedIn: (next: PetCheckinResponse, line: string) => void;
}

/**
 * 小文的养成面板（R8-04 / 决策 187–190）：底部抽屉。
 *
 * 骨架照 WordSenseDrawer：fixed inset-0 z-40 + bg-black/60 遮罩 + max-w-[520px] 圆角上滑 240ms，
 * 点遮罩 / 「收起」/ Esc 都能关；卸载（换路由）与换账号由父组件负责。
 * 五块：① 名牌 ② 成长 ③ 今日（喂食 / 签到） ④ 五形态图鉴（只读） ⑤ 档案。
 *
 * 数据：pet 由父组件 useQuery(['wenyan','pet',studentId]) 传下来；本组件只负责两次写
 * （喂养 / 签到）与成功后 setQueryData + invalidate(['wenyan','pet'])，缓存立刻反映新快照。
 */
const PetSheet = ({ pet, studentId, onClose, onFed, onCheckedIn }: PetSheetProps) => {
  const queryClient = useQueryClient();
  const studentKey = studentId ?? '';
  const level = pet?.level ?? 1;
  const formIndex = pet?.formIndex ?? petFormOf(level);
  const art = PET_ART[formIndex] ?? PET_ART[0];

  /* ---------- 进退场（240ms） ---------- */
  const [shown, setShown] = useState(false);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  /** 抽屉挂载时刻（Date.now()）：给「点遮罩」的 350ms 防误触窗口用 */
  const openedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    // 先以「收起」形态挂一帧，下一帧再切展开：过渡才播得出来
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => setShown(true));
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, []);

  const requestClose = useCallback((source: 'control' | 'mask' = 'control') => {
    if (closingRef.current) return;
    // 遮罩兜底（BUG-1）：挂载头 350ms 内忽略遮罩触发；「收起」/ Esc 走 'control' 不受限
    if (source === 'mask' && Date.now() - openedAtRef.current < MASK_GUARD_MS) return;
    closingRef.current = true;
    setShown(false);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onClose();
    }, DRAWER_TRANSITION_MS);
  }, [onClose]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [requestClose]);

  /* ---------- ① 名牌：台词与大图开心帧 ---------- */
  const [line, setLine] = useState(() => pickPetLine(level));
  const [happyArt, setHappyArt] = useState(false);
  const artTimerRef = useRef<number | null>(null);
  const flashHappy = () => {
    setHappyArt(true);
    if (artTimerRef.current) window.clearTimeout(artTimerRef.current);
    artTimerRef.current = window.setTimeout(() => setHappyArt(false), 800);
  };

  /* ---------- 面板内飘字（+10 学分 / +20 成长 −20 学分）：抽屉 z40 盖着桌宠，面板里自己飘 ---------- */
  const [panelFloat, setPanelFloat] = useState('');
  const floatTimerRef = useRef<number | null>(null);
  const showPanelFloat = (text: string) => {
    setPanelFloat(text);
    if (floatTimerRef.current) window.clearTimeout(floatTimerRef.current);
    floatTimerRef.current = window.setTimeout(() => setPanelFloat(''), 900);
  };

  useEffect(
    () => () => {
      if (artTimerRef.current) window.clearTimeout(artTimerRef.current);
      if (floatTimerRef.current) window.clearTimeout(floatTimerRef.current);
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    },
    [],
  );

  /* ---------- 写路径：喂养 / 签到（判定全在服务端，这里只消费结果） ---------- */
  const feedMutation = useMutation({
    mutationFn: () => feedPet(studentKey),
    retry: false,
    onSuccess: (next) => {
      queryClient.setQueryData(['wenyan', 'pet', studentKey], next);
      const feedLine = pickFeedLine(next.level, next.line);
      setLine(feedLine);
      flashHappy();
      showPanelFloat(`+${FEED_GROWTH} 成长 · −${FEED_COST} 学分`);
      onFed(next, feedLine, next.leveledUp);
      void queryClient.invalidateQueries({ queryKey: ['wenyan', 'pet'] });
    },
    onError: (error: unknown) => toast.error(getApiErrorMessage(error, '喂养失败，稍后再试')),
  });

  const checkinMutation = useMutation({
    mutationFn: () => fetchPetCheckin(studentKey),
    retry: false,
    onSuccess: (next) => {
      queryClient.setQueryData(['wenyan', 'pet', studentKey], next);
      const checkinLine = pickCheckinLine(next.line);
      setLine(checkinLine);
      if (next.gained > 0) {
        flashHappy();
        showPanelFloat(`+${next.gained} 学分`);
      }
      onCheckedIn(next, checkinLine);
      void queryClient.invalidateQueries({ queryKey: ['wenyan', 'pet'] });
    },
    onError: (error: unknown) => toast.error(getApiErrorMessage(error, '签到失败，稍后再试')),
  });

  /* ---------- 派生读数（全来自快照，不自己算账） ---------- */
  const credits = pet?.credits ?? 0;
  const fedToday = pet?.fedToday ?? 0;
  const feedCap = pet?.feedCap ?? 0;
  const maxLevel = pet?.maxLevel ?? false;
  const exp = pet?.exp ?? 0;
  const need = pet?.expNeed ?? 0;
  const ratio = need > 0 ? Math.min(1, Math.max(0, exp / need)) : 1;
  const checkedInToday = pet?.checkedInToday ?? false;
  const streak = pet?.checkinStreak ?? 0;
  const reward = pet?.checkinReward ?? CHECKIN_REWARD;

  const feedReason = !pet
    ? ''
    : maxLevel
      ? PET_MAX_LEVEL_LINE
      : fedToday >= feedCap
        ? `今天已经喂过 ${feedCap} 次啦，明天再来～`
        : credits < FEED_COST
          ? `学分不够，先答对几题攒一攒（还差 ${FEED_COST - credits} 分）`
          : '';
  const feedDisabled = !pet || feedMutation.isPending || feedReason !== '';
  const checkinDisabled = !pet || checkinMutation.isPending || checkedInToday;

  /** ② 再喂几次升级（每次 +FEED_GROWTH 成长） */
  const feedsToNextLevel = maxLevel ? 0 : Math.max(0, Math.ceil((need - exp) / FEED_GROWTH));
  /** ② 距下一形态还差几级（没有下一形态 = 已满级） */
  const nextForm = PET_FORMS.find((form) => form.fromLevel > level) ?? null;
  const levelsToNextForm = nextForm ? nextForm.fromLevel - level : 0;

  const checkinLabel = checkinMutation.isPending
    ? '签到中…'
    : checkedInToday
      ? `今日已签 · 连签 ${streak} 天`
      : `签到 +${reward}`;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center">
      {/*
       * 遮罩：点一下关抽屉（240ms 淡出，播完才真的卸载）。
       * 用 onPointerDown 而不是 onClick（R8 发版②验收 BUG-1）：触摸端双击开抽屉后，浏览器会在 touchend 后
       * ~20ms 补发一次合成 click，落点还是手指原位（宠物原先所在的屏幕下方，正好压在这张遮罩上）；
       * 此时抽屉还在 translate-y-full 屏外（要等双 rAF 才上滑），click 打到遮罩就把抽屉立刻关掉（只活 266ms）。
       * 合成 click 不带对应的 pointerdown，所以 pointerdown 关闭天然免疫；只认落在遮罩自身、鼠标只认左键。
       * onClick 只接键盘激活（Enter / Space 触发的 click 的 detail 恒为 0），鼠标 / 触摸的 click 一律不认。
       */}
      <button
        type="button"
        aria-label="关闭养成面板"
        onPointerDown={(event) => {
          if (event.currentTarget !== event.target) return;
          if (event.pointerType === 'mouse' && event.button !== 0) return;
          requestClose('mask');
        }}
        onClick={(event) => {
          if (event.detail === 0) requestClose();
        }}
        className={`absolute inset-0 cursor-default bg-black/60 transition-opacity duration-[240ms] ease-out motion-reduce:transition-none ${
          shown ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="小文的养成面板"
        className={`pet-sheet relative z-10 max-h-[min(72vh,560px)] w-full max-w-[520px] overflow-y-auto overscroll-contain rounded-t-2xl border-t border-white/15 bg-[#151823] px-4 pb-6 shadow-2xl transition-transform duration-[240ms] ease-out motion-reduce:transition-none ${
          shown ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        {/* 吸顶头：抓手条 + 收起，不随内容滚走 */}
        <div className="sticky top-0 z-10 -mx-4 bg-[#151823] px-4 pb-2 pt-3">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-white">小文的养成面板</h2>
            <button
              type="button"
              onClick={() => requestClose()}
              className="flex min-h-10 shrink-0 items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-3 text-sm font-medium text-white transition-colors hover:bg-white/15"
            >
              <X className="size-4" />
              收起
            </button>
          </div>
        </div>

        {/* ① 名牌：大图点一下亮开心帧 0.8s + 称号 + 一句台词 */}
        <section className="mt-1 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
          <button
            type="button"
            onClick={flashHappy}
            aria-label="摸摸小文的头"
            className="block shrink-0 rounded-xl"
            style={{ width: 88, height: 88 }}
          >
            <img
              src={happyArt ? art.happy : art.base}
              alt=""
              draggable={false}
              className="size-full select-none object-contain"
            />
          </button>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-bold text-white">
              <span>小文</span>
              <span className="tnum rounded-lg bg-wy-primary/30 px-1.5 py-0.5 text-xs font-semibold text-wy-primary-hover">
                Lv.{level}
              </span>
              <span className="text-xs font-medium text-wy-muted">{pet?.formName ?? '蛋'}</span>
            </p>
            <p className="mt-1.5 break-words text-sm leading-relaxed text-wy-muted">{line}</p>
          </div>
        </section>

        {/* ② 成长：经验条 + 再喂几次升级 + 距下一形态还差几级 */}
        <section className="mt-3 rounded-2xl border border-white/10 bg-white/5 p-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-white">成长</span>
            <span className="tnum text-wy-muted">{maxLevel ? '已满级' : `${exp} / ${need}`}</span>
          </div>
          <div
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={need > 0 ? need : 100}
            aria-valuenow={maxLevel ? need : exp}
          >
            <div
              className="h-full rounded-full bg-wy-primary transition-[width] duration-300"
              style={{ width: `${Math.round(ratio * 100)}%` }}
            />
          </div>
          <p className="tnum mt-2 text-xs text-wy-muted">
            {maxLevel ? '已满级' : `再喂 ${feedsToNextLevel} 次升级（每次 +${FEED_GROWTH}）`}
          </p>
          <p className="mt-0.5 text-xs text-wy-muted">
            {maxLevel
              ? '已满级，学分留着给我买新衣服吧～'
              : `距下一形态「${nextForm?.name ?? '完全体'}」还差 ${levelsToNextForm} 级`}
          </p>
        </section>

        {/* ③ 今日：三格数字 + 喂食 / 签到两个按钮 */}
        <section className="relative mt-3 rounded-2xl border border-white/10 bg-white/5 p-3">
          {panelFloat ? (
            <span className="pet-float" style={{ right: 12, top: -8 }}>
              {panelFloat}
            </span>
          ) : null}
          <p className="text-xs font-semibold text-white">今日</p>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-white/5 py-2">
              <p className="tnum text-base font-bold text-white">{credits}</p>
              <p className="mt-0.5 text-[11px] text-wy-muted">学分余额</p>
            </div>
            <div className="rounded-xl bg-white/5 py-2">
              <p className="tnum text-base font-bold text-white">{pet?.creditRemainingToday ?? 0}</p>
              <p className="mt-0.5 text-[11px] text-wy-muted">今日还可拿</p>
            </div>
            <div className="rounded-xl bg-white/5 py-2">
              <p className="tnum text-base font-bold text-white">
                {fedToday}/{feedCap}
              </p>
              <p className="mt-0.5 text-[11px] text-wy-muted">今日已喂</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => feedMutation.mutate()}
              disabled={feedDisabled}
              className={`min-h-11 rounded-xl px-2 text-sm font-semibold transition-colors ${
                feedDisabled
                  ? 'cursor-not-allowed bg-white/8 text-wy-muted'
                  : 'bg-wy-primary text-white hover:bg-wy-primary-hover active:scale-[0.99]'
              }`}
            >
              {feedMutation.isPending ? '喂养中…' : maxLevel ? '已满级' : `喂食 −${FEED_COST}`}
            </button>
            <button
              type="button"
              onClick={() => checkinMutation.mutate()}
              disabled={checkinDisabled}
              className={`min-h-11 rounded-xl px-2 text-sm font-semibold transition-colors ${
                checkinDisabled
                  ? 'cursor-not-allowed bg-white/8 text-wy-muted'
                  : 'bg-wy-gold text-[#1A1A2E] hover:brightness-105 active:scale-[0.99]'
              }`}
            >
              {checkinLabel}
            </button>
          </div>
          {feedReason ? (
            <p className="mt-1.5 text-center text-[11px] leading-relaxed text-wy-muted">{feedReason}</p>
          ) : null}
          {streak > 0 ? (
            <p className="mt-1.5 text-center text-[11px] text-wy-muted">已连签 {streak} 天</p>
          ) : null}
        </section>

        {/* ④ 五形态图鉴：只读不可点；未解锁压暗 + 「Lv.X 解锁」，当前档金环 + 「当前」 */}
        <section className="mt-3 rounded-2xl border border-white/10 bg-white/5 p-3">
          <p className="text-xs font-semibold text-white">五形态图鉴</p>
          <div className="mt-2 grid grid-cols-5 gap-1.5">
            {PET_FORMS.map((form) => {
              const unlocked = level >= form.fromLevel;
              const current = form.index === formIndex;
              const thumb = PET_ART[form.index] ?? PET_ART[0];
              return (
                <div
                  key={form.index}
                  data-form={form.index}
                  data-state={current ? 'current' : unlocked ? 'unlocked' : 'locked'}
                  className={`flex select-none flex-col items-center rounded-xl border px-0.5 pb-1.5 pt-2 text-center ${
                    current
                      ? 'border-wy-gold/70 bg-wy-gold/10 ring-2 ring-wy-gold'
                      : 'border-white/10 bg-white/5'
                  } ${unlocked ? '' : 'opacity-40 grayscale'}`}
                >
                  <img
                    src={thumb.base}
                    alt=""
                    draggable={false}
                    className="size-12 select-none object-contain"
                  />
                  <p className="mt-1 whitespace-nowrap text-[11px] font-medium leading-tight text-white">
                    {form.name}
                  </p>
                  <p className="tnum whitespace-nowrap text-[10px] leading-tight text-wy-muted">
                    Lv.{form.fromLevel}–{form.toLevel}
                  </p>
                  <p
                    className={`mt-0.5 whitespace-nowrap text-[10px] leading-tight ${
                      current ? 'font-semibold text-wy-gold' : 'text-wy-muted'
                    }`}
                  >
                    {current ? '当前' : unlocked ? '\u00a0' : `Lv.${form.fromLevel} 解锁`}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* ⑤ 档案：2×2 累计数字 + 一句静态小设定 */}
        <section className="mt-3 rounded-2xl border border-white/10 bg-white/5 p-3">
          <p className="text-xs font-semibold text-white">档案</p>
          <div className="mt-2 grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl bg-white/5 py-2">
              <p className="tnum text-base font-bold text-white">{pet?.companionDays ?? 0} 天</p>
              <p className="mt-0.5 text-[11px] text-wy-muted">陪伴</p>
            </div>
            <div className="rounded-xl bg-white/5 py-2">
              <p className="tnum text-base font-bold text-white">{pet?.totalCreditEarned ?? 0} 学分</p>
              <p className="mt-0.5 text-[11px] text-wy-muted">累计答对得</p>
            </div>
            <div className="rounded-xl bg-white/5 py-2">
              <p className="tnum text-base font-bold text-white">{pet?.totalFeedCount ?? 0} 次</p>
              <p className="mt-0.5 text-[11px] text-wy-muted">累计喂养</p>
            </div>
            <div className="rounded-xl bg-white/5 py-2">
              <p className="tnum text-base font-bold text-white">{pet?.totalCheckinCount ?? 0} 天</p>
              <p className="mt-0.5 text-[11px] text-wy-muted">累计签到</p>
            </div>
          </div>
          <p className="mt-2.5 text-center text-[11px] leading-relaxed text-wy-muted">
            小文是书页里孵出来的小麒麟：你每答对一道题，它就多长一分气力。
          </p>
        </section>
      </div>
    </div>
  );
};

export default PetSheet;
