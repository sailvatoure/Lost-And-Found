import {
  maxBytesForPurpose,
  PHOTO_CONTENT_TYPES,
  validateFile,
  type ValidatedFile,
} from "@/services/storage/file-validation";
import {
  buildObjectKey,
  encodeObjectKey,
  isManagedObjectKey,
  managedPrefix,
} from "@/services/storage/object-key";
import { StorageError } from "@/services/storage/storage-error";
import type {
  CopyObjectResult,
  SupabaseStorageClient,
} from "@/services/storage/supabase-client";
import {
  STORAGE_BUCKETS,
  type PendingClaimEvidence,
  type PendingReportPhoto,
  type SignedStorageUrl,
  type StorageBucket,
  type StorageImageUrl,
  type StorageObjectRow,
  type StoragePurpose,
  type StoredUpload,
  type UploadClaimEvidenceInput,
  type UploadFileInput,
  type UploadItemPhotoInput,
  type UploadReportPhotoInput,
} from "@/services/storage/types";

const PUBLIC_ITEM_STATUSES = new Set(["available", "ready_for_pickup"]);
const MAX_SIGNED_URL_SECONDS = 3600;
const METADATA_PAGE_SIZE = 1000;
const OBJECT_PAGE_SIZE = 100;
const PHOTO_EXTENSIONS = ["jpg", "png", "webp"] as const;
const ITEM_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type PhotoExtension = (typeof PHOTO_EXTENSIONS)[number];

function extensionFromKey(key: string): PhotoExtension | null {
  const extension = key.slice(key.lastIndexOf(".") + 1).toLowerCase();
  return (PHOTO_EXTENSIONS as readonly string[]).includes(extension)
    ? (extension as PhotoExtension)
    : null;
}

function contentTypeForExtension(extension: PhotoExtension): string {
  switch (extension) {
    case "jpg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
  }
}


export interface ReconcileInput {
  bucket: StorageBucket;
  prefix: string;
  /** Defaults to false. Nothing is deleted unless apply is true. */
  apply?: boolean;
}

export interface ReconcileResult {
  bucket: StorageBucket;
  prefix: string;
  apply: boolean;
  metadataCount: number;
  objectCount: number;
  missingObjects: StorageObjectRow[];
  orphanObjects: string[];
  deletedOrphanObjects: string[];
  deletedMissingMetadataIds: string[];
}

/**
 * Report photos are private and item photos are public. They must never share a
 * bucket, or an unapproved submission could be served from the public catalogue
 * URL space.
 */
function bucketForPurpose(purpose: StoragePurpose): StorageBucket {
  switch (purpose) {
    case "claim_evidence":
      return STORAGE_BUCKETS.claimEvidence;
    case "item_photo":
      return STORAGE_BUCKETS.itemImages;
    case "report_photo":
      return STORAGE_BUCKETS.reportImages;
  }
}

function normalizeExpiry(expiresIn: number | undefined, fallback: number): number {
  if (expiresIn === undefined || !Number.isFinite(expiresIn)) return fallback;
  return Math.min(
    MAX_SIGNED_URL_SECONDS,
    Math.max(1, Math.floor(expiresIn)),
  );
}

function expiresAtFromNow(seconds: number): string {
  return new Date(Date.now() + seconds * 1000).toISOString();
}

