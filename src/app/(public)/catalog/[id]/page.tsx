import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ItemDetail } from "@/components/catalog/item-detail";
import { Container } from "@/components/layout/container";
import { ItemStatusBadge } from "@/components/shared/item-status-badge";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/format";
import { categoryLabels } from "@/lib/labels";
import { isPublicItem } from "@/lib/items";
import { getPublicCatalogItem } from "@/services/supabase/public-catalog";

export const metadata: Metadata = {
  title: "Detail Barang Temuan",
  description:
    "Detail barang temuan Perpustakaan Pusat UGM, termasuk kategori, lokasi penemuan, status ketersediaan, dan informasi pengambilan.",
};

type DetailParams = Promise<{ id: string }>;

export default function ItemDetailPage({ params }: { params: DetailParams }) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <ItemDetailContent params={params} />
    </Suspense>
  );
}

async function ItemDetailContent({ params }: { params: DetailParams }) {
  const { id } = await params;
  const item = await getPublicCatalogItem(id);

  // Picked-up and archived items must not be reachable as public catalogue
  // entries, even when someone knows the direct URL.
  if (!item || !isPublicItem(item)) {
    notFound();
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Beranda", href: "/" },
          { label: "Katalog", href: "/catalog" },
          { label: item.code },
        ]}
        eyebrow={categoryLabels[item.category]}
        title={item.name}
        description={`Kode barang ${item.code} · Ditemukan ${formatDate(item.dateFound)} di ${item.locationFound}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="secondary"
              className="h-6 rounded-full bg-secondary px-2.5 text-[11px] font-semibold text-secondary-foreground"
            >
              {categoryLabels[item.category]}
            </Badge>
            <ItemStatusBadge status={item.status} />
          </div>
        }
      />

      <Container className="py-8 sm:py-10">
        <ItemDetail item={item} />
      </Container>
    </>
  );
}

function DetailSkeleton() {
  return (
    <>
      <div className="border-b border-border/80 bg-background/70">
        <Container className="py-8 sm:py-10">
          <Skeleton className="h-3 w-48" />
          <Skeleton className="mt-5 h-9 w-80 max-w-full" />
          <Skeleton className="mt-3 h-4 w-full max-w-xl" />
        </Container>
      </div>
      <Container className="py-8 sm:py-10" aria-busy="true">
        <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8">
          <div className="space-y-5">
            <Skeleton className="aspect-4/3 w-full rounded-xl sm:aspect-16/10" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
          <div className="space-y-5">
            <Skeleton className="h-64 w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
            <Skeleton className="h-56 w-full rounded-xl" />
          </div>
        </div>
      </Container>
    </>
  );
}
