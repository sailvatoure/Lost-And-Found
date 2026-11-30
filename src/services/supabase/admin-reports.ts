import "server-only";

import { normalizePagination } from "@/lib/pagination";
import { logSupabaseError } from "@/lib/supabase/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ServiceError } from "@/services/errors";
import { getStorageService } from "@/services/storage/server";
import {
  FINDER_TYPES,
  ITEM_CATEGORIES,
  LIBRARY_LOCATIONS,
  REPORT_STATUSES,
  type FinderType,
  type FoundItemReport,
  type ItemCategory,
  type LibraryLocation,
  type PaginatedResult,
  type ReportQuery,
  type ReportStatus,
} from "@/types";

/**
 * Every column the admin report screen needs. `reports` is private: RLS only
 * returns rows to a signed-in profile whose role is admin (Phase 8B).
 */
const ADMIN_REPORT_COLUMNS =
  "id, tracking_code, reporter_name, reporter_contact, finder_type, item_name, category, description_public, description_private, found_date, found_location, photo_path, status, review_notes, reviewed_by, reviewed_at, created_at, updated_at" as const;

const MAX_SEARCH_LENGTH = 80;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type AdminSupabaseClient = Awaited<
  ReturnType<typeof createSupabaseServerClient>
>;

export interface AdminReportItemLink {
  id: string;
  code: string;
}

export interface AdminReportList extends PaginatedResult<FoundItemReport> {
  /** `report.id` -> the catalogue item created by its approval, when present. */
  itemByReportId: Record<string, AdminReportItemLink>;
}

export interface AdminReportStats {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
}

export interface AdminReportReviewInput {
  reportId: string;
  adminId: string;
  decision: "approved" | "rejected";
  reviewNote?: string;
  storageLocation?: string;
}

export interface AdminReportReviewOutcome {
  reportId: string;
  status: "approved" | "rejected";
  trackingCode: string | null;
  itemCode: string | null;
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

function toFinderType(value: unknown): FinderType {
  return toEnum(asString(value), FINDER_TYPES) ?? "umum";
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
 * `reports.found_location` is an enum, so PostgreSQL has no `ilike` operator for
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
    `tracking_code.ilike.${pattern}`,
    `item_name.ilike.${pattern}`,
    `reporter_name.ilike.${pattern}`,
  ];

  if (locations.length > 0) {
    const quoted = locations.map((location) => `"${location}"`).join(",");
    clauses.push(`found_location.in.(${quoted})`);
  }

  return clauses.join(",");
}

function emptyReportPage(): AdminReportList {
  return {
    data: [],
    meta: {
      page: 1,
      pageSize: 1,
      total: 0,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    },
    itemByReportId: {},
  };
}

async function loadProfileNames(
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
    // A missing reviewer label must not hide an otherwise valid report.
    logSupabaseError("admin report reviewer names", error);
    return names;
  }

  for (const row of asRows(data)) {
    const id = asString(row.id);
    if (id) names.set(id, asString(row.full_name));
  }

  return names;
}

async function loadItemLinks(
  supabase: AdminSupabaseClient,
  reportIds: string[],
): Promise<Map<string, AdminReportItemLink>> {
  const links = new Map<string, AdminReportItemLink>();
  if (reportIds.length === 0) return links;

  const { data, error } = await supabase
    .from("items")
    .select("id, code, report_id")
    .in("report_id", reportIds);

  if (error) {
    logSupabaseError("admin report linked items", error);
    return links;
  }

  for (const row of asRows(data)) {
    const reportId = asString(row.report_id);
    const id = asString(row.id);
    const code = asString(row.code);
    if (reportId && id && code) {
      links.set(reportId, { id, code });
    }
  }

  return links;
}