export function createStorageService(client: SupabaseStorageClient) {
  async function assertAdmin(actorId: string | null | undefined): Promise<string> {
    const id = actorId?.trim();
    if (!id) {
      throw new StorageError(
        "UNAUTHORIZED",
        "Sesi admin diperlukan untuk membuka berkas privat.",
      );
    }

    const role = await client.getProfileRole(id);
    if (role !== "admin") {
      throw new StorageError(
        "UNAUTHORIZED",
        "Hanya admin yang dapat membuka berkas privat.",
      );
    }

    return id;
  }

  async function uploadWithOwner(
    input: UploadFileInput & {
      purpose: StoragePurpose;
      reportId?: string | null;
      itemId?: string | null;
      claimId?: string | null;
    },
  ): Promise<StoredUpload> {
    const validated: ValidatedFile = await validateFile({
      bytes: input.bytes,
      purpose: input.purpose,
      declaredType: input.declaredType,
      fileName: input.fileName,
    });

    const key = buildObjectKey(input.purpose, validated.extension);
    const bucket = bucketForPurpose(input.purpose);

    await client.uploadObject({
      bucket,
      key,
      bytes: input.bytes,
      contentType: validated.contentType,
    });

    try {
      const metadata = await client.insertStorageObject({
        report_id: input.reportId ?? null,
        item_id: input.itemId ?? null,
        claim_id: input.claimId ?? null,
        purpose: input.purpose,
        provider: "supabase",
        bucket_name: bucket,
        object_key: key,
        file_size: validated.byteLength,
        content_type: validated.contentType,
        checksum: validated.checksum,
      });

      return {
        metadata,
        objectKey: key,
        bucketName: bucket,
      };
    } catch (metadataError) {
      let cleanupSucceeded = false;
      try {
        await client.deleteObjects(bucket, [key]);
        cleanupSucceeded = true;
      } catch (cleanupError) {
        // The object is now an orphan. Reconcile can remove it later; include
        // the key so the failure is actionable without exposing any secret.
        console.error(
          `[storage] orphaned object after metadata failure: ${bucket}/${key}`,
          cleanupError,
        );
      }

      throw new StorageError(
        "METADATA_FAILED",
        cleanupSucceeded
          ? "Metadata berkas gagal disimpan; berkas unggahan sudah dibersihkan."
          : "Metadata berkas gagal disimpan dan berkas perlu dibersihkan lewat rekonsiliasi.",
        {
          cause: metadataError,
          details: {
            bucket,
            objectKey: key,
            cleanupSucceeded,
            maxBytes: maxBytesForPurpose(input.purpose),
          },
        },
      );
    }
  }

  async function signObject(
    bucket: StorageBucket,
    objectKey: string,
    expiresIn: number,
  ): Promise<SignedStorageUrl> {
    const signed = await client.createSignedUrl({
      bucket,
      key: objectKey,
      expiresIn,
    });

    const signedPath = signed.signedURL;
    const url = signedPath.startsWith("http")
      ? signedPath
      : `${client.baseUrl}/storage/v1${signedPath.startsWith("/") ? "" : "/"}${signedPath}`;

    return {
      url,
      expiresAt: expiresAtFromNow(expiresIn),
      expiresIn,
    };
  }

  async function signMetadata(
    metadata: StorageObjectRow,
    expiresIn: number,
  ): Promise<SignedStorageUrl> {
    return signObject(metadata.bucket_name, metadata.object_key, expiresIn);
  }

  /**
   * Public bucket URLs need no key and no signature. Use them only for objects
   * that are safe to serve to every visitor, i.e. approved item photos.
   */
  function publicUrl(bucket: StorageBucket, objectKey: string): string {
    return `${client.baseUrl}/storage/v1/object/public/${bucket}/${encodeObjectKey(objectKey)}`;
  }

  /**
   * Finds the public copy of an approved item photo.
   *
   * Published item photos use a deterministic key (`items/<itemId>.<ext>`) so
   * the public route can find them even when the live `service_role` has no
   * SELECT grant on `public.items` or `public.storage_objects`. The metadata
   * lookup is tried first because it is cheaper when the grants are applied.
   */
  async function findPublishedItemKey(itemId: string): Promise<string | null> {
    try {
      const metadata = await client.findStorageObject({
        item_id: itemId,
        purpose: "item_photo",
        bucket_name: STORAGE_BUCKETS.itemImages,
      });

      if (
        metadata &&
        isManagedObjectKey(metadata.object_key) &&
        metadata.object_key.startsWith(managedPrefix("item_photo"))
      ) {
        return metadata.object_key;
      }
    } catch {
      // The live service role cannot read storage_objects. The deterministic
      // key check below does not need that grant.
    }

    for (const extension of PHOTO_EXTENSIONS) {
      const key = `items/${itemId}.${extension}`;
      try {
        if (await client.publicObjectExists(STORAGE_BUCKETS.itemImages, key)) {
          return key;
        }
      } catch {
        return null;
      }
    }

    return null;
  }

  async function reconcile(input: ReconcileInput): Promise<ReconcileResult> {
    const apply = input.apply === true;
    const prefix = input.prefix;

    const metadata: StorageObjectRow[] = [];
    for (let offset = 0; ; offset += METADATA_PAGE_SIZE) {
      const page = await client.listStorageObjects({
        bucket: input.bucket,
        prefix,
        limit: METADATA_PAGE_SIZE,
        offset,
      });
      metadata.push(...page);
      if (page.length < METADATA_PAGE_SIZE) break;
    }

    const objectKeys = new Set<string>();
    for (let offset = 0; ; offset += OBJECT_PAGE_SIZE) {
      const page = await client.listObjects({
        bucket: input.bucket,
        prefix,
        limit: OBJECT_PAGE_SIZE,
        offset,
      });

      for (const entry of page) {
        if (!entry.id || !entry.name) continue;
        const key = entry.name.startsWith(prefix)
          ? entry.name
          : `${prefix}${entry.name}`;
        if (isManagedObjectKey(key)) objectKeys.add(key);
      }

      if (page.length < OBJECT_PAGE_SIZE) break;
    }

    const metadataByKey = new Map(
      metadata.map((row) => [row.object_key, row] as const),
    );

    const missingObjects = metadata.filter(
      (row) => !objectKeys.has(row.object_key),
    );
    const orphanObjects = [...objectKeys].filter(
      (key) => !metadataByKey.has(key),
    );

    const deletedOrphanObjects: string[] = [];
    const deletedMissingMetadataIds: string[] = [];

    if (apply && orphanObjects.length > 0) {
      await client.deleteObjects(input.bucket, orphanObjects);
      deletedOrphanObjects.push(...orphanObjects);
    }

    if (apply && missingObjects.length > 0) {
      for (const row of missingObjects) {
        await client.deleteStorageObject(row.id);
        deletedMissingMetadataIds.push(row.id);
      }
    }

    return {
      bucket: input.bucket,
      prefix,
      apply,
      metadataCount: metadata.length,
      objectCount: objectKeys.size,
      missingObjects,
      orphanObjects,
      deletedOrphanObjects,
      deletedMissingMetadataIds,
    };
  }

  async function reconcileAll(
    input: { apply?: boolean } = {},
  ): Promise<ReconcileResult[]> {
    const jobs: Array<{ bucket: StorageBucket; prefix: string }> = [
      {
        bucket: STORAGE_BUCKETS.reportImages,
        prefix: managedPrefix("report_photo"),
      },
      {
        bucket: STORAGE_BUCKETS.itemImages,
        prefix: managedPrefix("item_photo"),
      },
      {
        bucket: STORAGE_BUCKETS.claimEvidence,
        prefix: managedPrefix("claim_evidence"),
      },
    ];

    const results: ReconcileResult[] = [];
    for (const job of jobs) {
      results.push(
        await reconcile({
          bucket: job.bucket,
          prefix: job.prefix,
          apply: input.apply,
        }),
      );
    }

    return results;
  }

  return {
    /**
     * Uploads a report photo before its report exists.
     *
     * The visitor reports are created by the anonymous `create_report` RPC, so
     * the database does not know the report id yet and `storage_objects` cannot
     * be written. The caller passes `objectKey` to that RPC as `photo_path` and
     * then calls `registerReportPhoto()` with the returned report id.
     */
    async uploadReportPhotoForSubmission(
      input: UploadFileInput,
    ): Promise<PendingReportPhoto> {
      const validated = await validateFile({
        bytes: input.bytes,
        declaredType: input.declaredType,
        fileName: input.fileName,
        purpose: "report_photo",
      });

      const bucketName = STORAGE_BUCKETS.reportImages;
      const objectKey = buildObjectKey("report_photo", validated.extension);

      await client.uploadObject({
        bucket: bucketName,
        key: objectKey,
        bytes: input.bytes,
        contentType: validated.contentType,
      });

      return {
        bucketName,
        objectKey,
        contentType: validated.contentType,
        fileSize: validated.byteLength,
        checksum: validated.checksum,
      };
    },

    /** Completes the pending upload once the report id is known. */
    async registerReportPhoto(
      input: PendingReportPhoto & { reportId: string },
    ): Promise<StorageObjectRow> {
      return client.insertStorageObject({
        report_id: input.reportId,
        purpose: "report_photo",
        provider: "supabase",
        bucket_name: input.bucketName,
        object_key: input.objectKey,
        file_size: input.fileSize,
        content_type: input.contentType,
        checksum: input.checksum,
      });
    },

    /**
     * Uploads ownership evidence before the claim row exists. The visitor claim
     * has no id until `create_claim` returns, so the metadata row is completed
     * afterwards with `registerClaimEvidence()`.
     *
     * The public form accepts JPEG, PNG, and WebP only. The storage layer also
     * supports PDFs for staff-managed evidence, so this submission path
     * explicitly rejects other validated types.
     */
    async uploadClaimEvidenceForSubmission(
      input: UploadFileInput,
    ): Promise<PendingClaimEvidence> {
      const validated = await validateFile({
        bytes: input.bytes,
        declaredType: input.declaredType,
        fileName: input.fileName,
        purpose: "claim_evidence",
      });

      if (
        !(PHOTO_CONTENT_TYPES as readonly string[]).includes(
          validated.contentType,
        )
      ) {
        throw new StorageError(
          "INVALID_FILE",
          "Bukti harus berupa JPG, PNG, atau WebP.",
        );
      }

      const bucketName = STORAGE_BUCKETS.claimEvidence;
      const objectKey = buildObjectKey("claim_evidence", validated.extension);

      await client.uploadObject({
        bucket: bucketName,
        key: objectKey,
        bytes: input.bytes,
        contentType: validated.contentType,
      });

      return {
        bucketName,
        objectKey,
        contentType: validated.contentType,
        fileSize: validated.byteLength,
        checksum: validated.checksum,
      };
    },

    /** Completes the pending evidence upload once the claim id is known. */
    async registerClaimEvidence(
      input: PendingClaimEvidence & { claimId: string },
    ): Promise<StorageObjectRow> {
      return client.insertStorageObject({
        claim_id: input.claimId,
        purpose: "claim_evidence",
        provider: "supabase",
        bucket_name: input.bucketName,
        object_key: input.objectKey,
        file_size: input.fileSize,
        content_type: input.contentType,
        checksum: input.checksum,
      });
    },

    async uploadReportPhoto(
      input: UploadReportPhotoInput,
    ): Promise<StoredUpload> {
      return uploadWithOwner({
        bytes: input.bytes,
        declaredType: input.declaredType,
        fileName: input.fileName,
        purpose: "report_photo",
        reportId: input.reportId,
      });
    },

    async uploadItemPhoto(input: UploadItemPhotoInput): Promise<StoredUpload> {
      return uploadWithOwner({
        bytes: input.bytes,
        declaredType: input.declaredType,
        fileName: input.fileName,
        purpose: "item_photo",
        itemId: input.itemId,
      });
    },

    /**
     * Publishes an approved report photo into the public `item-images` bucket.
     *
     * The source object is copied, never moved or deleted. The destination key
     * is deterministic (`items/<itemId>.<ext>`) so the catalogue can resolve it
     * from the item id alone. The copy is verified before it is reported as
     * successful; if anything fails, the private report photo remains the
     * fallback and approval is not rolled back.
     *
     * `public.storage_objects` is updated best-effort. The live project denies
     * the server role write access to that table, and the public object URL does
     * not depend on the metadata row.
     */
    async publishReportPhotoForItem(input: {
      reportPhotoPath: string;
      itemId: string;
    }): Promise<{ objectKey: string; url: string } | null> {
      if (!ITEM_ID_PATTERN.test(input.itemId)) {
        throw new StorageError("UPLOAD_FAILED", "ID barang tidak valid.");
      }

      const sourceKey = input.reportPhotoPath.trim();
      if (
        !isManagedObjectKey(sourceKey) ||
        !sourceKey.startsWith(managedPrefix("report_photo"))
      ) {
        return null;
      }

      const extension = extensionFromKey(sourceKey);
      if (!extension) return null;

      const destinationKey = `items/${input.itemId}.${extension}`;
      let copied: CopyObjectResult = { size: null, contentType: null };

      const alreadyPublished = await client.publicObjectExists(
        STORAGE_BUCKETS.itemImages,
        destinationKey,
      );

      if (!alreadyPublished) {
        copied = await client.copyObject({
          sourceBucket: STORAGE_BUCKETS.reportImages,
          sourceKey,
          destinationBucket: STORAGE_BUCKETS.itemImages,
          destinationKey,
        });

        // A 200 from the copy endpoint is not enough; confirm the public object
        // is readable before the item can point at it.
        const confirmed = await client.publicObjectExists(
          STORAGE_BUCKETS.itemImages,
          destinationKey,
        );

        if (!confirmed) {
          throw new StorageError(
            "UPLOAD_FAILED",
            "Foto barang tidak dapat diverifikasi setelah disalin.",
          );
        }
      }

      try {
        const existing = await client.findStorageObject({
          item_id: input.itemId,
          purpose: "item_photo",
          bucket_name: STORAGE_BUCKETS.itemImages,
        });

        if (!existing) {
          await client.insertStorageObject({
            item_id: input.itemId,
            purpose: "item_photo",
            provider: "supabase",
            bucket_name: STORAGE_BUCKETS.itemImages,
            object_key: destinationKey,
            // Storage reports the real size on a fresh copy. `1` keeps the
            // database check valid when the object already existed.
            file_size: copied.size ?? 1,
            content_type:
              copied.contentType ?? contentTypeForExtension(extension),
            checksum: null,
          });
        }
      } catch (metadataError) {
        // Metadata is optional for serving the public URL. Do not fail the
        // approval or delete the successfully published copy.
        console.warn(
          `[storage] item photo metadata not recorded: ${destinationKey}`,
          metadataError instanceof Error ? metadataError.message : metadataError,
        );
      }

      return {
        objectKey: destinationKey,
        url: publicUrl(STORAGE_BUCKETS.itemImages, destinationKey),
      };
    },

    async uploadClaimEvidence(
      input: UploadClaimEvidenceInput,
    ): Promise<StoredUpload> {
      return uploadWithOwner({
        bytes: input.bytes,
        declaredType: input.declaredType,
        fileName: input.fileName,
        purpose: "claim_evidence",
        claimId: input.claimId,
      });
    },

    /**
     * Report photos are private. The caller must provide a verified Supabase
     * auth user id; the service checks profiles.role = 'admin'.
     *
     * `objectKey` is the authoritative `reports.photo_path`. It is used first so
     * the viewer works even when the `storage_objects` metadata row is missing;
     * the metadata row is only a fallback. The key must stay inside the
     * `reports/` prefix of the private bucket.
     */
    async createReportPhotoUrl(input: {
      reportId: string;
      actorId: string | null | undefined;
      expiresIn?: number;
      objectKey?: string | null;
    }): Promise<SignedStorageUrl> {
      await assertAdmin(input.actorId);
      const expiresIn = normalizeExpiry(input.expiresIn, 300);
      const objectKey = input.objectKey?.trim();

      if (
        objectKey &&
        isManagedObjectKey(objectKey) &&
        objectKey.startsWith(managedPrefix("report_photo"))
      ) {
        return signObject(STORAGE_BUCKETS.reportImages, objectKey, expiresIn);
      }

      const metadata = await client.findStorageObject({
        report_id: input.reportId,
        purpose: "report_photo",
        bucket_name: STORAGE_BUCKETS.reportImages,
      });

      if (!metadata) {
        throw new StorageError("NOT_FOUND", "Foto laporan tidak ditemukan.");
      }

      return signMetadata(metadata, expiresIn);
    },

    /**
     * Signs a report photo after the caller has already verified the admin
     * session.
     *
     * Only the admin report photo API route uses this. That route runs
     * `getAdminActorId()` first, which validates `profiles.role = 'admin'` with
     * the signed-in session, and only then reads `reports.photo_path`.
     *
     * It exists because the storage client talks to Supabase with the
     * server-only secret key, and on the live project `service_role` has no
     * SELECT grant on `public.profiles` and no EXECUTE grant on
     * `public.is_admin`. A second role lookup inside the storage client would
     * therefore fail even for an admin the route already verified.
     *
     * The key is still restricted to the managed `reports/` prefix of the
     * private report bucket, so this can never sign an arbitrary object.
     */
    async signVerifiedAdminReportPhoto(input: {
      objectKey: string;
      expiresIn?: number;
    }): Promise<SignedStorageUrl> {
      const objectKey = input.objectKey?.trim();

      if (
        !objectKey ||
        !isManagedObjectKey(objectKey) ||
        !objectKey.startsWith(managedPrefix("report_photo"))
      ) {
        throw new StorageError("NOT_FOUND", "Foto laporan tidak ditemukan.");
      }

      return signObject(
        STORAGE_BUCKETS.reportImages,
        objectKey,
        normalizeExpiry(input.expiresIn, 60),
      );
    },

    /**
     * Claim evidence is private. The caller must provide a verified Supabase
     * auth user id; the service checks profiles.role = 'admin'.
     */
    async createClaimEvidenceUrl(input: {
      claimId: string;
      actorId: string | null | undefined;
      expiresIn?: number;
    }): Promise<SignedStorageUrl> {
      await assertAdmin(input.actorId);
      const metadata = await client.findStorageObject({
        claim_id: input.claimId,
        purpose: "claim_evidence",
        bucket_name: STORAGE_BUCKETS.claimEvidence,
      });

      if (!metadata) {
        throw new StorageError("NOT_FOUND", "Bukti klaim tidak ditemukan.");
      }

      return signMetadata(metadata, normalizeExpiry(input.expiresIn, 60));
    },

    /**
     * Public catalogue entry point. It returns null for items that are not in a
     * public status, so a stale link cannot reveal a picked-up/archived item.
     *
     * An approved item photo lives in the public `item-images` bucket and is
     * returned as a stable public URL. Before approval, the only photo may be a
     * private report photo; that fallback is signed for five minutes so it
     * never becomes publicly guessable.
     */
    async createItemImageUrl(input: {
      itemId: string;
      expiresIn?: number;
    }): Promise<StorageImageUrl | null> {
      const item = await client.getItemStorageRow(input.itemId);
      if (!item || !PUBLIC_ITEM_STATUSES.has(item.status)) return null;

      const itemPhoto = await client.findStorageObject({
        item_id: input.itemId,
        purpose: "item_photo",
        bucket_name: STORAGE_BUCKETS.itemImages,
      });

      if (itemPhoto) {
        return {
          url: publicUrl(itemPhoto.bucket_name, itemPhoto.object_key),
          visibility: "public",
          expiresAt: null,
          expiresIn: null,
        };
      }

      // Phase 8A copies reports.photo_path into items.photo_path at approval, so
      // an approved item may still point at the private report photo. Sign it;
      // never copy it into the public bucket automatically.
      let reportPhoto: StorageObjectRow | null = null;

      if (item.report_id) {
        reportPhoto = await client.findStorageObject({
          report_id: item.report_id,
          purpose: "report_photo",
          bucket_name: STORAGE_BUCKETS.reportImages,
        });
      }

      if (!reportPhoto && item.photo_path) {
        reportPhoto = await client.findStorageObject({
          object_key: item.photo_path,
          bucket_name: STORAGE_BUCKETS.reportImages,
        });
      }

      if (!reportPhoto) return null;

      const signed = await signMetadata(
        reportPhoto,
        normalizeExpiry(input.expiresIn, 300),
      );

      return {
        url: signed.url,
        visibility: "signed",
        expiresAt: signed.expiresAt,
        expiresIn: signed.expiresIn,
      };
    },

    /**
     * Resolves the image for a catalogue item whose public status the caller
     * has already verified.
     *
     * Published photos are found by their deterministic item key and served
     * from the public bucket with no signature. The legacy path (reading
     * `items.photo_path` / `storage_objects`) is attempted only as a fallback
     * for deployments where the server role has the metadata grants; the live
     * project denies them, so failures are swallowed and the caller gets `null`.
     */
    async resolvePublicItemImage(input: {
      itemId: string;
      expiresIn?: number;
    }): Promise<StorageImageUrl | null> {
      if (!ITEM_ID_PATTERN.test(input.itemId)) return null;

      const publishedKey = await findPublishedItemKey(input.itemId);
      if (publishedKey) {
        return {
          url: publicUrl(STORAGE_BUCKETS.itemImages, publishedKey),
          visibility: "public",
          expiresAt: null,
          expiresIn: null,
        };
      }

      try {
        const item = await client.getItemStorageRow(input.itemId);
        if (!item || !PUBLIC_ITEM_STATUSES.has(item.status)) return null;

        const key = item.photo_path?.trim();
        if (key && isManagedObjectKey(key)) {
          if (key.startsWith(managedPrefix("item_photo"))) {
            return {
              url: publicUrl(STORAGE_BUCKETS.itemImages, key),
              visibility: "public",
              expiresAt: null,
              expiresIn: null,
            };
          }

          if (key.startsWith(managedPrefix("report_photo"))) {
            const signed = await signObject(
              STORAGE_BUCKETS.reportImages,
              key,
              normalizeExpiry(input.expiresIn, 300),
            );

            return {
              url: signed.url,
              visibility: "signed",
              expiresAt: signed.expiresAt,
              expiresIn: signed.expiresIn,
            };
          }
        }

        if (!item.report_id) return null;

        const reportPhoto = await client.findStorageObject({
          report_id: item.report_id,
          purpose: "report_photo",
          bucket_name: STORAGE_BUCKETS.reportImages,
        });

        if (!reportPhoto) return null;

        const signed = await signMetadata(
          reportPhoto,
          normalizeExpiry(input.expiresIn, 300),
        );

        return {
          url: signed.url,
          visibility: "signed",
          expiresAt: signed.expiresAt,
          expiresIn: signed.expiresIn,
        };
      } catch {
        // The live service role cannot read public.items or
        // public.storage_objects. The deterministic public key above is the
        // supported path until the grants are applied.
        return null;
      }
    },

    /**
     * Removes the object first, then the metadata row. If metadata deletion
     * fails, reconcile will report the leftover row; the object is already gone.
     */
    async deleteStoredObject(input: {
      bucket: StorageBucket;
      objectKey: string;
      metadataId?: string | null;
    }): Promise<void> {
      await client.deleteObjects(input.bucket, [input.objectKey]);

      if (input.metadataId) {
        await client.deleteStorageObject(input.metadataId);
      }
    },

    reconcile,
    reconcileAll,
  };
}

export type StorageService = ReturnType<typeof createStorageService>;
