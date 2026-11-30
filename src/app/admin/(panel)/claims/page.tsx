import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  BadgeCheck,
  CheckCircle2,
  ClipboardList,
  Clock3,
  SearchX,
  XCircle,
} from "lucide-react";

import { ClaimDetailDialog } from "@/components/admin/claim-detail-dialog";
import { AdminDataError } from "@/components/admin/data-error";
import { DataTable, type DataTableColumn } from "@/components/admin/data-table";
import { FilterToolbar } from "@/components/admin/filter-toolbar";
import { AdminPageSkeleton } from "@/components/admin/page-skeleton";
import { AdminStatCard } from "@/components/admin/stat-card";
import { AdminPageHeading } from "@/components/shared/admin-page-heading";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { requireAdminProfile } from "@/lib/auth/admin-session";
import { formatShortDate } from "@/lib/format";
import { claimStatusLabels } from "@/lib/labels";
import { buildHref, firstValue, parsePage } from "@/lib/url";
import { isServiceError } from "@/services/errors";
import {
  getAdminClaimStats,
  listAdminClaims,
} from "@/services/supabase/admin-claims";
import { CLAIM_STATUSES, type ClaimStatus } from "@/types";

export const metadata: Metadata = {
  title: "Klaim Kepemilikan",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PAGE_SIZE = 8;

function parseStatus(value: string | undefined): ClaimStatus | undefined {
  return (CLAIM_STATUSES as readonly string[]).includes(value ?? "")
    ? (value as ClaimStatus)
    : undefined;
}

export default async function AdminClaimsPage({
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
      <AdminClaimsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminClaimsContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  // Reading search params and the admin session is request-time work; mark the
  // boundary so Cache Components never prerenders a stale claim queue.
  await connection();

  const params = await searchParams;
  const q = firstValue(params.q)?.trim() || undefined;
  const status = parseStatus(firstValue(params.status));
  const page = parsePage(params.page);

  let result;
  let stats;

  try {
    [result, stats] = await Promise.all([
      listAdminClaims({
        search: q,
        status,
        page,
        pageSize: PAGE_SIZE,
      }),
      getAdminClaimStats(),
    ]);
  } catch (error) {
    return (
      <AdminDataError
        title="Daftar klaim belum dapat dimuat"
        description={
          isServiceError(error)
            ? error.message
            : "Klaim belum dapat dibaca dari database. Silakan coba lagi."
        }
        retryHref={buildHref("/admin/claims", {
          q,
          status,
          page: page === 1 ? undefined : page,
        })}
      />
    );
  }

  const hasFilters = Boolean(q || status);
  const { data, meta, itemById, approvedItemIds, evidenceUrlByClaimId } = result;
  const start = meta.total === 0 ? 0 : (meta.page - 1) * meta.pageSize + 1;
  const end = Math.min(meta.page * meta.pageSize, meta.total);

  const columns: DataTableColumn[] = [
    { key: "reference", header: "Referensi" },
    { key: "item", header: "Barang" },
    { key: "claimant", header: "Pengklaim", className: "hidden lg:table-cell" },
    { key: "submitted", header: "Diajukan", className: "hidden md:table-cell" },
    { key: "status", header: "Status" },
    {
      key: "action",
      header: "Aksi",
      className:
        "sticky right-0 border-l border-border bg-card text-right",
    },
  ];

  const rows = data.map((claim) => {
    const item = itemById[claim.itemId];

    return {
      key: claim.id,
      cells: {
        reference: (
          <div>
            <span className="font-mono text-xs">{claim.trackingCode}</span>
            <span className="block text-[11px] text-muted-foreground md:hidden">
              {formatShortDate(claim.createdAt)}
            </span>
          </div>
        ),
        item: (
          <div className="min-w-[170px]">
            <span className="block text-sm font-medium">{claim.itemName}</span>
            <span className="mt-0.5 block font-mono text-[11px] text-muted-foreground">
              {claim.itemCode}
            </span>
          </div>
        ),
        claimant: (
          <div>
            <span className="block text-xs">{claim.claimantName}</span>
            <span className="mt-0.5 block max-w-[180px] truncate text-[11px] text-muted-foreground">
              {claim.faculty}
            </span>
          </div>
        ),
        submitted: (
          <span className="text-xs text-muted-foreground">
            {formatShortDate(claim.createdAt)}
          </span>
        ),
        status: <StatusBadge kind="claim" status={claim.status} />,
        action: (
          <div className="flex justify-end">
            <ClaimDetailDialog
              claim={claim}
              itemStatus={item?.status ?? null}
              hasOtherApprovedClaim={
                claim.status === "pending" && approvedItemIds.includes(claim.itemId)
              }
              evidenceUrl={evidenceUrlByClaimId[claim.id] ?? null}
            />
          </div>
        ),
      },
    };
  });

  return (
    <div className="space-y-6">
      <AdminPageHeading
        title="Klaim kepemilikan"
        description="Tinjau bukti kepemilikan sebelum menyerahkan barang. Klaim hanya dapat disetujui saat barang masih Tersedia dan belum ada klaim lain yang disetujui."
        actions={
          <Button asChild variant="outline" className="bg-card">
            <Link href="/admin/items">Data barang</Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard
          label="Total klaim"
          value={stats.total}
          icon={ClipboardList}
          tone="pink"
          hint="Seluruh klaim yang diajukan"
        />
        <AdminStatCard
          label="Menunggu peninjauan"
          value={stats.pending}
          icon={Clock3}
          tone="amber"
          hint="Perlu dicek bukti kepemilikannya"
        />
        <AdminStatCard
          label="Disetujui"
          value={stats.approved}
          icon={CheckCircle2}
          tone="green"
          hint="Barang disiapkan untuk diambil"
        />
        <AdminStatCard
          label="Ditolak"
          value={stats.rejected}
          icon={XCircle}
          tone="blue"
          hint="Bukti belum memadai"
        />
      </div>

      <FilterToolbar
        key={`${q ?? ""}|${status ?? ""}`}
        action="/admin/claims"
        searchLabel="Cari klaim"
        searchPlaceholder="Cari kode klaim, nama barang, atau nama pengklaim…"
        q={q}
        hasFilters={hasFilters}
        resetHref="/admin/claims"
        selects={[
          {
            name: "status",
            label: "Status",
            value: status,
            allLabel: "Semua status",
            options: CLAIM_STATUSES.map((entry) => ({
              value: entry,
              label: claimStatusLabels[entry],
            })),
          },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {meta.total === 0 ? (
            "Tidak ada klaim yang cocok"
          ) : (
            <>
              Menampilkan{" "}
              <span className="font-medium text-foreground">
                {start}–{end}
              </span>{" "}
              dari{" "}
              <span className="font-medium text-foreground">{meta.total}</span>{" "}
              klaim
            </>
          )}
        </p>
      </div>

      <DataTable
        caption="Daftar klaim kepemilikan barang temuan beserta status peninjauannya."
        columns={columns}
        rows={rows}
        empty={
          <EmptyState
            icon={SearchX}
            title={hasFilters ? "Klaim tidak ditemukan" : "Belum ada klaim"}
            description={
              hasFilters
                ? "Tidak ada klaim yang cocok dengan filter aktif. Hapus filter atau ubah kata kunci pencarian."
                : "Klaim kepemilikan yang diajukan pengunjung akan muncul di sini untuk ditinjau."
            }
            action={
              hasFilters ? (
                <Button asChild variant="outline">
                  <Link href="/admin/claims">Hapus semua filter</Link>
                </Button>
              ) : (
                <Button asChild variant="outline">
                  <Link href="/catalog">Buka katalog publik</Link>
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
          buildHref("/admin/claims", {
            q,
            status,
            page: nextPage === 1 ? undefined : nextPage,
          })
        }
      />

      <section className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 p-4 text-[11px] leading-relaxed text-muted-foreground">
        <BadgeCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <p>
          Aturan satu klaim per barang ditegakkan di database, bukan hanya
          dengan menonaktifkan tombol. Jika barang sudah Siap Diambil atau sudah
          ada klaim yang disetujui, persetujuan klaim lain akan ditolak.
        </p>
      </section>
    </div>
  );
}
