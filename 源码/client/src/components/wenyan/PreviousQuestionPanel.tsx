import { ChevronDown, ChevronLeft, ChevronUp } from 'lucide-react';
import Panel from '@/components/wenyan/Panel';
import type { QuizQuestion, StoredAnswer } from '@/lib/wenyan';

interface PreviousQuestionPanelProps {
  /** 当前是第几题（上一题就是 index − 1） */
  index: number;
  question: QuizQuestion;
  answer: StoredAnswer;
  open: boolean;
  onToggle: () => void;
}

/**
 * 「上一题解析」折叠块。
 *
 * 从 `QuizPage` 里搬出来：这一段 JSX 有 100 多行，全是"把上一题的选项按
 * 正确/误选上色 + 三行文字"，和答题状态机毫无关系；留在页面里只会让
 * 页面继续破千。行为一个字节没改（折叠按钮的可访问性属性也是原样搬的）。
 */
const PreviousQuestionPanel = ({
  index,
  question,
  answer,
  open,
  onToggle,
}: PreviousQuestionPanelProps) => {
  return (
    <div className="mb-3">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls="previous-question-detail"
        className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left text-xs text-wy-muted transition-colors hover:border-wy-primary-hover/60 hover:bg-white/10 hover:text-white"
      >
        <ChevronLeft className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate">
          上一题：第 {index} 题 · {open ? '点击收起上一题解析' : '点击查看上一题解析'}
        </span>
        {open ? (
          <ChevronUp className="size-4 shrink-0" />
        ) : (
          <ChevronDown className="size-4 shrink-0" />
        )}
      </button>

      {open ? (
        <Panel id="previous-question-detail" className="mt-2 border-white/10 bg-white/5 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">上一题 · 第 {index} 题</p>
            <span
              className={`shrink-0 rounded-lg px-2 py-0.5 text-xs font-semibold ${
                answer.isCorrect
                  ? 'bg-wy-success/15 text-wy-success'
                  : 'bg-wy-danger/15 text-wy-danger'
              }`}
            >
              {answer.isCorrect ? '回答正确' : '回答错误'}
            </span>
          </div>

          <div className="mt-2 flex items-center gap-2">
            <span className="rounded-lg bg-wy-primary/40 px-2 py-0.5 text-xs font-semibold text-white">
              {question.word}
            </span>
            <span className="text-xs text-wy-muted">第 {question.groupNo} 组</span>
          </div>

          <p className="mt-2 break-words text-sm font-medium leading-6">{question.stem}</p>

          <div className="mt-2 space-y-1.5">
            {question.shuffledOptions.map((option: string) => {
              const isCorrectOption = option === answer.correctAnswer;
              const isSelected = option === answer.selectedOption;
              return (
                <div
                  key={option}
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-sm ${
                    isCorrectOption
                      ? 'border-wy-success/40 bg-wy-success/10 text-white'
                      : isSelected
                        ? 'border-wy-danger/40 bg-wy-danger/10 text-white'
                        : 'border-white/10 bg-white/5 text-wy-muted'
                  }`}
                >
                  <span className="min-w-0 flex-1 break-words">{option}</span>
                  <span className="flex shrink-0 flex-col items-end gap-0.5 text-[11px]">
                    {isCorrectOption ? <span className="text-wy-success">正确答案</span> : null}
                    {isSelected ? (
                      <span className={answer.isCorrect ? 'text-wy-success' : 'text-wy-danger'}>
                        你的选择
                      </span>
                    ) : null}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-3 space-y-1 text-xs leading-relaxed">
            <p>
              你的选择：
              <span
                className={
                  answer.isCorrect
                    ? 'font-semibold text-wy-success'
                    : 'font-semibold text-wy-danger'
                }
              >
                {answer.selectedOption}
              </span>
              {' · '}
              {answer.isCorrect ? '回答正确' : '回答错误'}
            </p>
            <p>
              正确答案：
              <span className="font-semibold text-wy-success">{answer.correctAnswer}</span>
            </p>
            <p className="text-wy-muted">解析：{answer.explain}</p>
          </div>
        </Panel>
      ) : null}
    </div>
  );
};

export default PreviousQuestionPanel;
