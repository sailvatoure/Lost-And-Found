import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  History,
  PackageCheck,
  PackageOpen,
  PackageSearch,
  Undo2,
} from "lucide-react";

import { ActivityRow } from "@/components/admin/activity-row";
import { AdminDataError } from "@/components/admin/data-error";
import { AdminPageSkeleton } from "@/components/admin/page-skeleton";
import { AdminReportTrendChart } from "@/components/admin/report-trend-chart";
import { AdminStatCard } from "@/components/admin/stat-card";
import { AdminPageHeading } from "@/components/shared/admin-page-heading";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { requireAdminProfile } from "@/lib/auth/admin-session";
import { formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isServiceError } from "@/services/errors";
import { getAdminDashboardData } from "@/services/supabase/admin-dashboard";
import type {
  AdminActivity,
  DashboardClaim,
  FoundItemReport,
} from "@/types";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function AdminDashboardPage() {
  // Supabase Auth reads the clock while validating the session, so mark the
  // page request-time before the admin guard runs.
  await connection();
  await requireAdminProfile();

  return (
    <Suspense fallback={<AdminPageSkeleton stats={6} bodyHeight="h-72" />}>
      <AdminDashboardContent />
    </Suspense>
  );
}

async function AdminDashboardContent() {
  // The dashboard reads the current Jakarta date for the 14-day chart. Mark the
  // Suspense boundary as request-time so Cache Components never prerenders a
  // stale "today" into the admin shell.
  await connection();

  let data;

  try {
    data = await getAdminDashboardData();
  } catch (error) {
    return (
      <AdminDataError
        title="Dashboard belum dapat dimuat"
        description={
          isServiceError(error)
            ? error.message
            : "Ringkasan dashboard belum dapat dimuat karena kendala database. Silakan coba lagi."
        }
        retryHref="/admin/dashboard"
      />
    );
  }

  const { stats, trend, recentReports, recentClaims, activities } = data;

  return (
    <div className="space-y-6">
      <AdminPageHeading
        title="Dashboard layanan"
        description="Pantau laporan, klaim, dan kondisi barang dari satu tempat. Semua angka dan grafik dihitung langsung dari database Supabase melalui sesi admin."
        actions={
          <Button asChild variant="outline" className="bg-card">
            <Link href="/admin/activity">
              Riwayat aktivitas
              <History className="size-3.5" aria-hidden />
            </Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <AdminStatCard
          label="Total laporan"
          value={stats.totalReports}
          hint="Seluruh laporan barang yang masuk"
          icon={ClipboardList}
          tone="pink"
          href="/admin/reports"
        />
        <AdminStatCard
          label="Menunggu verifikasi"
          value={stats.pendingReports}
          hint="Laporan yang perlu dicek petugas"
          icon={Clock3}
          tone="amber"
          href="/admin/reports"
        />
        <AdminStatCard
          label="Barang tersedia"
          value={stats.availableItems}
          hint="Tayang dan dapat diklaim di katalog"
          icon={PackageOpen}
          tone="blue"
          href="/admin/items"
        />
        <AdminStatCard
          label="Klaim menunggu"
          value={stats.pendingClaims}
          hint="Bukti kepemilikan perlu ditinjau"
          icon={BadgeCheck}
          tone="pink"
          href="/admin/claims"
        />
        <AdminStatCard
          label="Siap diambil"
          value={stats.readyForPickupItems}
          hint="Klaim disetujui, menunggu pengambilan"
          icon={PackageCheck}
          tone="green"
          href="/admin/items"
        />
        <AdminStatCard
          label="Sudah diambil"
          value={stats.pickedUpItems}
          hint="Barang telah diserahkan kepada pemilik"
          icon={Undo2}
          tone="green"
          href="/admin/items"
        />
      </div>

      <AdminReportTrendChart points={trend} />

      <div className="grid gap-4 xl:grid-cols-2">
        <RecentReportsPanel
          reports={recentReports}
          total={stats.totalReports}
          pending={stats.pendingReports}
        />
        <RecentClaimsPanel
          claims={recentClaims}
          total={stats.totalClaims}
          pending={stats.pendingClaims}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <ActivityPanel entries={activities} />
        <QuickActionsPanel
          pendingReports={stats.pendingReports}
          pendingClaims={stats.pendingClaims}
          available={stats.availableItems}
          readyForPickup={stats.readyForPickupItems}
        />
      </div>
    </div>
  );
}

interface PanelHeaderProps {
  title: string;
  description: string;
  href?: string;
  actionLabel?: string;
}

function PanelHeader({
  title,
  description,
  href,
  actionLabel = "Lihat semua",
}: PanelHeaderProps) {
  return (
    <div className="flex flex-col gap-1 border-b border-border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h2 className="font-heading text-sm font-semibold">{title}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
      </div>
      {href && (
        <Link
          href={href}
          className="inline-flex shrink-0 items-center gap-1 rounded-sm text-xs font-semibold text-primary-strong transition-colors hover:text-[#8a1c52] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {actionLabel}
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      )}
    </div>
  );
}

function EmptyRow({ text }: { text: string }) {
  return (
    <p className="px-4 py-8 text-center text-xs text-muted-foreground">{text}</p>
  );
}

function RecentReportsPanel({
  reports,
  total,
  pending,
}: {
  reports: FoundItemReport[];
  total: number;
  pending: number;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <PanelHeader
        title="Laporan terbaru"
        description={`${total} laporan · ${pending} menunggu verifikasi`}
        href="/admin/reports"
      />

      {reports.length === 0 ? (
        <EmptyRow text="Belum ada laporan barang yang masuk." />
      ) : (
        <ul className="divide-y divide-border">
          {reports.map((report) => (
            <li key={report.id} className="px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 flex-1 truncate text-sm font-medium">
                  {report.itemName}
                </p>
                <StatusBadge
                  kind="report"
                  status={report.status}
                  className="shrink-0"
                />
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                <code className="font-mono">{report.trackingCode}</code>
                <span aria-hidden>·</span>
                <span>{report.finderName}</span>
                <span aria-hidden>·</span>
                <span>{formatShortDate(report.createdAt)}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RecentClaimsPanel({
  claims,
  total,
  pending,
}: {
  claims: DashboardClaim[];
  total: number;
  pending: number;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <PanelHeader
        title="Klaim terbaru"
        description={`${total} klaim · ${pending} menunggu peninjauan`}
        href="/admin/claims"
      />

      {claims.length === 0 ? (
        <EmptyRow text="Belum ada klaim kepemilikan yang diajukan." />
      ) : (
        <ul className="divide-y divide-border">
          {claims.map((claim) => (
            <li key={claim.id} className="px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 flex-1 truncate text-sm font-medium">
                  {claim.itemName}
                </p>
                <StatusBadge
                  kind="claim"
                  status={claim.status}
                  className="shrink-0"
                />
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                <code className="font-mono">{claim.trackingCode}</code>
                <span aria-hidden>·</span>
                <span>{claim.claimantName}</span>
                <span aria-hidden>·</span>
                <span>{formatShortDate(claim.createdAt)}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ActivityPanel({ entries }: { entries: AdminActivity[] }) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <PanelHeader
        title="Aktivitas admin terbaru"
        description="Dicatat otomatis oleh fungsi peninjauan di Supabase saat keputusan atau status barang berubah"
        href="/admin/activity"
      />

      {entries.length === 0 ? (
        <EmptyRow text="Belum ada aktivitas peninjauan." />
      ) : (
        <ol className="divide-y divide-border">
          {entries.map((entry) => (
            <ActivityRow key={entry.id} entry={entry} />
          ))}
        </ol>
      )}
    </section>
  );
}

const quickActionTones = {
  amber: "bg-[#fff6e5] text-[#8a5a00] ring-[#f0ddb7]",
  pink: "bg-[#fff1f8] text-[#b4266b] ring-[#f8d3e7]",
  blue: "bg-[#eaf3fb] text-[#205a8a] ring-[#c7dff3]",
  green: "bg-[#e8f5ee] text-[#1f7a4d] ring-[#bfe3ce]",
} as const;

function QuickActionsPanel({
  pendingReports,
  pendingClaims,
  available,
  readyForPickup,
}: {
  pendingReports: number;
  pendingClaims: number;
  available: number;
  readyForPickup: number;
}) {
  const actions = [
    {
      href: "/admin/reports",
      label: "Verifikasi laporan",
      hint: `${pendingReports} menunggu verifikasi`,
      icon: ClipboardCheck,
      tone: "amber" as const,
    },
    {
      href: "/admin/claims",
      label: "Tinjau klaim",
      hint: `${pendingClaims} menunggu peninjauan`,
      icon: BadgeCheck,
      tone: "pink" as const,
    },
    {
      href: "/admin/items",
      label: "Kelola data barang",
      hint: `${available} tersedia · ${readyForPickup} siap diambil`,
      icon: PackageSearch,
      tone: "blue" as const,
    },
    {
      href: "/catalog",
      label: "Buka katalog publik",
      hint: "Lihat tampilan yang dilihat pengunjung",
      icon: ArrowUpRight,
      tone: "green" as const,
    },
  ];

  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <h2 className="font-heading text-sm font-semibold">Aksi cepat</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Lompat ke antrean atau data yang perlu ditangani.
      </p>

      <div className="mt-3 grid gap-2">
        {actions.map((action) => {
          const Icon = action.icon;

          return (
            <Link
              key={action.href}
              href={action.href}
              className="group flex items-center gap-3 rounded-lg border border-border p-3 transition-colors hover:border-[#f8d3e7] hover:bg-[#fff8fc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-lg ring-1",
                  quickActionTones[action.tone],
                )}
              >
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{action.label}</span>
                <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                  {action.hint}
                </span>
              </span>
              <ArrowUpRight
                className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                aria-hidden
              />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
