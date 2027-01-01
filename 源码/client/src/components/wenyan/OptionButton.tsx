import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { hapticTap } from '@/lib/haptics';

interface OptionButtonProps {
  index: number;
  text: string;
  state: 'idle' | 'correct' | 'wrong' | 'muted';
  disabled?: boolean;
  onClick: () => void;
}

const stateClass: Record<OptionButtonProps['state'], string> = {
  idle:
    'border-white/15 bg-white/5 hover:bg-white/10 hover:border-wy-primary-hover active:border-wy-primary-hover active:bg-white/10',
  correct: 'border-wy-success bg-wy-success/20 text-white',
  wrong: 'border-wy-danger bg-wy-danger/20 text-white',
  muted: 'border-white/10 bg-white/5 text-white/60',
};

/**
 * 选项按钮。按压反馈两路同时给（决策 112）：
 * - 触感：`hapticTap()`，安卓有效；iOS / 微信内无振动属正常；
 * - 视觉：`active:scale-[0.985]` + 边框提亮——不支持振动的环境靠这一路。
 */
const OptionButton = ({
  index,
  text,
  state,
  disabled = false,
  onClick,
}: OptionButtonProps) => {
  const letter = String.fromCharCode(65 + index);
  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={() => {
        if (!disabled) hapticTap();
      }}
      onClick={onClick}
      aria-label={`选项 ${letter}：${text}`}
      className={cn(
        'flex min-h-[52px] w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-[15px] leading-relaxed transition-[background-color,border-color,transform] duration-100 active:scale-[0.985]',
        stateClass[state],
        disabled && state === 'idle' && 'cursor-not-allowed opacity-60',
      )}
    >
      <span
        className={cn(
          'flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold',
          state === 'correct' && 'bg-wy-success text-white',
          state === 'wrong' && 'bg-wy-danger text-white',
          state !== 'correct' && state !== 'wrong' && 'bg-white/10 text-wy-muted',
        )}
      >
        {state === 'correct' ? (
          <Check className="size-4" />
        ) : state === 'wrong' ? (
          <X className="size-4" />
        ) : (
          letter
        )}
      </span>
      <span className="min-w-0 flex-1 break-words">{text}</span>
    </button>
  );
};

export default OptionButton;
