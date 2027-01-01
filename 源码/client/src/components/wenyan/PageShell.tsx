import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Home } from 'lucide-react';

interface PageShellProps {
  title: string;
  subtitle?: string;
  backTo?: string;
  /** 覆盖返回键的行为（离场收尾用）；给了就不再走 `backTo` 链接 */
  onBack?: () => void;
  /** 覆盖首页键的行为；默认跳 `/menu` */
  onHome?: () => void;
  /** 主菜单自身不显示「回首页」 */
  hideHome?: boolean;
  right?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}

const iconButtonClass =
  'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white transition-colors hover:bg-white/10';

/**
 * 全站页面头部（决策 109 / 110）。
 *
 * 「回首页」与「返回」都长在这里，17 个页面自动继承——新页面不许自己再造一套头部，
 * 否则返回目标、离场收尾又会各页一份。
 */
const PageShell = ({
  title,
  subtitle,
  backTo,
  onBack,
  onHome,
  hideHome = false,
  right,
  children,
  wide = false,
}: PageShellProps) => {
  return (
    <div className="wy-min-screen w-full bg-wy-bg text-white">
      <div
        className={
          wide
            ? 'wy-page-bottom-wide mx-auto w-full max-w-6xl px-4 pt-4 md:px-6'
            : 'wy-page-bottom mx-auto w-full max-w-[520px] px-4 pt-4'
        }
      >
        <header className="mb-4 flex items-center gap-3">
          {onBack ? (
            <button type="button" onClick={onBack} aria-label="返回上一页" className={iconButtonClass}>
              <ArrowLeft className="size-5" />
            </button>
          ) : backTo ? (
            <Link to={backTo} aria-label="返回上一页" className={iconButtonClass}>
              <ArrowLeft className="size-5" />
            </Link>
          ) : null}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold tracking-tight">{title}</h1>
            {subtitle ? (
              <p className="mt-0.5 truncate text-xs text-wy-muted">{subtitle}</p>
            ) : null}
          </div>
          {hideHome ? null : onHome ? (
            <button type="button" onClick={onHome} aria-label="回到主菜单" className={iconButtonClass}>
              <Home className="size-5" />
            </button>
          ) : (
            <Link to="/menu" aria-label="回到主菜单" className={iconButtonClass}>
              <Home className="size-5" />
            </Link>
          )}
          {right ? <div className="shrink-0">{right}</div> : null}
        </header>
        {children}
      </div>
    </div>
  );
};

export default PageShell;
