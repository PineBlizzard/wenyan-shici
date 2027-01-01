import type { ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

interface PrimaryButtonProps extends ComponentProps<typeof Button> {
  tone?: ButtonVariant;
}

const toneClass: Record<ButtonVariant, string> = {
  primary:
    'border-transparent bg-wy-primary text-white hover:bg-wy-primary-hover active:bg-wy-primary-hover',
  secondary:
    'border border-white/15 bg-white/8 text-white hover:bg-white/15',
  danger:
    'border-transparent bg-wy-danger text-white hover:bg-wy-danger/90',
  ghost:
    'border border-transparent bg-transparent text-wy-muted hover:bg-white/10 hover:text-white',
};

const PrimaryButton = ({
  tone = 'primary',
  className,
  ...props
}: PrimaryButtonProps) => {
  return (
    <Button
      variant="ghost"
      className={cn(
        'min-h-11 w-full rounded-xl px-4 text-[15px] font-semibold transition-colors',
        toneClass[tone],
        className,
      )}
      {...props}
    />
  );
};

export default PrimaryButton;
