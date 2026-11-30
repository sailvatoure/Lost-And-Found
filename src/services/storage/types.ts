export const STORAGE_BUCKETS = {
  /** Public bucket. Only approved catalogue photos may be placed here. */
  itemImages: "item-images",
  /** Private bucket. Unapproved report photos must never be public. */
  reportImages: "report-images",
  /** Private bucket. Ownership evidence is admin-only. */
  claimEvidence: "claim-evidence",
} as const;

export type StorageBucket =
  (typeof STORAGE_BUCKETS)[keyof typeof STORAGE_BUCKETS];

export type StoragePurpose = "report_photo" | "item_photo" | "claim_evidence";

export interface StorageObjectRow {
  id: string;
  report_id: string | null;
  item_id: string | null;
  claim_id: string | null;
  purpose: StoragePurpose;
  provider: string;
  bucket_name: StorageBucket;
  object_key: string;
  file_size: number;
  content_type: string;
  checksum: string | null;
  created_at: string;
}

export interface SignedStorageUrl {
  url: string;
  expiresAt: string;
  expiresIn: number;
}

/**
 * A catalogue image URL. `item-images` is a public bucket, so its URLs do not
 * expire; private report photos fall back to a short-lived signed URL and the
 * caller can see that from `visibility`.
 */
export interface StorageImageUrl {
  url: string;
  visibility: "public" | "signed";
  /** Null for public bucket URLs. */
  expiresAt: string | null;
  /** Null for public bucket URLs. */
  expiresIn: number | null;
}

export interface StoredUpload {
  metadata: StorageObjectRow;
  /** Bucket-relative key, suitable for reports.photo_path/items.photo_path. */
  objectKey: string;
  bucketName: StorageBucket;
}

export interface UploadFileInput {
  bytes: Uint8Array;
  declaredType?: string | null;
  fileName?: string | null;
}

/**
 * A file that has been validated and uploaded but cannot have its metadata row
 * yet: `public.storage_objects.report_id`/`claim_id` references an owner row
 * that does not exist until the anonymous RPC returns.
 */
export interface PendingUpload {
  bucketName: StorageBucket;
  objectKey: string;
  contentType: string;
  fileSize: number;
  checksum: string;
}

/** Kept as a descriptive alias for the report flow. */
export type PendingReportPhoto = PendingUpload;

/** Kept as a descriptive alias for the claim flow. */
export type PendingClaimEvidence = PendingUpload;

export interface UploadReportPhotoInput extends UploadFileInput {
  reportId: string;
}

export interface UploadItemPhotoInput extends UploadFileInput {
  itemId: string;
}

export interface UploadClaimEvidenceInput extends UploadFileInput {
  claimId: string;
}

export type UploadOwner =
  | { purpose: "report_photo"; reportId: string }
  | { purpose: "item_photo"; itemId: string }
  | { purpose: "claim_evidence"; claimId: string };
