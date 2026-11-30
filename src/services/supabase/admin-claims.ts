import "server-only";

import { normalizePagination } from "@/lib/pagination";
import { logSupabaseError } from "@/lib/supabase/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ServiceError } from "@/services/errors";
import {
  CLAIM_STATUSES,
  ITEM_STATUSES,
  type ClaimQuery,
  type ClaimStatus,
  type ItemStatus,
  type OwnershipClaim,
  type PaginatedResult,
} from "@/types";

/**
 * Every column the claim review screen reads. `claims` is private: RLS only
 * returns rows to a signed-in profile whose role is admin (Phase 8B).
 */
const ADMIN_CLAIM_COLUMNS =
  "id, tracking_code, item_id, claimant_name, claimant_contact, ownership_evidence, status, review_notes, reviewed_by, reviewed_at, created_at, updated_at" as const;

const MAX_SEARCH_LENGTH = 80;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVIDENCE_BUCKET = "claim-evidence";
const DETAIL_MARKER = "--- Detail pengklaim (khusus petugas) ---";

type AdminSupabaseClient = Awaited<
  ReturnType<typeof createSupabaseServerClient>
>;

export interface AdminClaimItemInfo {
  id: string;
  code: string;
  name: string;
  status: ItemStatus;
}

export interface AdminClaimList extends PaginatedResult<OwnershipClaim> {
  /**
   * Items referenced by this page, so the dialog can show the current item
   * status without a second request.
   */
  itemById: Record<string, AdminClaimItemInfo>;
  /** Claim ids that have a private evidence object registered in storage. */
  evidenceUrlByClaimId: Record<string, string>;
  /** Items on this page that already have an approved claim. */
  approvedItemIds: string[];
}

export interface AdminClaimStats {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  pendingEvidence: number;
}

export interface AdminClaimReviewInput {
  claimId: string;
  adminId: string;
  decision: "approved" | "rejected";
  reviewNote?: string;
}

