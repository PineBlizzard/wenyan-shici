import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface PanelProps extends HTMLAttributes<HTMLDivElement> {}

const Panel = ({ className, ...props }: PanelProps) => {
  return (
    <div
      className={cn(
        'rounded-2xl border border-white/10 bg-wy-card p-4 shadow-[0_8px_24px_rgba(0_0_0_0.18)]',
        className,
      )}
      {...props}
    />
  );
};

export default Panel;
