import type { ReactNode } from 'react';

interface QuizHudProps {
  /** 当前第几题（1 起算） */
  current: number;
  total: number;
  correctCount: number;
  /** 有值时显示「连击」，限时局用它 */
  combo?: number;
  /** 进度条上方的内容（限时局的倒计时、连击档位条） */
  headline?: ReactNode;
}

/**
 * 答题页顶部的进度条 + 计数行（决策 6.3 从 QuizPage 抽出来的）。
 *
 * 抽的理由很实在：`QuizPage` 已经 900 多行，R6-1 还要往里塞连击档位条，
 * 再不抽就破千。这里只做"给定数字画进度"，不带任何状态与副作用——
 * 计时、连击、档位逻辑都留在各自的组件里。
 */
const QuizHud = ({ current, total, correctCount, combo, headline }: QuizHudProps) => {
  const progress = total > 0 ? (current / total) * 100 : 0;
  return (
    <div className="mb-4">
      {headline}
      <div className="mb-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-wy-primary transition-all duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">
          第 {current} / {total} 题
        </span>
        <span className="flex items-center gap-3 text-wy-muted">
          {typeof combo === 'number' ? (
            <span>
              连击：
              <span className="tnum font-semibold text-wy-warning">{combo}</span>
            </span>
          ) : null}
          <span>
            答对：
            <span className="tnum font-semibold text-wy-success">{correctCount}</span>
          </span>
        </span>
      </div>
    </div>
  );
};

export default QuizHud;
