import "server-only";

import { normalizePagination } from "@/lib/pagination";
import { logSupabaseError } from "@/lib/supabase/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ServiceError } from "@/services/errors";
import {
  ITEM_CATEGORIES,
  ITEM_STATUSES,
  LIBRARY_LOCATIONS,
  type FoundItem,
  type ItemCategory,
  type ItemQuery,
  type ItemStats,
  type ItemStatus,
  type LibraryLocation,
  type PaginatedResult,
} from "@/types";

/**
 * Every column the admin item screen needs. `items` is private: RLS only
 * returns rows to a signed-in profile whose role is admin (Phase 8B).
 */
const ADMIN_ITEM_COLUMNS =
  "id, code, name, category, description_public, found_date, found_location, photo_path, storage_location, status, report_id, created_at, updated_at" as const;

const MAX_SEARCH_LENGTH = 80;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type AdminSupabaseClient = Awaited<
  ReturnType<typeof createSupabaseServerClient>
>;

export interface AdminItemList extends PaginatedResult<FoundItem> {
  /** Items on this page that already have an approved claim. */
  approvedItemIds: string[];
}

export interface AdminItemStatusInput {
  itemId: string;
  adminId: string;
  status: ItemStatus;
  note?: string;
}

export interface AdminItemStatusOutcome {
  itemId: string;
  code: string | null;
  status: ItemStatus;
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

function toCategory(value: unknown): ItemCategory | null {
  return toEnum(asString(value), ITEM_CATEGORIES);
}

function toLocation(value: unknown): LibraryLocation {
  return toEnum(asString(value), LIBRARY_LOCATIONS) ?? "Lainnya";
}

function toItemStatus(value: unknown): ItemStatus | null {
  return toEnum(asString(value), ITEM_STATUSES);
}

/**
 * PostgREST `or=(...)` syntax and `ilike` wildcards are structural. Strip them
 * so a search value can only ever be a plain substring.
 */
function toSearchPattern(search: string): string | null {
  const cleaned = search
    .slice(0, MAX_SEARCH_LENGTH)
    .replace(/[^A-Za-z0-9\s-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned ? `%${cleaned}%` : null;
}

/**
 * `items.found_location` is an enum, so PostgreSQL has no `ilike` operator for
 * it. Match the enum labels in JavaScript instead and send them as an `in`
 * clause inside the same `or` group.
 */
function toLocationMatches(search: string): LibraryLocation[] {
  const needle = search.toLocaleLowerCase("id-ID");
  return LIBRARY_LOCATIONS.filter((location) =>
    location.toLocaleLowerCase("id-ID").includes(needle),
  );
}

function toSearchFilter(
  pattern: string,
  locations: LibraryLocation[],
): string {
  const clauses = [
    `name.ilike.${pattern}`,
    `code.ilike.${pattern}`,
    `description_public.ilike.${pattern}`,
  ];

  if (locations.length > 0) {
    const quoted = locations.map((location) => `"${location}"`).join(",");
    clauses.push(`found_location.in.(${quoted})`);
  }

  return clauses.join(",");
}

function emptyItemPage(pageSize: number): AdminItemList {
  return {
    data: [],
    meta: {
      page: 1,
      pageSize,
      total: 0,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    },
    approvedItemIds: [],
  };
}

/**
 * Report photos stay in the private bucket and are only reachable through the
 * admin-only route. An item inherits its report photo on approval, so the item
 * table can use the same guarded route instead of a public object URL.
 */
function itemImageUrl(reportId: string, photoPath: string): string | null {
  if (!reportId || !photoPath) return null;
  return `/api/admin/reports/${reportId}/photo`;
}

async function loadApprovedItemIds(
  supabase: AdminSupabaseClient,
  itemIds: string[],
): Promise<string[]> {
  if (itemIds.length === 0) return [];

  const { data, error } = await supabase
    .from("claims")
    .select("item_id")
    .in("item_id", itemIds)
    .eq("status", "approved");

  if (error) {
    logSupabaseError("admin item approved claims", error);
    return [];
  }

  return [
    ...new Set(
      asRows(data)
        .map((row) => asString(row.item_id))
        .filter(Boolean),
    ),
  ];
}

function mapAdminItemRow(raw: Record<string, unknown>): FoundItem | null {
  const id = asString(raw.id);
  const code = asString(raw.code);
  const name = asString(raw.name);
  const category = toCategory(raw.category);
  const status = toItemStatus(raw.status);
  const dateFound = asString(raw.found_date);
  const createdAt = asString(raw.created_at);

  if (
    !id ||
    !code ||
    !name ||
    !category ||
    !status ||
    !dateFound ||
    !createdAt
  ) {
    return null;
  }

  const reportId = asString(raw.report_id);
  const photoPath = asString(raw.photo_path);

  return {
    id,
    code,
    name,
    description: asString(raw.description_public),
    category,
    status,
    locationFound: toLocation(raw.found_location),
    dateFound,
    storageLocation: asString(raw.storage_location),
    foundBy: "",
    imageUrl: itemImageUrl(reportId, photoPath),
    sourceReportId: reportId || null,
    createdAt,
    updatedAt: asString(raw.updated_at) || createdAt,
  };
}

function mapListError(error: unknown): ServiceError {
  logSupabaseError("admin item list", error);
  return new ServiceError(
    "UNAVAILABLE",
    "Daftar barang belum dapat dimuat dari database. Silakan coba lagi.",
  );
}

/**
 * Admin-only item list. Search and filters run in PostgreSQL; pagination is
 * clamped to the real total so a stale URL cannot show an empty page.
 */
export async function listAdminItems(
  query: ItemQuery = {},
): Promise<AdminItemList> {
  const { page, pageSize } = normalizePagination(query.page, query.pageSize);
  const statuses = Array.isArray(query.status)
    ? query.status.filter((status) => ITEM_STATUSES.includes(status))
    : query.status && ITEM_STATUSES.includes(query.status)
      ? [query.status]
      : [];
  const category =
    query.category && ITEM_CATEGORIES.includes(query.category)
      ? query.category
      : undefined;
  const search = query.search?.trim();
  const searchPattern = search ? toSearchPattern(search) : null;

  if (search && !searchPattern) return emptyItemPage(pageSize);

  const searchFilter = searchPattern
    ? toSearchFilter(
        searchPattern,
        search ? toLocationMatches(search) : [],
      )
    : null;

  try {
    const supabase = await createSupabaseServerClient();

    const buildCount = () => {
      let request = supabase
        .from("items")
        .select("id", { count: "exact", head: true });

      if (statuses.length > 0) request = request.in("status", statuses);
      if (category) request = request.eq("category", category);
      if (searchFilter) request = request.or(searchFilter);

      return request;
    };

    const countResult = await buildCount();

    // A HEAD request rejected by PostgREST has no JSON body, so the client
    // reports `error: undefined` and `count: null`. Fail instead of showing a
    // false empty state.
    if (
      countResult.error ||
      countResult.status >= 400 ||
      countResult.count === null
    ) {
      throw mapListError(
        countResult.error ?? new Error(`items count HTTP ${countResult.status}`),
      );
    }

    const total = countResult.count;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const currentPage = Math.min(page, totalPages);

    if (total === 0) return emptyItemPage(pageSize);

    let listRequest = supabase.from("items").select(ADMIN_ITEM_COLUMNS);
    if (statuses.length > 0) listRequest = listRequest.in("status", statuses);
    if (category) listRequest = listRequest.eq("category", category);
    if (searchFilter) listRequest = listRequest.or(searchFilter);

    const from = (currentPage - 1) * pageSize;
    const { data, error } = await listRequest
      .order("created_at", { ascending: false })
      .range(from, from + pageSize - 1);

    if (error) throw mapListError(error);

    const rows = asRows(data);
    const itemIds = rows.map((row) => asString(row.id)).filter(Boolean);
    const approvedItemIds = await loadApprovedItemIds(supabase, itemIds);

    const mapped = rows
      .map(mapAdminItemRow)
      .filter((item): item is FoundItem => item !== null);

    return {
      data: mapped,
      meta: {
        page: currentPage,
        pageSize,
        total,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPreviousPage: currentPage > 1,
      },
      approvedItemIds,
    };
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    throw mapListError(error);
  }
}

async function countItems(
  supabase: AdminSupabaseClient,
  status?: ItemStatus,
): Promise<number> {
  let request = supabase
    .from("items")
    .select("id", { count: "exact", head: true });

  if (status) request = request.eq("status", status);

  const { count, error, status: httpStatus } = await request;

  if (error || count === null) {
    logSupabaseError(
      "admin item count",
      error ?? new Error(`items count HTTP ${httpStatus}`),
    );
    throw new ServiceError(
      "UNAVAILABLE",
      "Statistik barang belum dapat dimuat dari database.",
    );
  }

  return count;
}

/** Global item counts, independent of the active list filters. */
export async function getAdminItemStats(): Promise<ItemStats> {
  try {
    const supabase = await createSupabaseServerClient();
    const [total, available, readyForPickup, pickedUp, archived] =
      await Promise.all([
        countItems(supabase),
        countItems(supabase, "available"),
        countItems(supabase, "ready_for_pickup"),
        countItems(supabase, "picked_up"),
        countItems(supabase, "archived"),
      ]);

    return { total, available, readyForPickup, pickedUp, archived };
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    logSupabaseError("admin item stats", error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Statistik barang belum dapat dimuat dari database.",
    );
  }
}

interface ItemState {
  code: string;
  status: ItemStatus;
}

async function loadItemState(
  supabase: AdminSupabaseClient,
  itemId: string,
): Promise<ItemState | null> {
  const { data, error } = await supabase
    .from("items")
    .select("code, status")
    .eq("id", itemId)
    .maybeSingle();

  if (error) {
    logSupabaseError("admin item state", error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Status barang belum dapat dibaca dari database.",
    );
  }

  if (!data) return null;

  const row = data as Record<string, unknown>;
  const code = asString(row.code);
  const status = toItemStatus(row.status);
  return code && status ? { code, status } : null;
}

async function hasApprovedClaim(
  supabase: AdminSupabaseClient,
  itemId: string,
): Promise<boolean> {
  const { count, error, status } = await supabase
    .from("claims")
    .select("id", { count: "exact", head: true })
    .eq("item_id", itemId)
    .eq("status", "approved");

  if (error || count === null) {
    logSupabaseError(
      "admin item approved claim check",
      error ?? new Error(`claims count HTTP ${status}`),
    );
    throw new ServiceError(
      "UNAVAILABLE",
      "Klaim barang belum dapat diperiksa dari database.",
    );
  }

  return count > 0;
}

interface ErrorShape {
  code: string | null;
  message: string;
}

function asErrorShape(error: unknown): ErrorShape {
  if (typeof error !== "object" || error === null) {
    return { code: null, message: "" };
  }

  const shape = error as { code?: unknown; message?: unknown };
  return {
    code: typeof shape.code === "string" ? shape.code : null,
    message: typeof shape.message === "string" ? shape.message : "",
  };
}

function mapStatusError(error: unknown): ServiceError {
  const { code, message } = asErrorShape(error);

  if (code === "P0002" || message.includes("ITEM_NOT_FOUND")) {
    return new ServiceError(
      "NOT_FOUND",
      "Barang tidak ditemukan. Muat ulang daftar barang.",
    );
  }

  if (code === "P0001" || message.includes("ITEM_HAS_APPROVED_CLAIM")) {
    return new ServiceError(
      "CONFLICT",
      "Barang ini memiliki klaim yang sudah disetujui, sehingga tidak dapat dikembalikan ke status Tersedia.",
    );
  }

  if (code === "42501") {
    return new ServiceError(
      "UNAVAILABLE",
      "Sesi admin tidak berwenang mengubah status barang ini. Silakan masuk kembali.",
    );
  }

  if (code === "PGRST202") {
    return new ServiceError(
      "UNAVAILABLE",
      "Fungsi perubahan status barang belum tersedia di database.",
    );
  }

  logSupabaseError("admin item status", error);
  return new ServiceError(
    "UNAVAILABLE",
    "Status barang belum dapat diubah karena kendala database. Silakan coba lagi.",
  );
}

/**
 * Runs the Phase 8A `update_item_status` RPC and adds the business checks the
 * RPC does not cover:
 *
 * - an item cannot leave `picked_up` back to the public catalogue;
 * - `ready_for_pickup` and `picked_up` require an approved claim;
 * - `available` is blocked while an approved claim exists (also enforced by
 *   the RPC under a row lock).
 *
 * The RPC still re-checks and writes the activity log atomically.
 */
export async function updateAdminItemStatus(
  input: AdminItemStatusInput,
): Promise<AdminItemStatusOutcome> {
  if (!UUID_PATTERN.test(input.itemId)) {
    throw new ServiceError("NOT_FOUND", "Barang tidak ditemukan.");
  }
  if (!ITEM_STATUSES.includes(input.status)) {
    throw new ServiceError("VALIDATION", "Status barang tidak valid.");
  }

  try {
    const supabase = await createSupabaseServerClient();
    const current = await loadItemState(supabase, input.itemId);

    if (!current) {
      throw new ServiceError(
        "NOT_FOUND",
        "Barang tidak ditemukan. Muat ulang daftar barang.",
      );
    }

    if (current.status === input.status) {
      return {
        itemId: input.itemId,
        code: current.code,
        status: current.status,
      };
    }

    // A handed-over item is terminal: it may only be archived, never returned
    // to the pickup queue or the public catalogue.
    if (current.status === "picked_up" && input.status !== "archived") {
      throw new ServiceError(
        "CONFLICT",
        "Barang yang sudah diambil hanya dapat dipindahkan ke arsip.",
      );
    }

    const approved = await hasApprovedClaim(supabase, input.itemId);

    if (input.status === "available") {
      if (approved) {
        throw new ServiceError(
          "CONFLICT",
          "Barang ini memiliki klaim yang sudah disetujui, sehingga tidak dapat dikembalikan ke status Tersedia.",
        );
      }
    }

    if (
      (input.status === "ready_for_pickup" || input.status === "picked_up") &&
      !approved
    ) {
      throw new ServiceError(
        "CONFLICT",
        "Status Siap Diambil atau Telah Diambil hanya dapat ditetapkan setelah ada klaim yang disetujui.",
      );
    }

    const { data, error } = await supabase.rpc("update_item_status", {
      p_item_id: input.itemId,
      p_status: input.status,
      p_admin_id: input.adminId,
      p_note: input.note?.trim() || null,
    });

    if (error) throw mapStatusError(error);

    const row = Array.isArray(data) ? data[0] : data;
    const record =
      typeof row === "object" && row !== null
        ? (row as Record<string, unknown>)
        : null;
    const status = record ? toItemStatus(record.status) : null;

    return {
      itemId: input.itemId,
      code: record ? asString(record.code) || current.code : current.code,
      status: status ?? input.status,
    };
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    throw mapStatusError(error);
  }
}
