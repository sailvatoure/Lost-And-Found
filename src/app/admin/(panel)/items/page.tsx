import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  Archive,
  ArrowUpRight,
  Clock3,
  PackageOpen,
  RotateCcw,
  SearchX,
} from "lucide-react";

import { AdminDataError } from "@/components/admin/data-error";
import { DataTable, type DataTableColumn } from "@/components/admin/data-table";
import { FilterToolbar } from "@/components/admin/filter-toolbar";
import { ItemStatusActions } from "@/components/admin/item-status-actions";
import { AdminPageSkeleton } from "@/components/admin/page-skeleton";
import { AdminStatCard } from "@/components/admin/stat-card";
import { AdminPageHeading } from "@/components/shared/admin-page-heading";
import {
  CategoryIcon,
  categoryVisuals,
} from "@/components/shared/category-icon";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { requireAdminProfile } from "@/lib/auth/admin-session";
import { formatShortDate } from "@/lib/format";
import { categoryLabels, itemStatusLabels } from "@/lib/labels";
import { buildHref, firstValue, parsePage } from "@/lib/url";
import { cn } from "@/lib/utils";
import { isServiceError } from "@/services/errors";
import {
  getAdminItemStats,
  listAdminItems,
} from "@/services/supabase/admin-items";
import {
  ITEM_CATEGORIES,
  ITEM_STATUSES,
  type FoundItem,
  type ItemCategory,
  type ItemStatus,
} from "@/types";

