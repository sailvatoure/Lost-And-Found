"use server";

import {
  formatFileSize,
  isAcceptedPhotoType,
  isEmail,
  isPhone,
  MAX_PHOTO_BYTES,
  normalizeContact,
} from "@/lib/validation";
import { isServiceError } from "@/services/errors";
import { submitPublicClaim } from "@/services/supabase/public-claim";
import type { UploadFileInput } from "@/services/storage/types";
import type { ClaimFormState } from "@/types";

function readText(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function readEvidence(formData: FormData): File | null {
  const value = formData.get("evidence");
  return value instanceof File && value.size > 0 ? value : null;
}

export async function submitClaimAction(
  itemId: string,
  _previousState: ClaimFormState,
  formData: FormData,
): Promise<ClaimFormState> {
  const fieldErrors: Record<string, string> = {};

  const values = {
    claimantName: readText(formData, "claimantName"),
    studentId: readText(formData, "studentId"),
    faculty: readText(formData, "faculty"),
    email: normalizeContact(readText(formData, "email")),
    phone: readText(formData, "phone").trim(),
    proofDescription: readText(formData, "proofDescription"),
    supportingInfo: readText(formData, "supportingInfo"),
  };

  if (values.claimantName.length < 3) {
    fieldErrors.claimantName = "Nama lengkap minimal 3 karakter.";
  }
  if (!values.faculty) {
    fieldErrors.faculty = "Isi fakultas atau unit asal.";
  }
  if (!isEmail(values.email)) {
    fieldErrors.email = "Masukkan alamat email yang valid.";
  }
  if (!isPhone(values.phone)) {
    fieldErrors.phone = "Masukkan nomor telepon yang valid (8–15 digit).";
  }
  if (values.proofDescription.length < 20) {
    fieldErrors.proofDescription =
      "Jelaskan ciri khusus barang minimal 20 karakter agar dapat diverifikasi.";
  }

  const evidence = readEvidence(formData);
  let evidenceUpload: UploadFileInput | null = null;

  if (evidence) {
    if (!isAcceptedPhotoType(evidence.type, evidence.name)) {
      fieldErrors.evidence = "Format bukti harus JPG, PNG, atau WebP.";
    } else if (evidence.size > MAX_PHOTO_BYTES) {
      fieldErrors.evidence = `Ukuran bukti maksimal 5 MB. Berkas Anda ${formatFileSize(evidence.size)}.`;
    } else {
      evidenceUpload = {
        bytes: new Uint8Array(await evidence.arrayBuffer()),
        declaredType: evidence.type,
        fileName: evidence.name,
      };
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      status: "error",
      message: "Periksa kembali data klaim yang Anda isi.",
      fieldErrors,
    };
  }

  try {
    const claim = await submitPublicClaim({
      itemId,
      ...values,
      evidence: evidenceUpload,
    });

    return {
      status: "success",
      message: "Klaim berhasil dikirim dan menunggu peninjauan petugas.",
      submission: {
        trackingCode: claim.trackingCode,
        itemName: claim.itemName,
        createdAt: claim.createdAt,
      },
    };
  } catch (error) {
    if (isServiceError(error)) {
      return {
        status: "error",
        message: error.message,
        fieldErrors: error.details,
      };
    }

    return {
      status: "error",
      message:
        "Klaim belum dapat dikirim karena kendala teknis. Silakan coba lagi.",
    };
  }
}
