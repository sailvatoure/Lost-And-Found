import "server-only";

import { logSupabaseError } from "@/lib/supabase/errors";
import { createSupabasePublicServerClient } from "@/lib/supabase/public-server";
import { ServiceError } from "@/services/errors";
import { getStorageService } from "@/services/storage/server";
import { isStorageError } from "@/services/storage/storage-error";
import type { PendingClaimEvidence, UploadFileInput } from "@/services/storage/types";
import { getPublicCatalogItem } from "@/services/supabase/public-catalog";
import type { ClaimValues } from "@/types";

export interface PublicClaimInput extends ClaimValues {
  itemId: string;
  evidence?: UploadFileInput | null;
}

export interface PublicClaimSubmission {
  id: string;
  trackingCode: string;
  itemName: string;
  createdAt: string;
}

interface ClaimRpcRow {
  id?: unknown;
  tracking_code?: unknown;
  created_at?: unknown;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asErrorShape(error: unknown): { code: string | null; message: string } {
  if (typeof error !== "object" || error === null) {
    return { code: null, message: "" };
  }

  const shape = error as { code?: unknown; message?: unknown };
  return {
    code: typeof shape.code === "string" ? shape.code : null,
    message: typeof shape.message === "string" ? shape.message : "",
  };
}

function mapClaimError(error: unknown): ServiceError {
  const { code, message } = asErrorShape(error);

  if (code === "P0002") {
    return new ServiceError(
      "NOT_FOUND",
      "Barang tidak ditemukan. Muat ulang katalog lalu pilih barang kembali.",
    );
  }

  if (code === "P0001") {
    if (message.includes("CLAIM_ALREADY_PENDING")) {
      return new ServiceError(
        "CONFLICT",
        "Barang ini sudah memiliki klaim yang sedang menunggu peninjauan.",
      );
    }

    if (message.includes("ITEM_NOT_CLAIMABLE")) {
      return new ServiceError(
        "CONFLICT",
        "Barang ini tidak menerima klaim baru.",
      );
    }

    return new ServiceError(
      "CONFLICT",
      "Klaim tidak dapat diproses untuk barang ini.",
    );
  }

  if (code === "23505") {
    return new ServiceError(
      "CONFLICT",
      "Klaim untuk barang ini sudah pernah diajukan.",
    );
  }

  if (code === "23514" || code === "23502" || code === "22P02") {
    return new ServiceError(
      "VALIDATION",
      "Data klaim tidak valid. Periksa kembali isian Anda.",
    );
  }

  if (code === "42501") {
    return new ServiceError(
      "UNAVAILABLE",
      "Klaim belum dapat disimpan karena akses database ditolak.",
    );
  }

  if (code === "PGRST202") {
    return new ServiceError(
      "UNAVAILABLE",
      "Fungsi penyimpanan klaim belum tersedia di database.",
    );
  }

  return new ServiceError(
    "UNAVAILABLE",
    "Klaim belum dapat disimpan karena kendala database. Silakan coba lagi.",
  );
}

function mapEvidenceError(error: unknown): ServiceError {
  if (isStorageError(error)) {
    if (error.code === "INVALID_FILE") {
      return new ServiceError("VALIDATION", error.message, {
        evidence: error.message,
      });
    }

    if (error.code === "CONFIG") {
      return new ServiceError(
        "UNAVAILABLE",
        "Unggah bukti belum dikonfigurasi di server.",
      );
    }
  }

  return new ServiceError(
    "UNAVAILABLE",
    "Bukti belum dapat diunggah. Silakan coba lagi atau kirim klaim tanpa bukti.",
  );
}

function mapClaimRow(raw: unknown): { id: string; trackingCode: string; createdAt: string } | null {
  if (typeof raw !== "object" || raw === null) return null;

  const row = raw as ClaimRpcRow;
  const id = asString(row.id);
  const trackingCode = asString(row.tracking_code);
  const createdAt = asString(row.created_at);

  if (!id || !trackingCode || !createdAt) return null;

  return { id, trackingCode, createdAt };
}

/**
 * The RPC stores a single contact, so the email is used as the trackable
 * contact. The other form values stay private in `ownership_evidence`, which
 * only staff can read.
 */
function buildOwnershipEvidence(input: PublicClaimInput): string {
  return [
    input.proofDescription.trim(),
    "",
    "--- Detail pengklaim (khusus petugas) ---",
    `NIM / nomor identitas: ${input.studentId.trim() || "-"}`,
    `Fakultas / unit asal: ${input.faculty.trim()}`,
    `Telepon: ${input.phone.trim()}`,
    `Informasi pendukung: ${input.supportingInfo.trim() || "-"}`,
  ].join("\n");
}

/**
 * Creates one pending claim through the anonymous `create_claim` RPC.
 *
 * The RPC locks the item, rejects anything that is not `available`, forces
 * `status = pending`, and relies on the partial unique index to allow only one
 * pending claim per item. The form never sends a status or reviewer id.
 *
 * Evidence is uploaded first because `create_claim` does not accept a file path;
 * after the claim id exists, the metadata row links the object to the claim.
 */
export async function submitPublicClaim(
  input: PublicClaimInput,
): Promise<PublicClaimSubmission> {
  if (!UUID_PATTERN.test(input.itemId)) {
    throw new ServiceError(
      "NOT_FOUND",
      "Barang tidak ditemukan. Muat ulang katalog lalu pilih barang kembali.",
    );
  }

  // Read the public item again so an ineligible item is rejected before any
  // private evidence leaves the browser. create_claim still re-checks under a
  // row lock, which covers a status change between these two calls.
  let item;
  try {
    item = await getPublicCatalogItem(input.itemId);
  } catch (error) {
    logSupabaseError("claim item check", error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Ketersediaan barang belum dapat diperiksa. Silakan coba lagi.",
    );
  }

  if (!item) {
    throw new ServiceError(
      "NOT_FOUND",
      "Barang tidak ditemukan. Muat ulang katalog lalu pilih barang kembali.",
    );
  }

  if (item.status !== "available") {
    throw new ServiceError("CONFLICT", "Barang ini tidak menerima klaim baru.");
  }

  let evidence: PendingClaimEvidence | null = null;

  if (input.evidence) {
    try {
      evidence = await getStorageService().uploadClaimEvidenceForSubmission(
        input.evidence,
      );
    } catch (error) {
      logSupabaseError("claim evidence upload", error);
      throw mapEvidenceError(error);
    }
  }

  let claimCreated = false;

  try {
    const supabase = createSupabasePublicServerClient();
    const { data, error } = await supabase.rpc("create_claim", {
      p_item_id: input.itemId,
      p_claimant_name: input.claimantName,
      p_claimant_contact: input.email,
      p_ownership_evidence: buildOwnershipEvidence(input),
    });

    if (error) {
      logSupabaseError("claim create", error);
      throw mapClaimError(error);
    }

    const claim = mapClaimRow(Array.isArray(data) ? data[0] : data);

    if (!claim) {
      logSupabaseError(
        "claim create",
        new Error("create_claim returned no claim row"),
      );
      throw new ServiceError(
        "UNAVAILABLE",
        "Database tidak mengonfirmasi klaim yang baru disimpan. Silakan coba lagi.",
      );
    }

    claimCreated = true;

    if (evidence) {
      try {
        await getStorageService().registerClaimEvidence({
          claimId: claim.id,
          ...evidence,
        });
      } catch (metadataError) {
        logSupabaseError("claim evidence metadata", metadataError);
      }
    }

    return {
      id: claim.id,
      trackingCode: claim.trackingCode,
      itemName: item.name,
      createdAt: claim.createdAt,
    };
  } catch (error) {
    if (evidence && !claimCreated) {
      try {
        await getStorageService().deleteStoredObject({
          bucket: evidence.bucketName,
          objectKey: evidence.objectKey,
        });
      } catch (cleanupError) {
        logSupabaseError("claim evidence cleanup", cleanupError);
      }
    }

    if (error instanceof ServiceError) throw error;

    logSupabaseError("claim create", error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Klaim belum dapat dikirim karena kendala teknis. Silakan coba lagi.",
    );
  }
}
