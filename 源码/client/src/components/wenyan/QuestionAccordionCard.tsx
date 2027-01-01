import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import Panel from './Panel';

interface QuestionAccordionCardProps {
  header: ReactNode;
  stem: string;
  options: string[];
  answer: string;
  explain: string;
  defaultExpanded?: boolean;
  children?: ReactNode;
}

const QuestionAccordionCard = ({
  header,
  stem,
  options,
  answer,
  explain,
  defaultExpanded = false,
  children,
}: QuestionAccordionCardProps) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setExpanded((prev) => !prev);
    }
  };

  return (
    <Panel className="p-0">
      <div
        role="button"
        tabIndex={0}
        onClick={() => setExpanded((prev) => !prev)}
        onKeyDown={handleKeyDown}
        aria-expanded={expanded}
        className="flex min-h-[72px] w-full cursor-pointer items-start gap-3 p-4 text-left"
      >
        <div className="min-w-0 flex-1">
          {header}
          <span
            className={`mt-2 block break-words text-sm leading-relaxed ${
              expanded ? '' : 'line-clamp-2 text-wy-muted'
            }`}
          >
            {stem}
          </span>
        </div>
        {expanded ? (
          <ChevronUp className="mt-1 size-5 shrink-0 text-wy-muted" />
        ) : (
          <ChevronDown className="mt-1 size-5 shrink-0 text-wy-muted" />
        )}
      </div>

      {expanded ? (
        <div className="border-t border-white/10 p-4 pt-3">
          <p className="text-xs text-wy-muted">选项</p>
          <div className="mt-2 space-y-2">
            {options.map((option, optionIndex) => {
              const isCorrect = option === answer;
              return (
                <div
                  key={`${optionIndex}-${option}`}
                  className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-sm leading-relaxed ${
                    isCorrect
                      ? 'border-wy-success/50 bg-wy-success/10 text-white'
                      : 'border-white/10 bg-white/5 text-wy-muted'
                  }`}
                >
                  <span className="tnum shrink-0 font-semibold">
                    {String.fromCharCode(65 + optionIndex)}.
                  </span>
                  <span className="min-w-0 flex-1 break-words">{option}</span>
                  {isCorrect ? (
                    <Check className="mt-0.5 size-4 shrink-0 text-wy-success" />
                  ) : null}
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-sm">
            正确答案：
            <span className="font-semibold text-wy-success">{answer}</span>
          </p>
          <p className="mt-2 break-words text-sm leading-relaxed text-wy-muted">
            解析：{explain}
          </p>
          {children ? (
            <div className="mt-3 border-t border-white/10 pt-3">{children}</div>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
};

export default QuestionAccordionCard;