function mapAdminReportRow(
  raw: Record<string, unknown>,
  reviewerNames: Map<string, string>,
  itemLinks: Map<string, AdminReportItemLink>,
): FoundItemReport | null {
  const id = asString(raw.id);
  const trackingCode = asString(raw.tracking_code);
  const itemName = asString(raw.item_name);
  const category = toCategory(raw.category);
  const status = toEnum(asString(raw.status), REPORT_STATUSES);
  const dateFound = asString(raw.found_date);
  const createdAt = asString(raw.created_at);

  if (
    !id ||
    !trackingCode ||
    !itemName ||
    !category ||
    !status ||
    !dateFound ||
    !createdAt
  ) {
    return null;
  }

  const reviewerId = asString(raw.reviewed_by);
  const link = itemLinks.get(id);
  const photoPath = asString(raw.photo_path);

  return {
    id,
    trackingCode,
    itemName,
    description: asString(raw.description_public),
    privateDescription: asString(raw.description_private),
    category,
    locationFound: toLocation(raw.found_location),
    dateFound,
    finderName: asString(raw.reporter_name),
    finderContact: asString(raw.reporter_contact),
    finderType: toFinderType(raw.finder_type),
    // The route checks the admin session again and redirects to a 60-second
    // signed URL, so no storage path or secret ever reaches the browser.
    photoUrl: photoPath ? `/api/admin/reports/${id}/photo` : null,
    status,
    reviewNote: asString(raw.review_notes) || null,
    reviewedBy: reviewerId ? (reviewerNames.get(reviewerId) ?? null) : null,
    reviewedAt: asString(raw.reviewed_at) || null,
    itemId: link?.id ?? null,
    createdAt,
    updatedAt: asString(raw.updated_at) || createdAt,
  };
}

function mapListError(error: unknown): ServiceError {
  logSupabaseError("admin report list", error);
  return new ServiceError(
    "UNAVAILABLE",
    "Daftar laporan belum dapat dimuat dari database. Silakan coba lagi.",
  );
}

/**
 * Admin-only report list. Search and filters run in PostgreSQL; pagination is
 * clamped to the real total so a stale URL cannot show an empty page.
 */
export async function listAdminReports(
  query: ReportQuery = {},
): Promise<AdminReportList> {
  const { page, pageSize } = normalizePagination(query.page, query.pageSize);
  const status =
    query.status && REPORT_STATUSES.includes(query.status)
      ? query.status
      : undefined;
  const category =
    query.category && ITEM_CATEGORIES.includes(query.category)
      ? query.category
      : undefined;
  const search = query.search?.trim();
  const searchPattern = search ? toSearchPattern(search) : null;

  if (search && !searchPattern) return emptyReportPage();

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
        .from("reports")
        .select("id", { count: "exact", head: true });

      if (status) request = request.eq("status", status);
      if (category) request = request.eq("category", category);
      if (searchFilter) request = request.or(searchFilter);

      return request;
    };

    const countResult = await buildCount();

    // A HEAD request that PostgREST rejects has no JSON body, so the client
    // reports `error: undefined` and `count: null`. Treat that as a failure
    // instead of silently showing an empty table.
    if (
      countResult.error ||
      countResult.status >= 400 ||
      countResult.count === null
    ) {
      throw mapListError(
        countResult.error ?? new Error(`reports count HTTP ${countResult.status}`),
      );
    }

    const total = countResult.count;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const currentPage = Math.min(page, totalPages);

    if (total === 0) {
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
        itemByReportId: {},
      };
    }

    let listRequest = supabase.from("reports").select(ADMIN_REPORT_COLUMNS);
    if (status) listRequest = listRequest.eq("status", status);
    if (category) listRequest = listRequest.eq("category", category);
    if (searchFilter) listRequest = listRequest.or(searchFilter);

    const from = (currentPage - 1) * pageSize;
    const { data, error } = await listRequest
      .order("created_at", { ascending: false })
      .range(from, from + pageSize - 1);

    if (error) throw mapListError(error);

    const rows = asRows(data);
    const reportIds = rows.map((row) => asString(row.id)).filter(Boolean);
    const reviewerIds = [
      ...new Set(
        rows.map((row) => asString(row.reviewed_by)).filter(Boolean),
      ),
    ];

    const [reviewerNames, itemLinks] = await Promise.all([
      loadProfileNames(supabase, reviewerIds),
      loadItemLinks(supabase, reportIds),
    ]);

    const mapped = rows
      .map((row) => mapAdminReportRow(row, reviewerNames, itemLinks))
      .filter((report): report is FoundItemReport => report !== null);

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
      itemByReportId: Object.fromEntries(itemLinks),
    };
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    throw mapListError(error);
  }
}

