import "server-only";

import { logSupabaseError } from "@/lib/supabase/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ServiceError } from "@/services/errors";
import { getRecentAdminActivity } from "@/services/supabase/admin-activity";
import {
  getAdminReportStats,
  listAdminReports,
} from "@/services/supabase/admin-reports";
import {
  CLAIM_STATUSES,
  type AdminActivity,
  type DashboardClaim,
  type FoundItemReport,
  type ReportTrendPoint,
} from "@/types";

const TREND_DAYS = 14;
const JAKARTA_TIME_ZONE = "Asia/Jakarta";

const jakartaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: JAKARTA_TIME_ZONE,
});

const trendLabelFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  timeZone: JAKARTA_TIME_ZONE,
});

type AdminSupabaseClient = Awaited<
  ReturnType<typeof createSupabaseServerClient>
>;

export interface AdminDashboardStats {
  totalReports: number;
  pendingReports: number;
  approvedReports: number;
  rejectedReports: number;
  availableItems: number;
  readyForPickupItems: number;
  pickedUpItems: number;
  pendingClaims: number;
  totalClaims: number;
}

export interface AdminDashboardData {
  stats: AdminDashboardStats;
  trend: ReportTrendPoint[];
  recentReports: FoundItemReport[];
  recentClaims: DashboardClaim[];
  activities: AdminActivity[];
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asRows(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter(
        (row): row is Record<string, unknown> =>
          typeof row === "object" && row !== null,
      )
    : [];
}

function toEnum<T extends string>(
  value: string,
  values: readonly T[],
): T | null {
  return (values as readonly string[]).includes(value) ? (value as T) : null;
}

function todayInJakarta(): string {
  return jakartaDateFormatter.format(new Date());
}

function shiftJakartaDate(date: string, days: number): string {
  const anchor = new Date(`${date}T12:00:00+07:00`);
  anchor.setUTCDate(anchor.getUTCDate() + days);
  return jakartaDateFormatter.format(anchor);
}

async function countRows(
  supabase: AdminSupabaseClient,
  table: "items" | "claims",
  status: string | undefined,
  label: string,
): Promise<number> {
  let request = supabase
    .from(table)
    .select("id", { count: "exact", head: true });

  if (status) request = request.eq("status", status);

  const { count, error } = await request;

  if (error) {
    logSupabaseError(label, error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Ringkasan dashboard belum dapat dimuat dari database.",
    );
  }

  return count ?? 0;
}

/**
 * Reports per day for the last two weeks, evaluated in Jakarta time so the
 * chart matches the dates staff see everywhere else in the app.
 */
async function loadReportTrend(): Promise<ReportTrendPoint[]> {
  const today = todayInJakarta();
  const startDate = shiftJakartaDate(today, -(TREND_DAYS - 1));
  const dates: string[] = [];

  for (let index = 0; index < TREND_DAYS; index += 1) {
    dates.push(shiftJakartaDate(startDate, index));
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("reports")
      .select("created_at")
      .gte("created_at", `${startDate}T00:00:00+07:00`)
      .order("created_at", { ascending: true });

    if (error) {
      logSupabaseError("admin dashboard report trend", error);
      throw new ServiceError(
        "UNAVAILABLE",
        "Grafik laporan belum dapat dimuat dari database.",
      );
    }

    const counts = new Map<string, number>();
    for (const row of asRows(data)) {
      const createdAt = asString(row.created_at);
      if (!createdAt) continue;

      const parsed = new Date(createdAt);
      if (Number.isNaN(parsed.getTime())) continue;

      const key = jakartaDateFormatter.format(parsed);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    return dates.map((date) => ({
      date,
      label: trendLabelFormatter.format(
        new Date(`${date}T12:00:00+07:00`),
      ),
      count: counts.get(date) ?? 0,
    }));
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    logSupabaseError("admin dashboard report trend", error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Grafik laporan belum dapat dimuat dari database.",
    );
  }
}

async function loadRecentClaims(
  limit = 5,
): Promise<DashboardClaim[]> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("claims")
      .select(
        "id, tracking_code, item_id, claimant_name, status, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      logSupabaseError("admin dashboard recent claims", error);
      throw new ServiceError(
        "UNAVAILABLE",
        "Klaim terbaru belum dapat dimuat dari database.",
      );
    }

    const rows = asRows(data);
    const itemIds = [
      ...new Set(rows.map((row) => asString(row.item_id)).filter(Boolean)),
    ];
    const itemNames = new Map<string, string>();

    if (itemIds.length > 0) {
      const itemResult = await supabase
        .from("items")
        .select("id, name")
        .in("id", itemIds);

      if (itemResult.error) {
        // The claim itself stays readable; only the item label is missing.
        logSupabaseError("admin dashboard claim items", itemResult.error);
      } else {
        for (const item of asRows(itemResult.data)) {
          const id = asString(item.id);
          if (id) itemNames.set(id, asString(item.name));
        }
      }
    }

    const claims: DashboardClaim[] = [];

    for (const row of rows) {
      const id = asString(row.id);
      const trackingCode = asString(row.tracking_code);
      const itemId = asString(row.item_id);
      const claimantName = asString(row.claimant_name);
      const status = toEnum(asString(row.status), CLAIM_STATUSES);
      const createdAt = asString(row.created_at);

      if (
        !id ||
        !trackingCode ||
        !itemId ||
        !claimantName ||
        !status ||
        !createdAt
      ) {
        continue;
      }

      claims.push({
        id,
        trackingCode,
        itemId,
        itemName: itemNames.get(itemId) || "Barang tanpa nama",
        claimantName,
        status,
        createdAt,
      });
    }

    return claims;
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    logSupabaseError("admin dashboard recent claims", error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Klaim terbaru belum dapat dimuat dari database.",
    );
  }
}

async function loadRecentActivity(limit = 6): Promise<AdminActivity[]> {
  return getRecentAdminActivity(limit);
}

/**
 * One server-side snapshot for the admin dashboard. Every value comes from
 * Supabase through the signed-in admin session, so RLS remains the
 * authorization boundary for reports, items, claims, and the audit log.
 */
export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  try {
    const supabase = await createSupabaseServerClient();

    const [
      reportStats,
      availableItems,
      readyForPickupItems,
      pickedUpItems,
      pendingClaims,
      totalClaims,
      recentReportPage,
      trend,
      recentClaims,
      activities,
    ] = await Promise.all([
      getAdminReportStats(),
      countRows(supabase, "items", "available", "admin dashboard available items"),
      countRows(
        supabase,
        "items",
        "ready_for_pickup",
        "admin dashboard ready items",
      ),
      countRows(supabase, "items", "picked_up", "admin dashboard picked up items"),
      countRows(supabase, "claims", "pending", "admin dashboard pending claims"),
      countRows(supabase, "claims", undefined, "admin dashboard total claims"),
      listAdminReports({ pageSize: 5 }),
      loadReportTrend(),
      loadRecentClaims(5),
      loadRecentActivity(6),
    ]);

    return {
      stats: {
        totalReports: reportStats.total,
        pendingReports: reportStats.pending,
        approvedReports: reportStats.approved,
        rejectedReports: reportStats.rejected,
        availableItems,
        readyForPickupItems,
        pickedUpItems,
        pendingClaims,
        totalClaims,
      },
      trend,
      recentReports: recentReportPage.data,
      recentClaims,
      activities,
    };
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    logSupabaseError("admin dashboard", error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Ringkasan dashboard belum dapat dimuat karena kendala database.",
    );
  }
}
