import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * 页面转场覆盖层（第五轮 R5-1）。
 *
 * 只做一件事：location.pathname 一变，就给固定定位的覆盖层加一个 is-playing，
 * 到点再撤掉。**不包裹页面、不延迟挂载、不做双页共存**——否则答题页会被重挂载，
 * 恢复逻辑重跑一遍，C13/C21 直接崩。
 *
 * 动画本体在 page-transition.css，这里只负责造型与调度。
 */

/** 与 page-transition.css 的 --pt-dur 保持一致 */
const TRANSITION_MS = 360;

/** 触发跳转的那一下点击不算"跳过"，留 90ms 保护期，避免自己把自己掐掉 */
const SKIP_GUARD_MS = 90;

/** 跳过时的淡出时长，和 CSS 里 .is-skipping 的 transition 对齐 */
const SKIP_FADE_MS = 100;

/** 首屏与从入口页出发的第一次跳转都不播（决策 65） */
const NO_PLAY_FROM = new Set(['/']);

/** 奶龙点赞徽标：内联 SVG，不额外引资源文件，改造型只改这一段 */
const NailongMark = () => (
  <svg className="pt__svg" viewBox="2 0 176 200" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="ptBodyGrad" x1="30%" y1="6%" x2="74%" y2="96%">
        <stop offset="0%" stopColor="#FBE47E" />
        <stop offset="40%" stopColor="#F4D24E" />
        <stop offset="100%" stopColor="#E5BA35" />
      </linearGradient>
      <linearGradient id="ptBellyGrad" x1="42%" y1="0%" x2="58%" y2="100%">
        <stop offset="0%" stopColor="#F7F1E2" />
        <stop offset="100%" stopColor="#E7DFC9" />
      </linearGradient>
      <linearGradient id="ptHandGrad" x1="22%" y1="0%" x2="86%" y2="100%">
        <stop offset="0%" stopColor="#9C9285" />
        <stop offset="58%" stopColor="#8B8174" />
        <stop offset="100%" stopColor="#776E5D" />
      </linearGradient>
      {/* 上窄下宽的豆形身体：矮、肚子圆 */}
      <path
        id="ptBodyPath"
        d="M82 24C100 24 108 40 108 60c0 14 6 24 14 38 12 20 18 40 18 54 0 20-16 32-58 32S24 172 24 152c0-14 6-34 18-54 8-14 14-24 14-38 0-20 8-36 26-36Z"
      />
      <clipPath id="ptBodyClip">
        <use href="#ptBodyPath" />
      </clipPath>
    </defs>

    <use href="#ptBodyPath" fill="url(#ptBodyGrad)" />
    <g clipPath="url(#ptBodyClip)">
      <ellipse cx="82" cy="142" rx="46" ry="54" fill="url(#ptBellyGrad)" />
      <ellipse cx="64" cy="46" rx="24" ry="15" fill="#FFF4B4" opacity="0.45" />
      <ellipse cx="138" cy="164" rx="30" ry="36" fill="#D8A829" opacity="0.28" />
    </g>

    {/* 左臂：只靠一道折痕区分（参考图里手就是贴着身体的） */}
    <path
      d="M52 110C48 128 45 142 46 152"
      fill="none"
      stroke="#F0CC4C"
      strokeWidth="17"
      strokeLinecap="round"
    />
    <path
      d="M59 112C55 130 52 143 53 151"
      fill="none"
      stroke="#D9AD33"
      strokeWidth="1.4"
      strokeLinecap="round"
      opacity="0.85"
    />

    {/* 点赞手：拇指单独成组，做局部放大 */}
    <g className="pt__thumb">
      <g transform="rotate(-7 133 98)">
        <rect x="120" y="52" width="19" height="50" rx="9.5" fill="url(#ptHandGrad)" />
        <ellipse cx="125" cy="64" rx="4.5" ry="9" fill="#FFFFFF" opacity="0.13" />
      </g>
    </g>

    {/* 拳头 + 指节沟 */}
    <rect x="116" y="90" width="40" height="52" rx="20" fill="url(#ptHandGrad)" />
    <path
      d="M140 104h14M138 118h16M140 131h12"
      stroke="#6E6558"
      strokeWidth="2"
      strokeLinecap="round"
      fill="none"
    />
    <ellipse cx="124" cy="98" rx="7" ry="4" fill="#FFFFFF" opacity="0.1" />

    {/* 脸：挤在头顶，眼睛贴着轮廓 */}
    <g>
      <circle cx="70" cy="44" r="7" fill="#FBFBF2" stroke="#4A4A3A" strokeWidth="1.2" />
      <circle cx="70" cy="44.6" r="4" fill="#7C8B4E" />
      <circle cx="70" cy="44.6" r="2.5" fill="#26261E" />
      <circle cx="68.4" cy="42.6" r="1.3" fill="#FFFFFF" />

      <circle cx="94" cy="44" r="7" fill="#FBFBF2" stroke="#4A4A3A" strokeWidth="1.2" />
      <circle cx="94" cy="44.6" r="4" fill="#7C8B4E" />
      <circle cx="94" cy="44.6" r="2.5" fill="#26261E" />
      <circle cx="92.4" cy="42.6" r="1.3" fill="#FFFFFF" />
    </g>
    <path
      d="M76 55Q82 59.5 88 55"
      fill="none"
      stroke="#7A6B45"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

const PageTransition = () => {
  const { pathname } = useLocation();
  const overlayRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);
  /** 保护期截止时间（performance.now 口径） */
  const skipGuardRef = useRef(0);

  useEffect(() => {
    const from = pathRef.current;
    pathRef.current = pathname;

    // 首屏不播；从入口页出发的第一次也不播
    if (from === null || NO_PLAY_FROM.has(from)) return;

    // 系统开了"减弱动态效果"就直接不播，页面照常出现
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const el = overlayRef.current;
    if (!el) return;

    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    el.classList.remove('is-playing', 'is-skipping');
    el.style.setProperty('--pt-dur', `${TRANSITION_MS}ms`);
    // 强制重排：连点导航时也能从头重播，而不是"没反应过来"
    void el.offsetWidth;
    el.classList.add('is-playing');
    skipGuardRef.current = window.performance.now() + SKIP_GUARD_MS;

    timerRef.current = window.setTimeout(() => {
      el.classList.remove('is-playing', 'is-skipping');
      timerRef.current = null;
    }, TRANSITION_MS + 60);
  }, [pathname]);

  // 点任意处立即结束动画（覆盖层不接事件，所以监听 document）
  useEffect(() => {
    const handleSkip = () => {
      const el = overlayRef.current;
      if (!el || !el.classList.contains('is-playing')) return;
      if (window.performance.now() < skipGuardRef.current) return;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      el.classList.add('is-skipping');
      timerRef.current = window.setTimeout(() => {
        el.classList.remove('is-playing', 'is-skipping');
        timerRef.current = null;
      }, SKIP_FADE_MS);
    };

    document.addEventListener('click', handleSkip, true);
    return () => document.removeEventListener('click', handleSkip, true);
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  return (
    <div className="pt" ref={overlayRef} aria-hidden="true">
      <div className="pt__mascot">
        <NailongMark />
      </div>
    </div>
  );
};

export default PageTransition;
