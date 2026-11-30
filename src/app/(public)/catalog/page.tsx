import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SearchX, X } from "lucide-react";

import { CatalogFilters } from "@/components/catalog/catalog-filters";
import { Container } from "@/components/layout/container";
import { EmptyState } from "@/components/shared/empty-state";
import { ItemCard } from "@/components/shared/item-card";
import { ItemGridSkeleton } from "@/components/shared/loading-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatShortDate } from "@/lib/format";
import { categoryLabels, itemStatusLabels } from "@/lib/labels";
import { parseIsoDate, parsePublicItemStatus } from "@/lib/items";
import { buildHref } from "@/lib/url";
import { listPublicCatalogItems } from "@/services/supabase/public-catalog";
import { ITEM_CATEGORIES, type ItemCategory } from "@/types";

export const metadata: Metadata = {
  title: "Katalog Barang Temuan",
  description:
    "Telusuri barang temuan yang telah diverifikasi petugas Perpustakaan Pusat UGM. Filter berdasarkan kategori, tanggal ditemukan, dan status ketersediaan.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PAGE_SIZE = 9;

function firstValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

function parseCategory(value: string | undefined): ItemCategory | undefined {
  if (!value) return undefined;
  return ITEM_CATEGORIES.includes(value as ItemCategory)
    ? (value as ItemCategory)
    : undefined;
}

export default function CatalogPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Beranda", href: "/" },
          { label: "Katalog" },
        ]}
        eyebrow="Barang temuan"
        title="Katalog Barang Temuan"
        description="Semua barang pada katalog ini telah diverifikasi oleh petugas perpustakaan. Gunakan kata kunci dan filter untuk menemukan barang Anda."
        actions={
          <Button asChild className="h-10 rounded-xl px-4">
            <Link href="/report">Laporkan Barang Temuan</Link>
          </Button>
        }
      />

      <Container className="py-8 sm:py-10">
        <Suspense fallback={<CatalogFallback />}>
          <CatalogResults searchParams={searchParams} />
        </Suspense>
      </Container>
    </>
  );
}

async function CatalogResults({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;

  const search = firstValue(params.q)?.trim() || undefined;
  const category = parseCategory(firstValue(params.category));
  const status = parsePublicItemStatus(firstValue(params.status));

  let dateFrom = parseIsoDate(firstValue(params.from));
  let dateTo = parseIsoDate(firstValue(params.to));
  if (dateFrom && dateTo && dateFrom > dateTo) {
    [dateFrom, dateTo] = [dateTo, dateFrom];
  }

  const requestedPage = Number(firstValue(params.page));
  const page =
    Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const result = await listPublicCatalogItems({
    search,
    category,
    status,
    dateFrom,
    dateTo,
    page,
    pageSize: PAGE_SIZE,
    sort: "newest",
  });

  const { data, meta } = result;
  const hasFilters = Boolean(
    search || category || status || dateFrom || dateTo,
  );
  const start = meta.total === 0 ? 0 : (meta.page - 1) * meta.pageSize + 1;
  const end = Math.min(meta.page * meta.pageSize, meta.total);

  const activeFilters: Array<{ key: string; label: string }> = [];
  if (search) activeFilters.push({ key: "q", label: `“${search}”` });
  if (category) {
    activeFilters.push({ key: "category", label: categoryLabels[category] });
  }
  if (status) {
    activeFilters.push({ key: "status", label: itemStatusLabels[status] });
  }
  if (dateFrom) {
    activeFilters.push({
      key: "from",
      label: `Dari ${formatShortDate(dateFrom)}`,
    });
  }
  if (dateTo) {
    activeFilters.push({
      key: "to",
      label: `Sampai ${formatShortDate(dateTo)}`,
    });
  }

  const currentFilters: Record<string, string | undefined> = {
    q: search,
    category,
    status,
    from: dateFrom,
    to: dateTo,
  };

  function clearFilterHref(key: string): string {
    const next = { ...currentFilters };
    delete next[key];
    return buildHref("/catalog", next);
  }

  return (
    <div>
      <CatalogFilters
        key={`${search ?? ""}|${category ?? ""}|${status ?? ""}|${dateFrom ?? ""}|${dateTo ?? ""}`}
        q={search}
        category={category}
        status={status}
        from={dateFrom}
        to={dateTo}
      />

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {meta.total === 0 ? (
            "Tidak ada barang yang cocok"
          ) : (
            <>
              Menampilkan{" "}
              <span className="font-medium text-foreground">
                {start}–{end}
              </span>{" "}
              dari{" "}
              <span className="font-medium text-foreground">{meta.total}</span>{" "}
              barang
              {search && (
                <>
                  {" "}
                  untuk{" "}
                  <span className="font-medium text-foreground">
                    “{search}”
                  </span>
                </>
              )}
            </>
          )}
        </p>

        {hasFilters && (
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="gap-1 text-muted-foreground"
          >
            <Link href="/catalog">
              <X className="size-3.5" aria-hidden />
              Hapus semua filter
            </Link>
          </Button>
        )}
      </div>

      {activeFilters.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Filter aktif:
          </span>
          {activeFilters.map((filter) => (
            <Link
              key={filter.key}
              href={clearFilterHref(filter.key)}
              aria-label={`Hapus filter ${filter.label}`}
              className="inline-flex h-7 items-center gap-1 rounded-full border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:border-[#f8d3e7] hover:text-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {filter.label}
              <X className="size-3 text-muted-foreground" aria-hidden />
            </Link>
          ))}
        </div>
      )}

      <div className="mt-5">
        {data.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.map((item) => (
              <ItemCard key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={SearchX}
            title={
              hasFilters ? "Barang tidak ditemukan" : "Belum ada barang temuan"
            }
            description={
              hasFilters
                ? "Tidak ada barang yang cocok dengan kombinasi filter Anda. Coba longgarkan tanggal, pilih kategori lain, atau hapus filter untuk melihat seluruh katalog."
                : "Katalog masih kosong. Laporan barang temuan yang telah diverifikasi petugas akan muncul di sini."
            }
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {hasFilters && (
                  <Button asChild variant="outline">
                    <Link href="/catalog">Hapus semua filter</Link>
                  </Button>
                )}
                <Button asChild>
                  <Link href="/report">Laporkan barang temuan</Link>
                </Button>
              </div>
            }
          />
        )}
      </div>

      <Pagination
        page={meta.page}
        totalPages={meta.totalPages}
        buildHref={(nextPage) =>
          buildHref("/catalog", {
            q: search,
            category,
            status,
            from: dateFrom,
            to: dateTo,
            page: nextPage === 1 ? undefined : nextPage,
          })
        }
        className="mt-10"
      />
    </div>
  );
}

function CatalogFallback() {
  return (
    <div aria-busy="true">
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
    </div>
  );
}
