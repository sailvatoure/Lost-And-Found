import { StorageError } from "@/services/storage/storage-error";
import type { StoragePurpose } from "@/services/storage/types";

/**
 * Hard cap for every image. The public forms enforce the same 5 MiB limit
 * (`src/lib/validation.ts`); this is the storage-service limit and matches the
 * `storage_objects.file_size` ceiling.
 */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** Claim evidence may be a PDF, so it uses the storage_objects ceiling. */
export const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;

export const PHOTO_CONTENT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const EVIDENCE_CONTENT_TYPES = [
  ...PHOTO_CONTENT_TYPES,
  "application/pdf",
] as const;

export type PhotoContentType = (typeof PHOTO_CONTENT_TYPES)[number];
export type EvidenceContentType = (typeof EVIDENCE_CONTENT_TYPES)[number];
export type DetectedContentType = PhotoContentType | "application/pdf";

export interface DetectedFile {
  contentType: DetectedContentType;
  extension: "jpg" | "png" | "webp" | "pdf";
}

export interface ValidatedFile extends DetectedFile {
  byteLength: number;
  checksum: string;
}

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((value, index) => bytes[index] === value);
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  if (bytes.length < start + length) return "";
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

/**
 * Detects the file type from its bytes, never from the browser-supplied MIME
 * type or filename. Returns null for formats the project does not accept.
 */
export function detectFileType(bytes: Uint8Array): DetectedFile | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return { contentType: "image/jpeg", extension: "jpg" };
  }

  if (
    startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  ) {
    return { contentType: "image/png", extension: "png" };
  }

  if (
    bytes.length >= 12 &&
    ascii(bytes, 0, 4) === "RIFF" &&
    ascii(bytes, 8, 4) === "WEBP"
  ) {
    return { contentType: "image/webp", extension: "webp" };
  }

  if (ascii(bytes, 0, 5) === "%PDF-") {
    return { contentType: "application/pdf", extension: "pdf" };
  }

  return null;
}

function allowedTypesForPurpose(purpose: StoragePurpose): readonly string[] {
  return purpose === "claim_evidence"
    ? EVIDENCE_CONTENT_TYPES
    : PHOTO_CONTENT_TYPES;
}

export function maxBytesForPurpose(purpose: StoragePurpose): number {
  return purpose === "claim_evidence" ? MAX_EVIDENCE_BYTES : MAX_PHOTO_BYTES;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export interface ValidateFileInput {
  bytes: Uint8Array;
  purpose: StoragePurpose;
  /** Browser-provided MIME type. Empty values are tolerated. */
  declaredType?: string | null;
  fileName?: string | null;
}

/**
 * Validates the real bytes, the declared MIME type, the purpose-specific size
 * cap and the accepted formats. It also returns a SHA-256 checksum for the
 * public.storage_objects row.
 */
export async function validateFile(
  input: ValidateFileInput,
): Promise<ValidatedFile> {
  const { bytes, purpose } = input;
  const maxBytes = maxBytesForPurpose(purpose);

  if (bytes.byteLength === 0) {
    throw new StorageError("INVALID_FILE", "Berkas kosong tidak dapat diunggah.");
  }

  if (bytes.byteLength > maxBytes) {
    throw new StorageError(
      "INVALID_FILE",
      purpose === "claim_evidence"
        ? "Ukuran bukti maksimal 5 MB."
        : "Ukuran foto maksimal 5 MB.",
      { details: { byteLength: bytes.byteLength, maxBytes } },
    );
  }

  const detected = detectFileType(bytes);
  if (!detected) {
    throw new StorageError(
      "INVALID_FILE",
      "Format berkas tidak dikenali. Gunakan JPG, PNG, WebP, atau PDF.",
    );
  }

  if (!allowedTypesForPurpose(purpose).includes(detected.contentType)) {
    throw new StorageError(
      "INVALID_FILE",
      purpose === "claim_evidence"
        ? "Bukti harus berupa JPG, PNG, WebP, atau PDF."
        : "Foto harus berupa JPG, PNG, atau WebP.",
    );
  }

  const declaredType = input.declaredType?.trim().toLowerCase();
  if (declaredType && declaredType !== detected.contentType) {
    throw new StorageError(
      "INVALID_FILE",
      "Tipe berkas tidak cocok dengan isinya. Pilih berkas lain.",
      {
        details: {
          declaredType,
          detectedType: detected.contentType,
        },
      },
    );
  }

  return {
    ...detected,
    byteLength: bytes.byteLength,
    checksum: await sha256Hex(bytes),
  };
}
