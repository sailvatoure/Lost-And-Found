import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  BadgeCheck,
  ClipboardList,
  History,
  RefreshCw,
} from "lucide-react";

import { ActivityRow } from "@/components/admin/activity-row";
import { AdminDataError } from "@/components/admin/data-error";
import { AdminPageSkeleton } from "@/components/admin/page-skeleton";
import { AdminStatCard } from "@/components/admin/stat-card";
import { AdminPageHeading } from "@/components/shared/admin-page-heading";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { Button } from "@/components/ui/button";
import { requireAdminProfile } from "@/lib/auth/admin-session";
import { formatDate } from "@/lib/format";
import { buildHref, firstValue, parsePage } from "@/lib/url";
import { cn } from "@/lib/utils";
import { isServiceError } from "@/services/errors";
import { listAdminActivity } from "@/services/supabase/admin-activity";
import {
  ACTIVITY_KINDS,
  type ActivityKind,
  type AdminActivity,
} from "@/types";

export const metadata: Metadata = {
  title: "Riwayat Aktivitas",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PAGE_SIZE = 20;

const KIND_FILTERS: Array<{ value: ActivityKind | undefined; label: string }> = [
  { value: undefined, label: "Semua" },
  { value: "report", label: "Laporan" },
  { value: "claim", label: "Klaim" },
  { value: "item", label: "Barang" },
];

function parseKind(value: string | undefined): ActivityKind | undefined {
  return (ACTIVITY_KINDS as readonly string[]).includes(value ?? "")
    ? (value as ActivityKind)
    : undefined;
}

export default async function AdminActivityPage({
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
      <AdminActivityContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminActivityContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  // The audit feed is always read at request time from Supabase.
  await connection();

  const params = await searchParams;
  const kind = parseKind(firstValue(params.jenis));
  const page = parsePage(params.page);

  let result;

  try {
    result = await listAdminActivity({ kind, page, pageSize: PAGE_SIZE });
  } catch (error) {
    return (
      <AdminDataError
        title="Riwayat aktivitas belum dapat dimuat"
        description={
          isServiceError(error)
            ? error.message
            : "Riwayat aktivitas belum dapat dibaca dari database. Silakan coba lagi."
        }
        retryHref={buildHref("/admin/activity", {
          jenis: kind,
          page: page === 1 ? undefined : page,
        })}
      />
    );
  }

  const { data, meta, counts } = result;

  const groups = data.reduce<Array<{ date: string; items: AdminActivity[] }>>(
    (accumulator, entry) => {
      const date = formatDate(entry.createdAt);

      if (accumulator[accumulator.length - 1]?.date === date) {
        accumulator[accumulator.length - 1].items.push(entry);
      } else {
        accumulator.push({ date, items: [entry] });
      }

      return accumulator;
    },
    [],
  );

  return (
    <div className="space-y-6">
      <AdminPageHeading
        title="Riwayat aktivitas"
        description="Jejak keputusan peninjauan laporan dan klaim serta perubahan status barang. Setiap entri ditulis oleh fungsi database saat aksi admin berhasil, sehingga riwayat ini tidak dapat dipalsukan dari antarmuka."
        actions={
          <>
            <Button asChild variant="outline" className="bg-card">
              <Link href="/admin/reports">Laporan</Link>
            </Button>
            <Button asChild variant="outline" className="bg-card">
              <Link href="/admin/claims">Klaim</Link>
            </Button>
            <Button asChild variant="outline" className="bg-card">
              <Link href="/admin/items">Barang</Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AdminStatCard
          label="Total aktivitas"
          value={counts.total}
          hint="Seluruh keputusan dan perubahan tercatat"
          icon={History}
          tone="pink"
        />
        <AdminStatCard
          label="Aktivitas laporan"
          value={counts.report}
          hint="Persetujuan dan penolakan laporan"
          icon={ClipboardList}
          tone="blue"
        />
        <AdminStatCard
          label="Aktivitas klaim"
          value={counts.claim}
          hint="Persetujuan dan penolakan klaim"
          icon={BadgeCheck}
          tone="green"
        />
        <AdminStatCard
          label="Perubahan barang"
          value={counts.item}
          hint="Perubahan status siklus hidup barang"
          icon={RefreshCw}
          tone="amber"
        />
      </div>

      <nav aria-label="Filter jenis aktivitas" className="flex flex-wrap gap-2">
        {KIND_FILTERS.map((filter) => {
          const active = filter.value === kind;
          return (
            <Link
              key={filter.label}
              href={buildHref("/admin/activity", {
                jenis: filter.value,
              })}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:bg-muted",
              )}
            >
              {filter.label}
            </Link>
          );
        })}
      </nav>

      {data.length === 0 ? (
        <EmptyState
          icon={History}
          title={kind ? "Belum ada aktivitas jenis ini" : "Belum ada aktivitas"}
          description={
            kind
              ? "Tidak ada aktivitas untuk filter yang dipilih. Pilih jenis lain atau lihat semua aktivitas."
              : "Aktivitas akan muncul setelah laporan, klaim, atau status barang diproses."
          }
          action={
            kind ? (
              <Button asChild variant="outline">
                <Link href="/admin/activity">Lihat semua aktivitas</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <section key={group.date}>
              <h2 className="mb-2 text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                {group.date}
              </h2>
              <ol className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                {group.items.map((entry) => (
                  <ActivityRow key={entry.id} entry={entry} />
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}

      <Pagination
        page={meta.page}
        totalPages={meta.totalPages}
        buildHref={(nextPage) =>
          buildHref("/admin/activity", {
            jenis: kind,
            page: nextPage === 1 ? undefined : nextPage,
          })
        }
      />

      <section className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 p-4 text-[11px] leading-relaxed text-muted-foreground">
        <History className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <p>
          Riwayat ini dibaca langsung dari tabel <code>activity_logs</code> di
          Supabase. Login dan logout belum termasuk karena belum melewati
          workflow peninjauan admin.
        </p>
      </section>
    </div>
  );
}
