import "server-only";

import { logSupabaseError } from "@/lib/supabase/errors";
import { createSupabasePublicServerClient } from "@/lib/supabase/public-server";
import { ServiceError } from "@/services/errors";
import { getStorageService } from "@/services/storage/server";
import { isStorageError } from "@/services/storage/storage-error";
import type { PendingReportPhoto, UploadFileInput } from "@/services/storage/types";
import type { ReportValues } from "@/types";

/**
 * A visitor report submission. `photo` is the raw upload; the action has
 * already checked the browser-side format and size limits, and the storage
 * service re-checks the real bytes before anything is written.
 */
export interface PublicReportInput extends ReportValues {
  photo?: UploadFileInput | null;
}

export interface PublicReportSubmission {
  id: string;
  trackingCode: string;
  itemName: string;
  createdAt: string;
}

interface ReportRpcRow {
  id?: unknown;
  tracking_code?: unknown;
  item_name?: unknown;
  created_at?: unknown;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asErrorCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : null;
}

/**
 * Maps a Postgres/PostgREST failure to the transport-agnostic ServiceError the
 * form already understands. Raw database messages are never returned: they can
 * contain the rejected row (including contact details) in `details`.
 */
function mapReportError(error: unknown): ServiceError {
  switch (asErrorCode(error)) {
    case "23514":
    case "23502":
    case "22P02":
      return new ServiceError(
        "VALIDATION",
        "Data laporan tidak valid. Periksa kembali isian Anda.",
      );
    case "42501":
      return new ServiceError(
        "UNAVAILABLE",
        "Laporan belum dapat disimpan karena akses database ditolak.",
      );
    case "PGRST202":
      return new ServiceError(
        "UNAVAILABLE",
        "Fungsi penyimpanan laporan belum tersedia di database.",
      );
    case "PGRST116":
      return new ServiceError(
        "UNAVAILABLE",
        "Database tidak mengonfirmasi laporan yang baru disimpan.",
      );
    default:
      return new ServiceError(
        "UNAVAILABLE",
        "Laporan belum dapat disimpan karena kendala database. Silakan coba lagi.",
      );
  }
}

function mapPhotoError(error: unknown): ServiceError {
  if (isStorageError(error)) {
    if (error.code === "INVALID_FILE") {
      return new ServiceError("VALIDATION", error.message, {
        photo: error.message,
      });
    }

    if (error.code === "CONFIG") {
      return new ServiceError(
        "UNAVAILABLE",
        "Unggah foto belum dikonfigurasi di server.",
      );
    }
  }

  return new ServiceError(
    "UNAVAILABLE",
    "Foto belum dapat diunggah. Silakan coba lagi atau kirim laporan tanpa foto.",
  );
}

function mapReportRow(raw: unknown): PublicReportSubmission | null {
  if (typeof raw !== "object" || raw === null) return null;

  const row = raw as ReportRpcRow;
  const id = asString(row.id);
  const trackingCode = asString(row.tracking_code);
  const itemName = asString(row.item_name);
  const createdAt = asString(row.created_at);

  if (!id || !trackingCode || !itemName || !createdAt) return null;

  return { id, trackingCode, itemName, createdAt };
}

/**
 * Creates one pending report through the anonymous `create_report` RPC.
 *
 * Why the RPC: `public.reports` has no INSERT grant or policy for anon, and the
 * secret key must never touch a visitor submission. `create_report` is
 * SECURITY DEFINER, forces `status = pending`, generates the RPT code, and
 * returns the inserted row. A missing row is treated as a failure, so the
 * success screen can never appear unless PostgreSQL committed the insert.
 *
 * Photo flow:
 *   1. validate + upload to the private `report-images` bucket;
 *   2. pass the object key as `p_photo_path` to `create_report`;
 *   3. after the report id is known, write the `storage_objects` metadata row.
 *
 * If step 3 fails (for example, the live service_role grant is not applied),
 * the report and photo are already durable. It is logged for reconciliation
 * instead of failing the visitor and causing a duplicate submission.
 */
export async function submitPublicReport(
  input: PublicReportInput,
): Promise<PublicReportSubmission> {
  let photo: PendingReportPhoto | null = null;

  if (input.photo) {
    try {
      photo = await getStorageService().uploadReportPhotoForSubmission(
        input.photo,
      );
    } catch (error) {
      logSupabaseError("report photo upload", error);
      throw mapPhotoError(error);
    }
  }

  let reportCreated = false;

  try {
    const supabase = createSupabasePublicServerClient();
    const { data, error } = await supabase.rpc("create_report", {
      p_reporter_name: input.finderName,
      p_reporter_contact: input.finderContact,
      p_item_name: input.itemName,
      p_category: input.category,
      p_description_public: input.description,
      p_description_private: input.privateDescription,
      p_found_date: input.dateFound,
      p_found_location: input.locationFound,
      p_photo_path: photo?.objectKey ?? null,
      p_finder_type: input.finderType,
    });

    if (error) {
      logSupabaseError("report create", error);
      throw mapReportError(error);
    }

    const report = mapReportRow(Array.isArray(data) ? data[0] : data);

    if (!report) {
      logSupabaseError(
        "report create",
        new Error("create_report returned no report row"),
      );
      throw new ServiceError(
        "UNAVAILABLE",
        "Database tidak mengonfirmasi laporan yang baru disimpan. Silakan coba lagi.",
      );
    }

    reportCreated = true;

    if (photo) {
      try {
        await getStorageService().registerReportPhoto({
          reportId: report.id,
          ...photo,
        });
      } catch (metadataError) {
        logSupabaseError("report photo metadata", metadataError);
      }
    }

    return report;
  } catch (error) {
    // Only remove the photo when the report itself was not committed. After a
    // successful insert the path is already stored in reports.photo_path.
    if (photo && !reportCreated) {
      try {
        await getStorageService().deleteStoredObject({
          bucket: photo.bucketName,
          objectKey: photo.objectKey,
        });
      } catch (cleanupError) {
        logSupabaseError("report photo cleanup", cleanupError);
      }
    }

    if (error instanceof ServiceError) throw error;

    logSupabaseError("report create", error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Laporan belum dapat dikirim karena kendala teknis. Silakan coba lagi.",
    );
  }
}
