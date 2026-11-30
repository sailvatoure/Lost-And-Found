import { StorageError } from "@/services/storage/storage-error";
import type {
  StorageBucket,
  StorageObjectRow,
  StoragePurpose,
} from "@/services/storage/types";
import { encodeObjectKey } from "@/services/storage/object-key";

export interface SupabaseStorageConfig {
  url: string;
  /**
   * Service-role or secret key. Must only be read from a server-only module.
   * Never pass this to a client component or expose it with NEXT_PUBLIC_.
   */
  secretKey: string;
  fetchImpl?: typeof fetch;
}

export interface StorageObjectListEntry {
  name: string;
  id: string | null;
  updated_at?: string;
  metadata?: Record<string, unknown> | null;
}

export interface SignedUrlResponse {
  signedURL: string;
}

export interface CopyObjectResult {
  /** Size reported by Storage, when the copy response includes it. */
  size: number | null;
  /** MIME type reported by Storage, when the copy response includes it. */
  contentType: string | null;
}

export interface ProfileRoleRow {
  role: string;
}

export interface ItemStorageRow {
  status: string;
  photo_path: string | null;
  report_id: string | null;
}

export interface StorageObjectInsert {
  report_id?: string | null;
  item_id?: string | null;
  claim_id?: string | null;
  purpose: StoragePurpose;
  provider?: string;
  bucket_name: StorageBucket;
  object_key: string;
  file_size: number;
  content_type: string;
  checksum?: string | null;
}

export interface StorageObjectFilter {
  id?: string;
  report_id?: string;
  item_id?: string;
  claim_id?: string;
  bucket_name?: StorageBucket;
  purpose?: StoragePurpose;
  object_key?: string;
}

export interface ListStorageObjectsInput {
  bucket: StorageBucket;
  prefix?: string;
  limit: number;
  offset: number;
}

function normalizeBaseUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, "");

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new StorageError("CONFIG", "SUPABASE_URL tidak valid.");
  }

  const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);
  if (parsed.protocol !== "https:" && !localHosts.has(parsed.hostname)) {
    throw new StorageError(
      "CONFIG",
      "SUPABASE_URL harus memakai HTTPS (HTTP hanya untuk localhost).",
    );
  }

  if (parsed.username || parsed.password) {
    throw new StorageError("CONFIG", "SUPABASE_URL tidak boleh memuat kredensial.");
  }

  return trimmed;
}

function truncate(value: string, max = 400): string {
  const compact = value.replace(/\s+/g, " ").trim();
  return compact.length > max ? `${compact.slice(0, max)}...` : compact;
}

