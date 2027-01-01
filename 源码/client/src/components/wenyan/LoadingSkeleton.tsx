import { Skeleton } from '@/components/ui/skeleton';

const LoadingSkeleton = () => {
  return (
    <div className="space-y-3">
      <Skeleton className="h-11 w-2/5 rounded-xl bg-white/10" />
      {Array.from({ length: 5 }).map((_, index) => (
        <div
          key={index}
          className="rounded-2xl border border-white/10 bg-wy-card p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-5 w-1/2 bg-white/10" />
            <Skeleton className="h-5 w-12 bg-white/10" />
          </div>
          <Skeleton className="mt-3 h-4 w-4/5 bg-white/10" />
          <Skeleton className="mt-2 h-4 w-3/5 bg-white/10" />
        </div>
      ))}
    </div>
  );
};

export default LoadingSkeleton;
