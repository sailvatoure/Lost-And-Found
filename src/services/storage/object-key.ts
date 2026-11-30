import { StorageError } from "@/services/storage/storage-error";
import type { StoragePurpose } from "@/services/storage/types";

const PURPOSE_PREFIX: Record<StoragePurpose, string> = {
  report_photo: "reports",
  item_photo: "items",
  claim_evidence: "claims",
};

const OBJECT_KEY_PATTERN =
  /^(reports|items|claims)\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp|pdf)$/i;

/**
 * Generates a bucket-relative key with a UUID filename. The original filename
 * is never used, so user input cannot introduce path traversal or unsafe
 * characters.
 */
export function buildObjectKey(
  purpose: StoragePurpose,
  extension: "jpg" | "png" | "webp" | "pdf",
): string {
  const key = `${PURPOSE_PREFIX[purpose]}/${globalThis.crypto.randomUUID()}.${extension}`;

  if (!OBJECT_KEY_PATTERN.test(key) || key.length > 512) {
    throw new StorageError("UPLOAD_FAILED", "Gagal membuat nama berkas.");
  }

  return key;
}

export function isManagedObjectKey(key: string): boolean {
  return OBJECT_KEY_PATTERN.test(key);
}

export function managedPrefix(purpose: StoragePurpose): string {
  return `${PURPOSE_PREFIX[purpose]}/`;
}

/**
 * Encodes each path segment for the Storage REST API while preserving the
 * slash separators.
 */
export function encodeObjectKey(key: string): string {
  return key.split("/").map(encodeURIComponent).join("/");
}
