"use server";

import {
  formatFileSize,
  isAcceptedPhotoType,
  isNotFutureDate,
  isValidContact,
  isValidIsoDate,
  MAX_PHOTO_BYTES,
  normalizeContact,
} from "@/lib/validation";
import { isServiceError } from "@/services/errors";
import { submitPublicReport } from "@/services/supabase/public-report";
import type { UploadFileInput } from "@/services/storage/types";
import {
  FINDER_TYPES,
  ITEM_CATEGORIES,
  LIBRARY_LOCATIONS,
  type FinderType,
  type ItemCategory,
  type LibraryLocation,
  type ReportFormState,
  type ReportValues,
} from "@/types";

function readText(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function readPhoto(formData: FormData): File | null {
  const value = formData.get("photo");
  return value instanceof File && value.size > 0 ? value : null;
}

export async function submitReportAction(
  _previousState: ReportFormState,
  formData: FormData,
): Promise<ReportFormState> {
  const fieldErrors: Record<string, string> = {};

  const values: ReportValues = {
    finderName: readText(formData, "finderName"),
    finderContact: normalizeContact(readText(formData, "finderContact")),
    finderType: readText(formData, "finderType") as FinderType,
    itemName: readText(formData, "itemName"),
    category: readText(formData, "category") as ItemCategory,
    dateFound: readText(formData, "dateFound"),
    locationFound: readText(formData, "locationFound") as LibraryLocation,
    description: readText(formData, "description"),
    privateDescription: readText(formData, "privateDescription"),
  };

  if (values.finderName.length < 3) {
    fieldErrors.finderName = "Nama lengkap minimal 3 karakter.";
  }
  if (!isValidContact(values.finderContact)) {
    fieldErrors.finderContact =
      "Masukkan email valid atau nomor telepon 8–15 digit.";
  }
  if (!(FINDER_TYPES as readonly string[]).includes(values.finderType)) {
    fieldErrors.finderType = "Pilih peran Anda.";
  }
  if (values.itemName.length < 3) {
    fieldErrors.itemName = "Nama barang minimal 3 karakter.";
  }
  if (!(ITEM_CATEGORIES as readonly string[]).includes(values.category)) {
    fieldErrors.category = "Pilih kategori barang.";
  }
  if (!isValidIsoDate(values.dateFound)) {
    fieldErrors.dateFound = "Masukkan tanggal penemuan yang valid.";
  } else if (!isNotFutureDate(values.dateFound)) {
    fieldErrors.dateFound = "Tanggal penemuan tidak boleh melewati hari ini.";
  }
  if (!(LIBRARY_LOCATIONS as readonly string[]).includes(values.locationFound)) {
    fieldErrors.locationFound = "Pilih lokasi penemuan di perpustakaan.";
  }
  if (values.description.length < 10) {
    fieldErrors.description = "Deskripsi publik minimal 10 karakter.";
  }
  if (values.privateDescription.length < 10) {
    fieldErrors.privateDescription =
      "Sebutkan ciri khusus minimal 10 karakter agar petugas dapat memverifikasi.";
  }

  const photo = readPhoto(formData);
  let photoUpload: UploadFileInput | null = null;

  if (photo) {
    if (!isAcceptedPhotoType(photo.type, photo.name)) {
      fieldErrors.photo = "Format foto harus JPG, PNG, atau WebP.";
    } else if (photo.size > MAX_PHOTO_BYTES) {
      fieldErrors.photo = `Ukuran foto maksimal 5 MB. Foto Anda ${formatFileSize(photo.size)}.`;
    } else {
      photoUpload = {
        bytes: new Uint8Array(await photo.arrayBuffer()),
        declaredType: photo.type,
        fileName: photo.name,
      };
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      status: "error",
      message: "Periksa kembali data laporan yang Anda isi.",
      fieldErrors,
    };
  }

  try {
    const report = await submitPublicReport({
      ...values,
      photo: photoUpload,
    });

    return {
      status: "success",
      message: "Laporan berhasil dikirim dan menunggu verifikasi petugas.",
      submission: {
        trackingCode: report.trackingCode,
        itemName: report.itemName,
        createdAt: report.createdAt,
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
        "Laporan belum dapat dikirim karena kendala teknis. Silakan coba lagi.",
    };
  }
}