export const metadata: Metadata = {
  title: "Data Barang",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PAGE_SIZE = 8;

function parseStatus(value: string | undefined): ItemStatus | undefined {
  return (ITEM_STATUSES as readonly string[]).includes(value ?? "")
    ? (value as ItemStatus)
    : undefined;
}

function parseCategory(value: string | undefined): ItemCategory | undefined {
  return (ITEM_CATEGORIES as readonly string[]).includes(value ?? "")
    ? (value as ItemCategory)
    : undefined;
}

export default async function AdminItemsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  // Supabase Auth reads the clock while validating the session, so mark the
  // page request-time before the admin guard runs.
  await connection();
  await requireAdminProfile();

  return (
    <Suspense fallback={<AdminPageSkeleton stats={4} bodyHeight="h-96" />}>
      <AdminItemsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminItemsContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  // Item status changes and search filters are request-time reads.
  await connection();

  const params = await searchParams;
  const q = firstValue(params.q)?.trim() || undefined;
  const status = parseStatus(firstValue(params.status));
  const category = parseCategory(firstValue(params.category));
  const page = parsePage(params.page);

  let stats;
  let result;

  try {
    [stats, result] = await Promise.all([
      getAdminItemStats(),
      listAdminItems({
        search: q,
        status,
        category,
        page,
        pageSize: PAGE_SIZE,
      }),
    ]);
  } catch (error) {
    return (
      <AdminDataError
        title="Daftar barang belum dapat dimuat"
        description={
          isServiceError(error)
            ? error.message
            : "Barang belum dapat dibaca dari database. Silakan coba lagi."
        }
        retryHref={buildHref("/admin/items", {
          q,
          status,
          category,
          page: page === 1 ? undefined : page,
        })}
      />
    );
  }

  const hasFilters = Boolean(q || status || category);
  const { data, meta, approvedItemIds } = result;
  const start = meta.total === 0 ? 0 : (meta.page - 1) * meta.pageSize + 1;
  const end = Math.min(meta.page * meta.pageSize, meta.total);

  const columns: DataTableColumn[] = [
    { key: "item", header: "Barang" },
    { key: "category", header: "Kategori", className: "hidden md:table-cell" },
    { key: "found", header: "Ditemukan", className: "hidden lg:table-cell" },
    { key: "location", header: "Lokasi", className: "hidden xl:table-cell" },
    { key: "status", header: "Status" },
    {
      key: "action",
      header: "Aksi",
      className:
        "sticky right-0 w-[190px] whitespace-normal border-l border-border bg-card text-right",
    },
  ];

  const rows = data.map((item) => ({
    key: item.id,
    cells: {
      item: (
        <div className="flex items-center gap-2.5">
          <ItemThumbnail item={item} />
          <div className="min-w-0">
            <span className="block max-w-[190px] truncate text-sm font-medium">
              {item.name}
            </span>
            <span className="mt-0.5 block font-mono text-[11px] text-muted-foreground">
              {item.code}
            </span>
          </div>
        </div>
      ),
      category: (
        <span className="text-xs text-muted-foreground">
          {categoryLabels[item.category]}
        </span>
      ),
      found: (
        <span className="text-xs text-muted-foreground">
          {formatShortDate(item.dateFound)}
        </span>
      ),
      location: (
        <span className="block max-w-[200px] truncate text-xs text-muted-foreground">
          {item.locationFound}
        </span>
      ),
      status: <StatusBadge kind="item" status={item.status} />,
      action: (
        <ItemStatusActions
          item={item}
          hasApprovedClaim={approvedItemIds.includes(item.id)}
        />
      ),
    },
  }));

  return (
    <div className="space-y-6">
      <AdminPageHeading
        title="Data barang temuan"
        description="Kelola status barang yang menjadi sumber katalog publik. Status Tersedia dan Siap Diambil tampil di katalog; Telah Diambil dan Diarsipkan disembunyikan."
        actions={
          <Button asChild variant="outline" className="bg-card">
            <Link href="/catalog">
              Buka katalog publik
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard
          label="Tersedia"
          value={stats.available}
          icon={PackageOpen}
          tone="blue"
          hint="Dapat diklaim pengunjung"
        />
        <AdminStatCard
          label="Siap diambil"
          value={stats.readyForPickup}
          icon={Clock3}
          tone="amber"
          hint="Klaim disetujui, menunggu pengambilan"
        />
        <AdminStatCard
          label="Telah diambil"
          value={stats.pickedUp}
          icon={RotateCcw}
          tone="green"
          hint="Sudah diserahkan kepada pemilik"
        />
        <AdminStatCard
          label="Diarsipkan"
          value={stats.archived}
          icon={Archive}
          tone="pink"
          hint="Tidak lagi ditampilkan"
        />
      </div>

      <FilterToolbar
        key={`${q ?? ""}|${status ?? ""}|${category ?? ""}`}
        action="/admin/items"
        searchLabel="Cari barang"
        searchPlaceholder="Cari nama barang, kode, kategori, atau lokasi…"
        q={q}
        hasFilters={hasFilters}
        resetHref="/admin/items"
        selects={[
          {
            name: "status",
            label: "Status",
            value: status,
            allLabel: "Semua status",
            options: ITEM_STATUSES.map((entry) => ({
              value: entry,
              label: itemStatusLabels[entry],
            })),
          },
          {
            name: "category",
            label: "Kategori",
            value: category,
            allLabel: "Semua kategori",
            options: ITEM_CATEGORIES.map((entry) => ({
              value: entry,
              label: categoryLabels[entry],
            })),
          },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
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
            </>
          )}
        </p>
      </div>

      <DataTable
        caption="Daftar barang temuan beserta status dan aksi pengelolaannya."
        columns={columns}
        rows={rows}
        empty={
          <EmptyState
            icon={SearchX}
            title={hasFilters ? "Barang tidak ditemukan" : "Belum ada barang"}
            description={
              hasFilters
                ? "Tidak ada barang yang cocok dengan filter aktif. Hapus filter atau ubah kata kunci pencarian."
                : "Barang hasil verifikasi laporan akan muncul di sini."
            }
            action={
              hasFilters ? (
                <Button asChild variant="outline">
                  <Link href="/admin/items">Hapus semua filter</Link>
                </Button>
              ) : (
                <Button asChild variant="outline">
                  <Link href="/admin/reports">Tinjau laporan</Link>
                </Button>
              )
            }
          />
        }
      />

      <Pagination
        page={meta.page}
        totalPages={meta.totalPages}
        buildHref={(nextPage) =>
          buildHref("/admin/items", {
            q,
            status,
            category,
            page: nextPage === 1 ? undefined : nextPage,
          })
        }
      />

      <section className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 p-4 text-[11px] leading-relaxed text-muted-foreground">
        <Archive className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <p>
          Perubahan ke Telah Diambil atau Diarsipkan menghapus barang dari
          katalog publik. Barang dengan klaim yang sudah disetujui tidak dapat
          dikembalikan ke status Tersedia sampai klaim tersebut ditangani.
        </p>
      </section>
    </div>
  );
}

function ItemThumbnail({ item }: { item: FoundItem }) {
  const visual = categoryVisuals[item.category];

  return (
    <div className="relative size-10 shrink-0 overflow-hidden rounded-lg border border-border">
      {item.imageUrl ? (
        <Image
          src={item.imageUrl}
          alt={`Foto ${item.name}`}
          fill
          unoptimized
          sizes="40px"
          className="object-cover"
        />
      ) : (
        <div
          className={cn(
            "grid h-full w-full place-items-center",
            visual.surface,
          )}
        >
          <CategoryIcon
            category={item.category}
            className={cn("size-4", visual.ink)}
          />
        </div>
      )}
    </div>
  );
}
