import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';
import Panel from './Panel';

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

const EmptyState = ({ title, description, action }: EmptyStateProps) => {
  return (
    <Panel className="flex flex-col items-center gap-3 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-white/8 text-wy-muted">
        <Inbox className="size-6" />
      </span>
      <p className="text-base font-semibold text-white">{title}</p>
      {description ? (
        <p className="max-w-[280px] text-sm leading-relaxed text-wy-muted">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-1 w-full max-w-[240px]">{action}</div> : null}
    </Panel>
  );
};

export default EmptyState;
