import Link from "next/link";
import { ArrowRight, PackageSearch } from "lucide-react";

import { Container } from "@/components/layout/container";
import { ItemCard } from "@/components/shared/item-card";
import { ItemCardSkeleton } from "@/components/shared/loading-state";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { FoundItem } from "@/types";

export function RecentItems({ items }: { items: FoundItem[] }) {
  return (
    <section className="border-b border-border/70 py-14 sm:py-18">
      <Container>
        <SectionHeading
          eyebrow="Baru ditemukan"
          title="Barang terbaru yang ditemukan"
          description="Barang-barang ini telah diverifikasi petugas dan masih tersedia untuk diklaim pemiliknya."
          action={
            <Button asChild variant="outline" className="bg-card">
              <Link href="/catalog">
                Lihat semua
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </Button>
          }
        />

        {items.length > 0 ? (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <ItemCard key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <div className="mt-8 flex flex-col items-center rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center">
            <span className="grid size-12 place-items-center rounded-xl bg-muted text-muted-foreground">
              <PackageSearch className="size-6" aria-hidden />
            </span>
            <p className="mt-4 font-heading text-base font-semibold">
              Belum ada barang terbaru
            </p>
            <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
              Katalog akan diperbarui setelah laporan barang temuan diverifikasi
              oleh petugas.
            </p>
          </div>
        )}
      </Container>
    </section>
  );
}

export function RecentItemsSkeleton() {
  return (
    <section className="border-b border-border/70 py-14 sm:py-18" aria-busy="true">
      <Container>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl space-y-3">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-8 w-64 max-w-full" />
            <Skeleton className="h-4 w-full max-w-lg" />
          </div>
          <Skeleton className="h-9 w-32" />
        </div>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <ItemCardSkeleton key={index} />
          ))}
        </div>
      </Container>
    </section>
  );
}
