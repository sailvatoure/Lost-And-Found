import "server-only";

import { normalizePagination } from "@/lib/pagination";
import { logSupabaseError } from "@/lib/supabase/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ServiceError } from "@/services/errors";
import {
  ACTIVITY_ACTIONS,
  ACTIVITY_KINDS,
  ITEM_STATUSES,
  type ActivityKind,
  type AdminActivity,
  type PaginatedResult,
} from "@/types";

const ADMIN_ACTIVITY_COLUMNS =
  "id, admin_id, action, entity_type, entity_id, details, created_at" as const;

type AdminSupabaseClient = Awaited<
  ReturnType<typeof createSupabaseServerClient>
>;

export interface AdminActivityQuery {
  kind?: ActivityKind;
  page?: number | string;
  pageSize?: number | string;
}

export interface AdminActivityCounts {
  total: number;
  report: number;
  claim: number;
  item: number;
}

export interface AdminActivityList extends PaginatedResult<AdminActivity> {
  counts: AdminActivityCounts;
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

async function loadAdminNames(
  supabase: AdminSupabaseClient,
  ids: string[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  if (ids.length === 0) return names;

  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name")
    .in("id", ids);

  if (error) {
    // A missing actor label must not hide an otherwise valid audit entry.
    logSupabaseError("admin activity actors", error);
    return names;
  }

  for (const row of asRows(data)) {
    const id = asString(row.id);
    if (id) names.set(id, asString(row.full_name));
  }

  return names;
}

async function loadActivityItemInfo(
  supabase: AdminSupabaseClient,
  ids: string[],
): Promise<Map<string, { code: string; name: string }>> {
  const items = new Map<string, { code: string; name: string }>();
  if (ids.length === 0) return items;

  const { data, error } = await supabase
    .from("items")
    .select("id, code, name")
    .in("id", ids);

  if (error) {
    // The audit entry stays readable; only the item label is missing.
    logSupabaseError("admin activity items", error);
    return items;
  }

  for (const row of asRows(data)) {
    const id = asString(row.id);
    const code = asString(row.code);
    const name = asString(row.name);
    if (id && name) items.set(id, { code, name });
  }

  return items;
}

function detailItemId(details: Record<string, unknown>): string {
  return asString(details.item_id);
}

function mapActivityRow(
  raw: Record<string, unknown>,
  adminNames: Map<string, string>,
  items: Map<string, { code: string; name: string }>,
): AdminActivity | null {
  const id = asString(raw.id);
  const kind = toEnum(asString(raw.entity_type), ACTIVITY_KINDS);
  const action = toEnum(asString(raw.action), ACTIVITY_ACTIONS);
  const createdAt = asString(raw.created_at);
  const details =
    typeof raw.details === "object" && raw.details !== null
      ? (raw.details as Record<string, unknown>)
      : {};

  if (!id || !kind || !action || !createdAt) return null;

  const fromStatus = toEnum(asString(details.from_status), ITEM_STATUSES);
  const toStatus = toEnum(asString(details.to_status), ITEM_STATUSES);
  const adminId = asString(raw.admin_id);
  const item = items.get(detailItemId(details));

  return {
    id,
    kind,
    action,
    code:
      asString(details.tracking_code) ||
      asString(details.item_code) ||
      item?.code ||
      asString(raw.entity_id),
    subject: asString(details.item_name) || item?.name || "Barang",
    actor: adminId ? (adminNames.get(adminId) ?? null) : null,
    note: asString(details.note) || null,
    fromStatus,
    toStatus,
    createdAt,
  };
}

async function loadActivityRows(
  supabase: AdminSupabaseClient,
  kind: ActivityKind | undefined,
  from: number,
  limit: number,
): Promise<AdminActivity[]> {
  let request = supabase
    .from("activity_logs")
    .select(ADMIN_ACTIVITY_COLUMNS);

  if (kind) request = request.eq("entity_type", kind);

  const { data, error } = await request
    .order("created_at", { ascending: false })
    .range(from, from + limit - 1);

  if (error) {
    logSupabaseError("admin activity list", error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Riwayat aktivitas belum dapat dimuat dari database. Silakan coba lagi.",
    );
  }

  const rows = asRows(data);
  const adminIds = [
    ...new Set(rows.map((row) => asString(row.admin_id)).filter(Boolean)),
  ];
  const itemIds = [
    ...new Set(
      rows
        .map((row) => {
          const details =
            typeof row.details === "object" && row.details !== null
              ? (row.details as Record<string, unknown>)
              : {};
          return details.item_name ? "" : detailItemId(details);
        })
        .filter(Boolean),
    ),
  ];

  const [adminNames, items] = await Promise.all([
    loadAdminNames(supabase, adminIds),
    loadActivityItemInfo(supabase, itemIds),
  ]);

  return rows
    .map((row) => mapActivityRow(row, adminNames, items))
    .filter((entry): entry is AdminActivity => entry !== null);
}

async function countActivity(
  supabase: AdminSupabaseClient,
  kind?: ActivityKind,
): Promise<number> {
  let request = supabase
    .from("activity_logs")
    .select("id", { count: "exact", head: true });

  if (kind) request = request.eq("entity_type", kind);

  const { count, error, status } = await request;

  if (error || count === null) {
    logSupabaseError(
      "admin activity count",
      error ?? new Error(`activity count HTTP ${status}`),
    );
    throw new ServiceError(
      "UNAVAILABLE",
      "Statistik aktivitas belum dapat dimuat dari database.",
    );
  }

  return count;
}

/**
 * Admin-only audit feed. Every row is written by the Phase 8A workflow RPCs, so
 * the page never fabricates or duplicates a log entry in the frontend.
 */
export async function listAdminActivity(
  query: AdminActivityQuery = {},
): Promise<AdminActivityList> {
  const { page, pageSize } = normalizePagination(query.page, query.pageSize);
  const kind =
    query.kind && ACTIVITY_KINDS.includes(query.kind)
      ? query.kind
      : undefined;

  try {
    const supabase = await createSupabaseServerClient();
    const [total, reportCount, claimCount, itemCount] = await Promise.all([
      countActivity(supabase),
      countActivity(supabase, "report"),
      countActivity(supabase, "claim"),
      countActivity(supabase, "item"),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const currentPage = Math.min(page, totalPages);
    const filteredTotal = kind
      ? kind === "report"
        ? reportCount
        : kind === "claim"
          ? claimCount
          : itemCount
      : total;
    const filteredPages = Math.max(1, Math.ceil(filteredTotal / pageSize));
    const safePage = Math.min(currentPage, filteredPages);
    const from = (safePage - 1) * pageSize;
    const data = await loadActivityRows(
      supabase,
      kind,
      from,
      pageSize,
    );

    return {
      data,
      meta: {
        page: safePage,
        pageSize,
        total: filteredTotal,
        totalPages: filteredPages,
        hasNextPage: safePage < filteredPages,
        hasPreviousPage: safePage > 1,
      },
      counts: {
        total,
        report: reportCount,
        claim: claimCount,
        item: itemCount,
      },
    };
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    logSupabaseError("admin activity list", error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Riwayat aktivitas belum dapat dimuat dari database. Silakan coba lagi.",
    );
  }
}

/** Newest entries for the dashboard card. */
export async function getRecentAdminActivity(
  limit = 6,
): Promise<AdminActivity[]> {
  const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 50);

  try {
    const supabase = await createSupabaseServerClient();
    return await loadActivityRows(supabase, undefined, 0, safeLimit);
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    logSupabaseError("admin dashboard activity", error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Aktivitas terbaru belum dapat dimuat dari database.",
    );
  }
}
