import { Container } from "@/components/layout/container";
import { ItemGridSkeleton } from "@/components/shared/loading-state";
import { Skeleton } from "@/components/ui/skeleton";

export default function CatalogLoading() {
  return (
    <>
      <div className="border-b border-border/80 bg-background/70">
        <Container className="py-8 sm:py-10">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="mt-4 h-9 w-72" />
          <Skeleton className="mt-3 h-4 w-full max-w-xl" />
        </Container>
      </div>
      <Container className="py-8 sm:py-10" aria-busy="true">
        <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <Skeleton className="h-12 w-full rounded-xl" />
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="space-y-1.5">
                <Skeleton className="h-2.5 w-20" />
                <Skeleton className="h-10 w-full rounded-lg" />
              </div>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <Skeleton className="h-9 w-32 rounded-lg" />
            <Skeleton className="h-9 w-24 rounded-lg" />
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between">
          <Skeleton className="h-4 w-52" />
          <Skeleton className="h-7 w-24" />
        </div>

        <div className="mt-5">
          <ItemGridSkeleton count={6} />
        </div>
      </Container>
    </>
  );
}
