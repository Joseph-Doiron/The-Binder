import { Skeleton } from '@/components/Skeleton';

interface CardSearchResultsSkeletonProps {
  count?: number;
}

export function CardAddControlsSkeleton() {
  return (
    <div className="space-y-2" aria-hidden="true">
      <div className="flex items-center gap-2">
        <Skeleton className="h-10 w-16 shrink-0 rounded-lg" />
        <Skeleton className="h-10 flex-1 rounded-lg" />
      </div>
      <Skeleton className="h-3 w-28" />
    </div>
  );
}

export function CardSearchResultsSkeleton({ count = 8 }: CardSearchResultsSkeletonProps) {
  return (
    <div
      className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
      aria-hidden="true"
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          key={`card-search-skeleton-${index}`}
          className="overflow-hidden rounded-xl border border-border bg-background shadow-sm"
        >
          <div className="aspect-5/7 w-full overflow-hidden bg-muted">
            <Skeleton className="h-full w-full rounded-none" />
          </div>
          <div className="space-y-4 p-4">
            <div className="space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <CardAddControlsSkeleton />
          </div>
        </div>
      ))}
    </div>
  );
}
