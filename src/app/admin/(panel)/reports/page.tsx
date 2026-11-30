import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  CheckCircle2,
  ClipboardList,
  Clock3,
  History,
  SearchX,
  XCircle,
} from "lucide-react";

import { AdminDataError } from "@/components/admin/data-error";
import { DataTable, type DataTableColumn } from "@/components/admin/data-table";
import { FilterToolbar } from "@/components/admin/filter-toolbar";
import { AdminPageSkeleton } from "@/components/admin/page-skeleton";
import { ReportDetailDialog } from "@/components/admin/report-detail-dialog";
import { AdminStatCard } from "@/components/admin/stat-card";
import { AdminPageHeading } from "@/components/shared/admin-page-heading";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { requireAdminProfile } from "@/lib/auth/admin-session";
import { formatShortDate } from "@/lib/format";
import { categoryLabels, reportStatusLabels } from "@/lib/labels";
import { buildHref, firstValue, parsePage } from "@/lib/url";
import { isServiceError } from "@/services/errors";
import {
  getAdminReportStats,
  listAdminReports,
} from "@/services/supabase/admin-reports";
import {
  ITEM_CATEGORIES,
  REPORT_STATUSES,
  type ItemCategory,
  type ReportStatus,
} from "@/types";

/**
 * The page must validate the admin session before it can render anything, so
 * navigations into it are allowed to block instead of being instant.
 */
export const instant = false;