export function createSupabaseStorageClient(config: SupabaseStorageConfig) {
  const baseUrl = normalizeBaseUrl(config.url);
  const storageUrl = `${baseUrl}/storage/v1`;
  const restUrl = `${baseUrl}/rest/v1`;
  const secretKey = config.secretKey.trim();
  const fetchImpl = config.fetchImpl ?? fetch;

  if (!secretKey) {
    throw new StorageError("CONFIG", "Kunci rahasia Supabase belum diisi.");
  }

  function authHeaders(extra?: Record<string, string>): Record<string, string> {
    return {
      apikey: secretKey,
      Authorization: `Bearer ${secretKey}`,
      ...extra,
    };
  }

  async function request(
    operation: string,
    code: "UPLOAD_FAILED" | "METADATA_FAILED" | "SIGN_FAILED" | "DELETE_FAILED" | "RECONCILE_FAILED",
    url: string,
    init: RequestInit,
  ): Promise<string> {
    let response: Response;
    try {
      response = await fetchImpl(url, init);
    } catch (error) {
      throw new StorageError(code, `${operation} gagal: koneksi ke Supabase.`, {
        cause: error,
      });
    }

    const body = await response.text();

    if (!response.ok) {
      throw new StorageError(code, `${operation} gagal (HTTP ${response.status}).`, {
        details: {
          status: response.status,
          body: truncate(body),
        },
      });
    }

    return body;
  }

  async function requestJson<T>(
    operation: string,
    code: "UPLOAD_FAILED" | "METADATA_FAILED" | "SIGN_FAILED" | "DELETE_FAILED" | "RECONCILE_FAILED",
    url: string,
    init: RequestInit,
  ): Promise<T> {
    const body = await request(operation, code, url, init);
    if (!body) return undefined as T;

    try {
      return JSON.parse(body) as T;
    } catch (error) {
      throw new StorageError(code, `${operation} mengembalikan respons tidak valid.`, {
        cause: error,
      });
    }
  }

  return {
    baseUrl,

    async uploadObject(input: {
      bucket: StorageBucket;
      key: string;
      bytes: Uint8Array;
      contentType: string;
    }): Promise<void> {
      const payload = new Uint8Array(input.bytes);
      await request(
        "Unggah berkas",
        "UPLOAD_FAILED",
        `${storageUrl}/object/${input.bucket}/${encodeObjectKey(input.key)}`,
        {
          method: "POST",
          headers: authHeaders({
            "Content-Type": input.contentType,
            "cache-control": "max-age=3600",
            "x-upsert": "false",
          }),
          body: payload.buffer,
        },
      );
    },

    async deleteObjects(bucket: StorageBucket, keys: string[]): Promise<void> {
      if (keys.length === 0) return;

      await request(
        "Hapus berkas",
        "DELETE_FAILED",
        `${storageUrl}/object/${bucket}`,
        {
          method: "DELETE",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ prefixes: keys }),
        },
      );
    },

    /**
     * Copies an object between buckets without downloading it to the app.
     *
     * Used only to publish an approved report photo from the private
     * `report-images` bucket into the public `item-images` bucket. The source
     * object is never deleted.
     */
    async copyObject(input: {
      sourceBucket: StorageBucket;
      sourceKey: string;
      destinationBucket: StorageBucket;
      destinationKey: string;
    }): Promise<CopyObjectResult> {
      const result = await requestJson<{
        metadata?: { size?: unknown; mimetype?: unknown } | null;
      } | null>(
        "Salin berkas",
        "UPLOAD_FAILED",
        `${storageUrl}/object/copy`,
        {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            bucketId: input.sourceBucket,
            sourceKey: input.sourceKey,
            destinationBucket: input.destinationBucket,
            destinationKey: input.destinationKey,
          }),
        },
      );

      return {
        size:
          typeof result?.metadata?.size === "number"
            ? result.metadata.size
            : null,
        contentType:
          typeof result?.metadata?.mimetype === "string"
            ? result.metadata.mimetype
            : null,
      };
    },

    /**
     * Checks a public bucket object without authenticating. `item-images` is
     * public, so the catalogue route can probe the deterministic item key even
     * when the live project denies the server role access to `public.items`.
     */
    async publicObjectExists(
      bucket: StorageBucket,
      key: string,
    ): Promise<boolean> {
      let response: Response;
      try {
        response = await fetchImpl(
          `${storageUrl}/object/public/${bucket}/${encodeObjectKey(key)}`,
          { method: "HEAD" },
        );
      } catch (error) {
        throw new StorageError(
          "UPLOAD_FAILED",
          "Periksa berkas publik gagal: koneksi ke Supabase.",
          { cause: error },
        );
      }

      return response.ok;
    },

    async listObjects(input: {
      bucket: StorageBucket;
      prefix: string;
      limit: number;
      offset: number;
    }): Promise<StorageObjectListEntry[]> {
      const rows = await requestJson<StorageObjectListEntry[]>(
        "Daftar berkas",
        "RECONCILE_FAILED",
        `${storageUrl}/object/list/${input.bucket}`,
        {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            prefix: input.prefix,
            limit: input.limit,
            offset: input.offset,
            sortBy: { column: "name", order: "asc" },
          }),
        },
      );

      return Array.isArray(rows) ? rows : [];
    },

    async createSignedUrl(input: {
      bucket: StorageBucket;
      key: string;
      expiresIn: number;
    }): Promise<SignedUrlResponse> {
      const result = await requestJson<SignedUrlResponse>(
        "Buat signed URL",
        "SIGN_FAILED",
        `${storageUrl}/object/sign/${input.bucket}/${encodeObjectKey(input.key)}`,
        {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ expiresIn: input.expiresIn }),
        },
      );

      if (!result?.signedURL) {
        throw new StorageError("SIGN_FAILED", "Supabase tidak mengembalikan signed URL.");
      }

      return result;
    },

    async insertStorageObject(
      input: StorageObjectInsert,
    ): Promise<StorageObjectRow> {
      const rows = await requestJson<StorageObjectRow[]>(
        "Simpan metadata berkas",
        "METADATA_FAILED",
        `${restUrl}/storage_objects`,
        {
          method: "POST",
          headers: authHeaders({
            "Content-Type": "application/json",
            Prefer: "return=representation",
          }),
          body: JSON.stringify(input),
        },
      );

      const row = Array.isArray(rows) ? rows[0] : undefined;
      if (!row) {
        throw new StorageError(
          "METADATA_FAILED",
          "Metadata berkas tidak tersimpan.",
        );
      }

      return row;
    },

    async findStorageObject(
      filter: StorageObjectFilter,
    ): Promise<StorageObjectRow | null> {
      const params = new URLSearchParams({
        select: "*",
        order: "created_at.desc",
        limit: "1",
      });
      for (const [key, value] of Object.entries(filter)) {
        if (value !== undefined) params.set(key, `eq.${value}`);
      }

      const rows = await requestJson<StorageObjectRow[]>(
        "Baca metadata berkas",
        "METADATA_FAILED",
        `${restUrl}/storage_objects?${params.toString()}`,
        { method: "GET", headers: authHeaders() },
      );

      return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    },

    async listStorageObjects(
      input: ListStorageObjectsInput,
    ): Promise<StorageObjectRow[]> {
      const params = new URLSearchParams({
        select: "*",
        bucket_name: `eq.${input.bucket}`,
        order: "created_at.asc",
        limit: String(input.limit),
        offset: String(input.offset),
      });

      if (input.prefix) {
        params.set("object_key", `like.${input.prefix}*`);
      }

      const rows = await requestJson<StorageObjectRow[]>(
        "Daftar metadata berkas",
        "RECONCILE_FAILED",
        `${restUrl}/storage_objects?${params.toString()}`,
        { method: "GET", headers: authHeaders() },
      );

      return Array.isArray(rows) ? rows : [];
    },

    async deleteStorageObject(id: string): Promise<void> {
      await request(
        "Hapus metadata berkas",
        "DELETE_FAILED",
        `${restUrl}/storage_objects?id=eq.${encodeURIComponent(id)}`,
        {
          method: "DELETE",
          headers: authHeaders({ Prefer: "return=minimal" }),
        },
      );
    },

    async getProfileRole(userId: string): Promise<string | null> {
      const params = new URLSearchParams({
        select: "role",
        id: `eq.${userId}`,
        limit: "1",
      });

      try {
        const rows = await requestJson<ProfileRoleRow[]>(
          "Baca peran pengguna",
          "METADATA_FAILED",
          `${restUrl}/profiles?${params.toString()}`,
          { method: "GET", headers: authHeaders() },
        );

        return Array.isArray(rows) && rows.length > 0 ? rows[0].role : null;
      } catch (tableError) {
        // service_role may not have SELECT on public.profiles. When the
        // deployment also grants EXECUTE on public.is_admin, this fallback
        // gives the same answer without the table grant. If both are denied,
        // the table error is surfaced so callers fail closed.
        try {
          const isAdmin = await requestJson<boolean>(
            "Baca peran pengguna",
            "METADATA_FAILED",
            `${restUrl}/rpc/is_admin`,
            {
              method: "POST",
              headers: authHeaders({ "Content-Type": "application/json" }),
              body: JSON.stringify({ p_user_id: userId }),
            },
          );

          return isAdmin === true ? "admin" : "visitor";
        } catch {
          throw tableError;
        }
      }
    },

    async getItemStorageRow(itemId: string): Promise<ItemStorageRow | null> {
      const params = new URLSearchParams({
        select: "status,photo_path,report_id",
        id: `eq.${itemId}`,
        limit: "1",
      });

      const rows = await requestJson<ItemStorageRow[]>(
        "Baca barang",
        "METADATA_FAILED",
        `${restUrl}/items?${params.toString()}`,
        { method: "GET", headers: authHeaders() },
      );

      return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    },
  };
}

export type SupabaseStorageClient = ReturnType<
  typeof createSupabaseStorageClient
>;
