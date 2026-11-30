import { Skeleton } from "@/components/ui/skeleton";

interface AdminPageSkeletonProps {
  stats?: number;
  bodyHeight?: string;
}

export function AdminPageSkeleton({
  stats = 4,
  bodyHeight = "h-64",
}: AdminPageSkeletonProps) {
  return (
    <div className="space-y-6" aria-busy="true">
      <div>
        <Skeleton className="h-3 w-24" />
        <Skeleton className="mt-2 h-8 w-64 max-w-full" />
        <Skeleton className="mt-2 h-4 w-full max-w-xl" />
      </div>
      {stats > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: stats }).map((_, index) => (
            <Skeleton key={index} className="h-28 rounded-xl" />
          ))}
        </div>
      )}
      <Skeleton className={`${bodyHeight} rounded-xl`} />
    </div>
  );
}
