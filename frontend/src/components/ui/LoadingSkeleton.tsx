import { cn } from '@/lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-[#E2E8F0]/75', className)} />;
}

export function KpiRowSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-3">
          <div className="flex justify-between items-center">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-7 w-7 rounded-md" />
          </div>
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-3 w-32" />
        </div>
      ))}
    </div>
  );
}

export function ChartSkeleton({ height = 'h-64' }: { height?: string | number }) {
  const isNum = typeof height === 'number';
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
      <div className="space-y-1.5">
        <Skeleton className="h-4 w-44" />
        <Skeleton className="h-3 w-64" />
      </div>
      {isNum ? (
        <div
          className="animate-pulse rounded-md bg-[#E2E8F0]/75 w-full"
          style={{ height: `${height}px` }}
        />
      ) : (
        <Skeleton className={cn('w-full rounded-md', height)} />
      )}
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols: _cols }: { rows?: number; cols?: number }) {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-3">
      <Skeleton className="h-4 w-52" />
      <div className="space-y-2.5 pt-2">
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
      </div>
    </div>
  );
}
