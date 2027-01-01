import { AlertTriangle, RefreshCw } from 'lucide-react';
import Panel from './Panel';

interface ErrorStateProps {
  message?: string;
  onRetry?: () => void;
}

const ErrorState = ({ message = '加载失败，请重试', onRetry }: ErrorStateProps) => {
  return (
    <Panel className="flex flex-col items-center gap-3 py-8 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-wy-danger/15 text-wy-danger">
        <AlertTriangle className="size-6" />
      </span>
      <p className="text-sm leading-relaxed text-wy-muted">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-xl bg-wy-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-wy-primary-hover"
        >
          <RefreshCw className="size-4" />
          重试
        </button>
      ) : null}
    </Panel>
  );
};

export default ErrorState;