export interface AdminClaimReviewOutcome {
  claimId: string;
  status: ClaimStatus;
  trackingCode: string | null;
  itemCode: string | null;
  itemName: string | null;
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

function toClaimStatus(value: unknown): ClaimStatus | null {
  return toEnum(asString(value), CLAIM_STATUSES);
}

function toItemStatus(value: unknown): ItemStatus | null {
  return toEnum(asString(value), ITEM_STATUSES);
}

/**
 * PostgREST `or=(...)` syntax and `ilike` wildcards are structural. Keep only
 * characters that can appear in a code, name, or contact so a search can never
 * inject another filter clause.
 */
function toSearchPattern(search: string): string | null {
  const cleaned = search
    .slice(0, MAX_SEARCH_LENGTH)
    .replace(/[^A-Za-z0-9\s@.+-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned ? `%${cleaned}%` : null;
}

function emptyClaimPage(pageSize: number): AdminClaimList {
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
    itemById: {},
    evidenceUrlByClaimId: {},
    approvedItemIds: [],
  };
}

interface ParsedEvidence {
  proofDescription: string;
  studentId: string | null;
  faculty: string;
  email: string;
  phone: string;
  supportingInfo: string | null;
}

function readDetail(detail: string, label: string): string | null {
  const line = detail
    .split(/\r?\n/)
    .find((entry) => entry.toLowerCase().startsWith(label.toLowerCase()));

  if (!line) return null;

  const value = line.slice(label.length).replace(/^\s*:\s*/, "").trim();
  return value && value !== "-" ? value : null;
}

/**
 * Public claims are stored through `create_claim`, which only accepts one free
 * text evidence column. The submission service packs the proof and the
 * claimant detail into that column; parse it back without ever exposing the
 * raw packed value to the browser.
 */
function parseOwnershipEvidence(
  raw: string,
  contact: string,
): ParsedEvidence {
  const markerIndex = raw.indexOf(DETAIL_MARKER);
  const proofPart =
    markerIndex >= 0 ? raw.slice(0, markerIndex).trim() : raw.trim();
  const detail = markerIndex >= 0 ? raw.slice(markerIndex + DETAIL_MARKER.length) : "";

  const contactIsEmail = contact.includes("@");
  const parsedPhone = readDetail(detail, "Telepon");
  const parsedEmail = contactIsEmail ? contact : null;

  return {
    proofDescription: proofPart || raw.trim(),
    studentId: readDetail(detail, "NIM / nomor identitas"),
    faculty: readDetail(detail, "Fakultas / unit asal") ?? "Tidak diisi",
    email: parsedEmail ?? "",
    phone: parsedPhone ?? (contactIsEmail ? "" : contact),
    supportingInfo: readDetail(detail, "Informasi pendukung"),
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
    // A missing reviewer label must not hide an otherwise valid claim.
    logSupabaseError("admin claim reviewer names", error);
    return names;
  }

  for (const row of asRows(data)) {
    const id = asString(row.id);
    if (id) names.set(id, asString(row.full_name));
  }

  return names;
}

async function loadItemInfo(
  supabase: AdminSupabaseClient,
  itemIds: string[],
): Promise<Map<string, AdminClaimItemInfo>> {
  const items = new Map<string, AdminClaimItemInfo>();
  if (itemIds.length === 0) return items;

  const { data, error } = await supabase
    .from("items")
    .select("id, code, name, status")
    .in("id", itemIds);

  if (error) {
    logSupabaseError("admin claim items", error);
    return items;
  }

  for (const row of asRows(data)) {
    const id = asString(row.id);
    const code = asString(row.code);
    const name = asString(row.name);
    const status = toItemStatus(row.status);
    if (id && code && name && status) {
      items.set(id, { id, code, name, status });
    }
  }

  return items;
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
    logSupabaseError("admin claim approved items", error);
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

async function loadEvidenceClaimIds(
  supabase: AdminSupabaseClient,
  claimIds: string[],
): Promise<string[]> {
  if (claimIds.length === 0) return [];

  const { data, error } = await supabase
    .from("storage_objects")
    .select("claim_id")
    .in("claim_id", claimIds)
    .eq("purpose", "claim_evidence")
    .eq("bucket_name", EVIDENCE_BUCKET);

  if (error) {
    // Evidence is optional; a metadata read failure must not hide the claim.
    logSupabaseError("admin claim evidence metadata", error);
    return [];
  }

  return [
    ...new Set(
      asRows(data)
        .map((row) => asString(row.claim_id))
        .filter(Boolean),
    ),
  ];
}

function mapAdminClaimRow(
  raw: Record<string, unknown>,
  reviewerNames: Map<string, string>,
  items: Map<string, AdminClaimItemInfo>,
): OwnershipClaim | null {
  const id = asString(raw.id);
  const trackingCode = asString(raw.tracking_code);
  const itemId = asString(raw.item_id);
  const claimantName = asString(raw.claimant_name);
  const contact = asString(raw.claimant_contact);
  const status = toClaimStatus(raw.status);
  const createdAt = asString(raw.created_at);

  if (
    !id ||
    !trackingCode ||
    !itemId ||
    !claimantName ||
    !status ||
    !createdAt
  ) {
    return null;
  }

  const item = items.get(itemId);
  const evidence = parseOwnershipEvidence(
    asString(raw.ownership_evidence),
    contact,
  );
  const reviewerId = asString(raw.reviewed_by);

  return {
    id,
    trackingCode,
    itemId,
    itemCode: item?.code ?? "",
    itemName: item?.name ?? "Barang tidak ditemukan",
    claimantName,
    studentId: evidence.studentId,
    faculty: evidence.faculty,
    email: evidence.email,
    phone: evidence.phone,
    proofDescription: evidence.proofDescription,
    supportingInfo: evidence.supportingInfo,
    status,
    reviewNote: asString(raw.review_notes) || null,
    reviewedBy: reviewerId ? (reviewerNames.get(reviewerId) ?? null) : null,
    reviewedAt: asString(raw.reviewed_at) || null,
    createdAt,
    updatedAt: asString(raw.updated_at) || createdAt,
  };
}

function mapListError(error: unknown): ServiceError {
  logSupabaseError("admin claim list", error);
  return new ServiceError(
    "UNAVAILABLE",
    "Daftar klaim belum dapat dimuat dari database. Silakan coba lagi.",
  );
}

/**
 * Admin-only claim list. Search and filters run in PostgreSQL. When the search
 * term matches an item name or code, the matching item ids are resolved first
 * and folded into the same `or` group so one query still returns a consistent
 * count and page.
 */
export async function listAdminClaims(
  query: ClaimQuery = {},
): Promise<AdminClaimList> {
  const { page, pageSize } = normalizePagination(query.page, query.pageSize);
  const status =
    query.status && CLAIM_STATUSES.includes(query.status)
      ? query.status
      : undefined;
  const search = query.search?.trim();
  const searchPattern = search ? toSearchPattern(search) : null;

  if (search && !searchPattern) return emptyClaimPage(pageSize);

  try {
    const supabase = await createSupabaseServerClient();

    let matchingItemIds: string[] = [];
    if (searchPattern) {
      const { data: itemData, error: itemError } = await supabase
        .from("items")
        .select("id")
        .or(`name.ilike.${searchPattern},code.ilike.${searchPattern}`);

      if (itemError) {
        logSupabaseError("admin claim item search", itemError);
      } else {
        matchingItemIds = asRows(itemData)
          .map((row) => asString(row.id))
          .filter(Boolean);
      }
    }

    const searchFilter = searchPattern
      ? [
          `tracking_code.ilike.${searchPattern}`,
          `claimant_name.ilike.${searchPattern}`,
          `claimant_contact.ilike.${searchPattern}`,
          matchingItemIds.length > 0
            ? `item_id.in.(${matchingItemIds.join(",")})`
            : null,
        ]
          .filter(Boolean)
          .join(",")
      : null;

    const buildCount = () => {
      let request = supabase
        .from("claims")
        .select("id", { count: "exact", head: true });

      if (status) request = request.eq("status", status);
      if (query.itemId) request = request.eq("item_id", query.itemId);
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
        countResult.error ?? new Error(`claims count HTTP ${countResult.status}`),
      );
    }

    const total = countResult.count;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const currentPage = Math.min(page, totalPages);

    if (total === 0) return emptyClaimPage(pageSize);

    let listRequest = supabase.from("claims").select(ADMIN_CLAIM_COLUMNS);
    if (status) listRequest = listRequest.eq("status", status);
    if (query.itemId) listRequest = listRequest.eq("item_id", query.itemId);
    if (searchFilter) listRequest = listRequest.or(searchFilter);

    const from = (currentPage - 1) * pageSize;
    const { data, error } = await listRequest
      .order("created_at", { ascending: false })
      .range(from, from + pageSize - 1);

    if (error) throw mapListError(error);

    const rows = asRows(data);
    const claimIds = rows.map((row) => asString(row.id)).filter(Boolean);
    const itemIds = [
      ...new Set(rows.map((row) => asString(row.item_id)).filter(Boolean)),
    ];
    const reviewerIds = [
      ...new Set(rows.map((row) => asString(row.reviewed_by)).filter(Boolean)),
    ];

    const [reviewerNames, items, approvedItemIds, evidenceClaimIds] =
      await Promise.all([
        loadProfileNames(supabase, reviewerIds),
        loadItemInfo(supabase, itemIds),
        loadApprovedItemIds(supabase, itemIds),
        loadEvidenceClaimIds(supabase, claimIds),
      ]);

    const mapped = rows
      .map((row) => mapAdminClaimRow(row, reviewerNames, items))
      .filter((claim): claim is OwnershipClaim => claim !== null);

    const evidenceUrlByClaimId = Object.fromEntries(
      evidenceClaimIds.map((claimId) => [
        claimId,
        `/api/admin/claims/${claimId}/evidence`,
      ]),
    );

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
      itemById: Object.fromEntries(items),
      evidenceUrlByClaimId,
      approvedItemIds,
    };
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    throw mapListError(error);
  }
}

async function countClaims(
  supabase: AdminSupabaseClient,
  status?: ClaimStatus,
): Promise<number> {
  let request = supabase
    .from("claims")
    .select("id", { count: "exact", head: true });

  if (status) request = request.eq("status", status);

  const { count, error, status: httpStatus } = await request;

  if (error || count === null) {
    logSupabaseError(
      "admin claim count",
      error ?? new Error(`claims count HTTP ${httpStatus}`),
    );
    throw new ServiceError(
      "UNAVAILABLE",
      "Statistik klaim belum dapat dimuat dari database.",
    );
  }

  return count;
}

/** Global claim counts, independent of the active list filters. */
export async function getAdminClaimStats(): Promise<AdminClaimStats> {
  try {
    const supabase = await createSupabaseServerClient();
    const [total, pending, approved, rejected] = await Promise.all([
      countClaims(supabase),
      countClaims(supabase, "pending"),
      countClaims(supabase, "approved"),
      countClaims(supabase, "rejected"),
    ]);

    return { total, pending, approved, rejected, pendingEvidence: 0 };
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    logSupabaseError("admin claim stats", error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Statistik klaim belum dapat dimuat dari database.",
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

  if (code === "P0002" || message.includes("CLAIM_NOT_FOUND")) {
    return new ServiceError(
      "NOT_FOUND",
      "Klaim tidak ditemukan. Muat ulang daftar klaim.",
    );
  }

  if (code === "P0001") {
    if (message.includes("CLAIM_ALREADY_REVIEWED")) {
      return new ServiceError(
        "CONFLICT",
        "Klaim ini sudah ditinjau. Muat ulang daftar klaim.",
      );
    }

    if (message.includes("ITEM_NOT_AVAILABLE")) {
      return new ServiceError(
        "CONFLICT",
        "Barang sudah tidak berstatus Tersedia, sehingga klaim tidak dapat disetujui.",
      );
    }

    if (message.includes("CLAIM_ALREADY_APPROVED_FOR_ITEM")) {
      return new ServiceError(
        "CONFLICT",
        "Sudah ada klaim lain yang disetujui untuk barang ini.",
      );
    }

    return new ServiceError(
      "CONFLICT",
      "Klaim tidak dapat diproses karena aturan kepemilikan barang.",
    );
  }

  if (code === "42501") {
    return new ServiceError(
      "UNAVAILABLE",
      "Sesi admin tidak berwenang memproses klaim ini. Silakan masuk kembali.",
    );
  }

  if (code === "PGRST202") {
    return new ServiceError(
      "UNAVAILABLE",
      "Fungsi peninjauan klaim belum tersedia di database.",
    );
  }

  logSupabaseError("admin claim review", error);
  return new ServiceError(
    "UNAVAILABLE",
    "Klaim belum dapat diproses karena kendala database. Silakan coba lagi.",
  );
}

async function loadReviewOutcome(
  supabase: AdminSupabaseClient,
  claimId: string,
  itemId: string | null,
): Promise<{
  trackingCode: string | null;
  itemCode: string | null;
  itemName: string | null;
}> {
  try {
    const { data, error } = await supabase
      .from("claims")
      .select("tracking_code")
      .eq("id", claimId)
      .maybeSingle();

    if (error) logSupabaseError("admin claim review outcome", error);

    const trackingCode = data
      ? asString((data as Record<string, unknown>).tracking_code) || null
      : null;

    if (!itemId) {
      return { trackingCode, itemCode: null, itemName: null };
    }

    const itemResult = await supabase
      .from("items")
      .select("code, name")
      .eq("id", itemId)
      .maybeSingle();

    if (itemResult.error) {
      logSupabaseError("admin claim review item", itemResult.error);
      return { trackingCode, itemCode: null, itemName: null };
    }

    const row = itemResult.data as Record<string, unknown> | null;
    return {
      trackingCode,
      itemCode: row ? asString(row.code) || null : null,
      itemName: row ? asString(row.name) || null : null,
    };
  } catch (error) {
    logSupabaseError("admin claim review outcome", error);
    return { trackingCode: null, itemCode: null, itemName: null };
  }
}

/**
 * Runs the Phase 8A `review_claim` RPC. Approval locks the claim and item,
 * re-checks that the item is still available, moves it to `ready_for_pickup`,
 * and writes both the claim decision and the item transition to the activity
 * log in one transaction. Rejection only updates the claim.
 */
export async function reviewAdminClaim(
  input: AdminClaimReviewInput,
): Promise<AdminClaimReviewOutcome> {
  if (!UUID_PATTERN.test(input.claimId)) {
    throw new ServiceError("NOT_FOUND", "Klaim tidak ditemukan.");
  }

  const reviewNote = input.reviewNote?.trim() || null;

  try {
    const supabase = await createSupabaseServerClient();

    const { data, error } = await supabase.rpc("review_claim", {
      p_claim_id: input.claimId,
      p_decision: input.decision,
      p_admin_id: input.adminId,
      p_review_notes: reviewNote,
    });

    if (error) throw mapReviewError(error);

    const row = Array.isArray(data) ? data[0] : data;
    const record =
      typeof row === "object" && row !== null
        ? (row as Record<string, unknown>)
        : null;
    const status = record ? toClaimStatus(record.status) : null;
    const itemId = record ? asString(record.item_id) || null : null;
    const trackingCode = record
      ? asString(record.tracking_code) || null
      : null;

    const outcome = await loadReviewOutcome(
      supabase,
      input.claimId,
      itemId,
    );

    return {
      claimId: input.claimId,
      status: status ?? input.decision,
      trackingCode: trackingCode ?? outcome.trackingCode,
      itemCode: outcome.itemCode,
      itemName: outcome.itemName,
    };
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    throw mapReviewError(error);
  }
}

/**
 * Reads the authoritative evidence key for the admin evidence route. The
 * signed-in admin session can read `storage_objects` through RLS, so this does
 * not need the service-role key or a second role lookup.
 */
export async function getAdminClaimEvidencePath(
  claimId: string,
): Promise<string | null> {
  if (!UUID_PATTERN.test(claimId)) return null;

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("storage_objects")
      .select("object_key")
      .eq("claim_id", claimId)
      .eq("purpose", "claim_evidence")
      .eq("bucket_name", EVIDENCE_BUCKET)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      logSupabaseError("admin claim evidence path", error);
      throw new ServiceError(
        "UNAVAILABLE",
        "Bukti klaim belum dapat dibaca dari database.",
      );
    }

    return data
      ? asString((data as Record<string, unknown>).object_key) || null
      : null;
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    logSupabaseError("admin claim evidence path", error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Bukti klaim belum dapat dibaca dari database.",
    );
  }
}
