import {
  CLAIM_STATUSES,
  ITEM_STATUSES,
  REPORT_STATUSES,
  type ClaimStatus,
  type ItemStatus,
  type ReportStatus,
  type TrackedApplication,
} from "@/types";
import { normalizeContact, normalizeTrackingCode } from "@/lib/validation";

/** Codes are stored uppercase and always use a four-digit sequence. */
export const TRACKING_CODE_PATTERN = /^(RPT|CLM)-[0-9]{4}-[0-9]{4}$/;

export function isTrackingCode(value: string): boolean {
  return TRACKING_CODE_PATTERN.test(value);
}

export interface TrackingRpcError {
  code?: string;
  message?: string;
}

export interface TrackingRpcResponse {
  data: unknown;
  error: TrackingRpcError | null;
}

export type TrackingRpc = (args: {
  p_code: string;
  p_contact: string;
}) => Promise<TrackingRpcResponse>;

/** Raised when the tracking RPC itself fails; the service maps it to UI copy. */
export class TrackingQueryError extends Error {
  readonly code: string | null;

  constructor(code: string | null) {
    super("Tracking lookup failed.");
    this.name = "TrackingQueryError";
    this.code = code;
  }
}

/**
 * Normalises the visitor input, calls the RPC, and maps the single returned
 * row. Kept transport-agnostic so the report and claim paths can be tested
 * without a live Supabase project.
 */
export async function queryTrackedApplication(
  rpc: TrackingRpc,
  input: { code: string; contact: string },
): Promise<TrackedApplication | null> {
  const code = normalizeTrackingCode(input.code);
  const contact = normalizeContact(input.contact);

  if (!isTrackingCode(code) || !contact) return null;

  const { data, error } = await rpc({ p_code: code, p_contact: contact });

  if (error) {
    throw new TrackingQueryError(error.code ?? null);
  }

  const row = Array.isArray(data) ? data[0] : data;
  return mapTrackedApplication(row);
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function toItemStatus(value: string): ItemStatus | null {
  return (ITEM_STATUSES as readonly string[]).includes(value)
    ? (value as ItemStatus)
    : null;
}

/**
 * Applicant-facing status copy. The message never depends on private data; it
 * only explains what the current status means and what happens next.
 */
export function trackingStatusMessage(
  kind: TrackedApplication["kind"],
  status: ReportStatus | ClaimStatus,
  itemStatus?: ItemStatus | null,
): string {
  if (kind === "report") {
    switch (status) {
      case "pending":
        return "Laporan Anda sedang menunggu verifikasi petugas. Barang belum ditampilkan di katalog sampai laporan disetujui.";
      case "approved":
        if (itemStatus === "picked_up") {
          return "Laporan telah diverifikasi dan barang sudah diserahkan kepada pemiliknya.";
        }
        if (itemStatus === "archived") {
          return "Laporan telah diverifikasi, tetapi barang sudah diarsipkan dan tidak lagi ditampilkan di katalog.";
        }
        return "Laporan telah diverifikasi dan barang sudah ditampilkan di katalog publik.";
      case "rejected":
        return "Laporan belum dapat diverifikasi. Hubungi meja layanan jika Anda membutuhkan penjelasan lebih lanjut.";
    }
  }

  switch (status) {
    case "pending":
      return "Klaim Anda sedang ditinjau petugas. Bukti kepemilikan akan diverifikasi sebelum barang diserahkan.";
    case "approved":
      if (itemStatus === "picked_up") {
        return "Klaim disetujui dan barang sudah diserahkan kepada Anda. Terima kasih.";
      }
      if (itemStatus === "archived") {
        return "Klaim disetujui, tetapi barang sudah diarsipkan. Hubungi meja layanan untuk informasi lebih lanjut.";
      }
      if (itemStatus === "ready_for_pickup") {
        return "Klaim disetujui. Barang dapat diambil langsung di Meja Layanan Lantai 1 dengan membawa identitas asli.";
      }
      return "Klaim disetujui. Petugas sedang menyiapkan barang di meja layanan.";
    case "rejected":
      return "Klaim belum dapat disetujui. Hubungi meja layanan untuk mendiskusikan bukti tambahan.";
    default:
      return "Status pengajuan sedang diperbarui.";
  }
}

/**
 * Maps one `track_submission` row to the visitor-safe tracking shape.
 *
 * The database already enforces the code + contact match. This mapper only
 * rejects malformed rows so the UI never renders a half-populated result.
 */
export function mapTrackedApplication(raw: unknown): TrackedApplication | null {
  if (typeof raw !== "object" || raw === null) return null;

  const row = raw as Record<string, unknown>;
  const trackingCode = asString(row.tracking_code).trim();
  const kind = asString(row.kind);
  const status = asString(row.status);
  const itemName = asString(row.item_name).trim();
  const submittedAt = asString(row.submitted_at);

  if (
    !trackingCode ||
    !itemName ||
    !submittedAt ||
    (kind !== "report" && kind !== "claim")
  ) {
    return null;
  }

  const allowedStatuses: readonly string[] =
    kind === "report" ? REPORT_STATUSES : CLAIM_STATUSES;

  if (!allowedStatuses.includes(status)) return null;

  const itemStatus = toItemStatus(asString(row.item_status));
  const itemCode = asString(row.item_code).trim() || null;
  // A pending review has no applicant-facing note yet. The RPC already returns
  // null, but the mapper enforces it too so a future query change cannot leak
  // an in-progress staff note.
  const reviewNote =
    status === "pending" ? null : asString(row.review_note).trim() || null;

  return {
    trackingCode,
    kind,
    status: status as ReportStatus | ClaimStatus,
    itemName,
    itemCode,
    submittedAt,
    statusMessage: trackingStatusMessage(
      kind,
      status as ReportStatus | ClaimStatus,
      itemStatus,
    ),
    canCollect: row.can_collect === true,
    reviewNote,
    itemStatus,
  };
}