async function countReports(
  supabase: AdminSupabaseClient,
  status?: ReportStatus,
): Promise<number> {
  let request = supabase
    .from("reports")
    .select("id", { count: "exact", head: true });

  if (status) request = request.eq("status", status);

  const { count, error } = await request;

  if (error) {
    logSupabaseError("admin report count", error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Statistik laporan belum dapat dimuat dari database.",
    );
  }

  return count ?? 0;
}

/** Global report counts, independent of the active list filters. */
export async function getAdminReportStats(): Promise<AdminReportStats> {
  try {
    const supabase = await createSupabaseServerClient();
    const [total, pending, approved, rejected] = await Promise.all([
      countReports(supabase),
      countReports(supabase, "pending"),
      countReports(supabase, "approved"),
      countReports(supabase, "rejected"),
    ]);

    return { total, pending, approved, rejected };
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    logSupabaseError("admin report stats", error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Statistik laporan belum dapat dimuat dari database.",
    );
  }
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

function mapReviewError(error: unknown): ServiceError {
  const { code, message } = asErrorShape(error);

  if (code === "P0002" || message.includes("REPORT_NOT_FOUND")) {
    return new ServiceError(
      "NOT_FOUND",
      "Laporan tidak ditemukan. Muat ulang daftar laporan.",
    );
  }

  if (
    code === "P0001" ||
    message.includes("REPORT_ALREADY_REVIEWED") ||
    message.includes("REPORT_ALREADY_HAS_ITEM")
  ) {
    return new ServiceError(
      "CONFLICT",
      "Laporan ini sudah ditinjau atau barangnya sudah pernah dibuat. Muat ulang daftar laporan.",
    );
  }

  if (code === "23505") {
    return new ServiceError(
      "CONFLICT",
      "Barang untuk laporan ini sudah pernah dibuat. Muat ulang daftar laporan.",
    );
  }

  if (code === "42501") {
    return new ServiceError(
      "UNAVAILABLE",
      "Sesi admin tidak berwenang memproses laporan ini. Silakan masuk kembali.",
    );
  }

  if (code === "PGRST202") {
    return new ServiceError(
      "UNAVAILABLE",
      "Fungsi peninjauan laporan belum tersedia di database.",
    );
  }

  logSupabaseError("admin report review", error);
  return new ServiceError(
    "UNAVAILABLE",
    "Laporan belum dapat diproses karena kendala database. Silakan coba lagi.",
  );
}

async function loadReviewOutcome(
  supabase: AdminSupabaseClient,
  reportId: string,
  decision: "approved" | "rejected",
  itemId: string | null,
): Promise<{ trackingCode: string | null; itemCode: string | null }> {
  try {
    const { data, error } = await supabase
      .from("reports")
      .select("tracking_code")
      .eq("id", reportId)
      .maybeSingle();

    if (error) {
      logSupabaseError("admin report review outcome", error);
    }

    const trackingCode = data
      ? asString((data as Record<string, unknown>).tracking_code) || null
      : null;

    if (decision !== "approved" || !itemId) {
      return { trackingCode, itemCode: null };
    }

    const itemResult = await supabase
      .from("items")
      .select("code")
      .eq("id", itemId)
      .maybeSingle();

    if (itemResult.error) {
      logSupabaseError("admin report review item", itemResult.error);
      return { trackingCode, itemCode: null };
    }

    const itemCode = itemResult.data
      ? asString((itemResult.data as Record<string, unknown>).code) || null
      : null;

    return { trackingCode, itemCode };
  } catch (error) {
    logSupabaseError("admin report review outcome", error);
    return { trackingCode: null, itemCode: null };
  }
}

/**
 * Reads the report photo key after `approve_report` has committed.
 *
 * The admin session can read `reports.photo_path`; the server role cannot on
 * the live project. This value is only used to copy the approved photo into the
 * public item bucket.
 */
async function loadReportPhotoPath(
  supabase: AdminSupabaseClient,
  reportId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("reports")
    .select("photo_path")
    .eq("id", reportId)
    .maybeSingle();

  if (error) {
    logSupabaseError("admin report photo path after approval", error);
    return null;
  }

  return data
    ? asString((data as Record<string, unknown>).photo_path).trim() || null
    : null;
}

/**
 * Records the published item key on the item row.
 *
 * This is best-effort: the RPC is added by the item-photo publication
 * migration, and the live project may not have it yet. The public media route
 * resolves the deterministic `items/<itemId>.<ext>` key without this column, so
 * a missing RPC or grant must never fail an approval that already committed.
 */
async function persistItemPhotoPath(
  supabase: AdminSupabaseClient,
  itemId: string,
  photoPath: string,
  adminId: string,
): Promise<void> {
  const { error } = await supabase.rpc("set_item_photo_path", {
    p_item_id: itemId,
    p_photo_path: photoPath,
    p_admin_id: adminId,
  });

  if (!error) return;

  const { code, message } = asErrorShape(error);
  if (
    code === "PGRST202" ||
    code === "42501" ||
    message.includes("Could not find the function")
  ) {
    // Optional path write; the public key is deterministic.
    return;
  }

  logSupabaseError("admin report item photo path", error);
}

/**
 * Runs the Phase 8A workflow RPC. `approve_report` creates the single item,
 * marks the report approved, and writes the activity log in one transaction.
 * `reject_report` stores the optional admin note and never creates an item.
 *
 * The RPC itself locks the report and rejects a second decision, so two admins
 * cannot process the same pending report concurrently.
 */
export async function reviewAdminReport(
  input: AdminReportReviewInput,
): Promise<AdminReportReviewOutcome> {
  if (!UUID_PATTERN.test(input.reportId)) {
    throw new ServiceError("NOT_FOUND", "Laporan tidak ditemukan.");
  }

  const reviewNote = input.reviewNote?.trim() || null;
  const storageLocation = input.storageLocation?.trim() || null;

  try {
    const supabase = await createSupabaseServerClient();

    if (input.decision === "approved") {
      const { data, error } = await supabase.rpc("approve_report", {
        p_report_id: input.reportId,
        p_admin_id: input.adminId,
        p_storage_location: storageLocation,
        p_review_notes: reviewNote,
      });

      if (error) throw mapReviewError(error);

      const itemId = Array.isArray(data) ? asString(data[0]) : asString(data);
      const outcome = await loadReviewOutcome(
        supabase,
        input.reportId,
        "approved",
        itemId || null,
      );

      // The report is now approved. Copy its private photo into the public
      // item bucket before returning; the original report photo is kept.
      if (itemId) {
        const photoPath = await loadReportPhotoPath(supabase, input.reportId);

        if (photoPath) {
          try {
            const published = await getStorageService().publishReportPhotoForItem(
              {
                reportPhotoPath: photoPath,
                itemId,
              },
            );

            if (published) {
              await persistItemPhotoPath(
                supabase,
                itemId,
                published.objectKey,
                input.adminId,
              );
            }
          } catch (publicationError) {
            // Approval already committed. The private report photo remains the
            // fallback and the item still appears in the catalogue.
            logSupabaseError(
              "admin report photo publication",
              publicationError,
            );
          }
        }
      }

      return {
        reportId: input.reportId,
        status: "approved",
        ...outcome,
      };
    }

    const { data, error } = await supabase.rpc("reject_report", {
      p_report_id: input.reportId,
      p_admin_id: input.adminId,
      p_review_notes: reviewNote,
    });

    if (error) throw mapReviewError(error);

    const row = Array.isArray(data) ? data[0] : data;
    const trackingCode =
      typeof row === "object" && row !== null
        ? asString((row as Record<string, unknown>).tracking_code) || null
        : null;

    return {
      reportId: input.reportId,
      status: "rejected",
      trackingCode,
      itemCode: null,
    };
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    throw mapReviewError(error);
  }
}

/**
 * Reads the authoritative photo key for the admin photo route. The report row
 * is the source of truth; `storage_objects` may not exist yet because the
 * service-role grant is still pending on the live project.
 */
export async function getAdminReportPhotoPath(
  reportId: string,
): Promise<string | null> {
  if (!UUID_PATTERN.test(reportId)) return null;

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("reports")
      .select("photo_path")
      .eq("id", reportId)
      .maybeSingle();

    if (error) {
      logSupabaseError("admin report photo path", error);
      throw new ServiceError(
        "UNAVAILABLE",
        "Foto laporan belum dapat dibaca dari database.",
      );
    }

    return data
      ? asString((data as Record<string, unknown>).photo_path) || null
      : null;
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    logSupabaseError("admin report photo path", error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Foto laporan belum dapat dibaca dari database.",
    );
  }
}