export const metadata: Metadata = {
  title: "Laporan Temuan",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PAGE_SIZE = 8;

function parseStatus(value: string | undefined): ReportStatus | undefined {
  return (REPORT_STATUSES as readonly string[]).includes(value ?? "")
    ? (value as ReportStatus)
    : undefined;
}

function parseCategory(value: string | undefined): ItemCategory | undefined {
  return (ITEM_CATEGORIES as readonly string[]).includes(value ?? "")
    ? (value as ItemCategory)
    : undefined;
}

export default async function AdminReportsPage({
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
      <AdminReportsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminReportsContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const q = firstValue(params.q)?.trim() || undefined;
  const status = parseStatus(firstValue(params.status));
  const category = parseCategory(firstValue(params.category));
  const page = parsePage(params.page);

  let result;
  let stats;

  try {
    [result, stats] = await Promise.all([
      listAdminReports({
        search: q,
        status,
        category,
        page,
        pageSize: PAGE_SIZE,
      }),
      getAdminReportStats(),
    ]);
  } catch (error) {
    return (
      <AdminDataError
        title="Daftar laporan belum dapat dimuat"
        description={
          isServiceError(error)
            ? error.message
            : "Laporan belum dapat dibaca dari database. Silakan coba lagi."
        }
        retryHref={buildHref("/admin/reports", {
          q,
          status,
          category,
          page: page === 1 ? undefined : page,
        })}
      />
    );
  }

  const { data, meta, itemByReportId } = result;
  const hasFilters = Boolean(q || status || category);
  const start = meta.total === 0 ? 0 : (meta.page - 1) * meta.pageSize + 1;
  const end = Math.min(meta.page * meta.pageSize, meta.total);

  const columns: DataTableColumn[] = [
    { key: "reference", header: "Referensi" },
    { key: "item", header: "Barang" },
    { key: "category", header: "Kategori", className: "hidden md:table-cell" },
    { key: "reporter", header: "Pelapor", className: "hidden lg:table-cell" },
    { key: "found", header: "Ditemukan", className: "hidden xl:table-cell" },
    { key: "submitted", header: "Masuk", className: "hidden xl:table-cell" },
    { key: "status", header: "Status" },
    {
      key: "action",
      header: "Aksi",
      className: "sticky right-0 border-l border-border bg-card text-right",
    },
  ];

  const rows = data.map((report) => ({
    key: report.id,
    cells: {
      reference: (
        <div>
          <span className="font-mono text-xs">{report.trackingCode}</span>
          <span className="block text-[11px] text-muted-foreground xl:hidden">
            {formatShortDate(report.createdAt)}
          </span>
        </div>
      ),
      item: (
        <div className="min-w-[170px]">
          <span className="block text-sm font-medium">{report.itemName}</span>
          <span className="mt-0.5 block text-[11px] text-muted-foreground md:hidden">
            {categoryLabels[report.category]}
          </span>
        </div>
      ),
      category: (
        <span className="text-xs text-muted-foreground">
          {categoryLabels[report.category]}
        </span>
      ),
      reporter: (
        <div>
          <span className="block text-xs">{report.finderName}</span>
          <span className="mt-0.5 block max-w-[180px] truncate text-[11px] text-muted-foreground">
            {report.finderContact}
          </span>
        </div>
      ),
      found: (
        <span className="text-xs text-muted-foreground">
          {formatShortDate(report.dateFound)}
        </span>
      ),
      submitted: (
        <span className="text-xs text-muted-foreground">
          {formatShortDate(report.createdAt)}
        </span>
      ),
      status: <StatusBadge kind="report" status={report.status} />,
      action: (
        <div className="flex justify-end">
          <ReportDetailDialog
            report={report}
            linkedItemCode={itemByReportId[report.id]?.code ?? null}
          />
        </div>
      ),
    },
  }));

  return (
    <div className="space-y-6">
      <AdminPageHeading
        title="Laporan barang temuan"
        description="Verifikasi laporan yang dikirim pengunjung. Laporan yang disetujui otomatis menjadi barang Tersedia di katalog publik; laporan yang ditolak tidak membuat barang. Keputusan dijalankan oleh fungsi database agar barang dan log aktivitas konsisten."
        actions={
          <Button asChild variant="outline" className="bg-card">
            <Link href="/admin/activity">
              Riwayat aktivitas
              <History className="size-3.5" aria-hidden />
            </Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard
          label="Total laporan"
          value={stats.total}
          icon={ClipboardList}
          tone="pink"
          hint="Seluruh laporan yang masuk"
        />
        <AdminStatCard
          label="Menunggu verifikasi"
          value={stats.pending}
          icon={Clock3}
          tone="amber"
          hint="Belum tampil di katalog"
        />
        <AdminStatCard
          label="Disetujui"
          value={stats.approved}
          icon={CheckCircle2}
          tone="green"
          hint="Sudah diterbitkan sebagai barang"
        />
        <AdminStatCard
          label="Ditolak"
          value={stats.rejected}
          icon={XCircle}
          tone="blue"
          hint="Tidak membuat barang katalog"
        />
      </div>

      <FilterToolbar
        key={`${q ?? ""}|${status ?? ""}|${category ?? ""}`}
        action="/admin/reports"
        searchLabel="Cari laporan"
        searchPlaceholder="Cari kode laporan, nama barang, pelapor, atau lokasi…"
        q={q}
        hasFilters={hasFilters}
        resetHref="/admin/reports"
        selects={[
          {
            name: "status",
            label: "Status",
            value: status,
            allLabel: "Semua status",
            options: REPORT_STATUSES.map((entry) => ({
              value: entry,
              label: reportStatusLabels[entry],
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
            "Tidak ada laporan yang cocok"
          ) : (
            <>
              Menampilkan{" "}
              <span className="font-medium text-foreground">
                {start}–{end}
              </span>{" "}
              dari{" "}
              <span className="font-medium text-foreground">{meta.total}</span>{" "}
              laporan
            </>
          )}
        </p>
      </div>

      <DataTable
        caption="Daftar laporan barang temuan beserta status verifikasinya."
        columns={columns}
        rows={rows}
        empty={
          <EmptyState
            icon={SearchX}
            title={
              hasFilters ? "Laporan tidak ditemukan" : "Belum ada laporan"
            }
            description={
              hasFilters
                ? "Tidak ada laporan yang cocok dengan filter aktif. Hapus filter atau ubah kata kunci pencarian."
                : "Laporan barang temuan dari pengunjung akan muncul di sini untuk diverifikasi."
            }
            action={
              hasFilters ? (
                <Button asChild variant="outline">
                  <Link href="/admin/reports">Hapus semua filter</Link>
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
          buildHref("/admin/reports", {
            q,
            status,
            category,
            page: nextPage === 1 ? undefined : nextPage,
          })
        }
      />
    </div>
  );
}
