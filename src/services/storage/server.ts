import "server-only";

import {
  getSupabasePublicConfig,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import {
  getSupabaseSecretKey,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { StorageError } from "@/services/storage/storage-error";
import { createStorageService, type StorageService } from "@/services/storage/storage-service";
import { createSupabaseStorageClient } from "@/services/storage/supabase-client";

interface ResolvedStorageConfig {
  url: string;
  secretKey: string;
}

function resolveConfig(): ResolvedStorageConfig {
  try {
    const { url } = getSupabasePublicConfig();
    return { url, secretKey: getSupabaseSecretKey() };
  } catch (error) {
    throw new StorageError(
      "CONFIG",
      "Supabase Storage belum dikonfigurasi. Isi NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SECRET_KEY di lingkungan server.",
      { cause: error },
    );
  }
}

export function isStorageConfigured(): boolean {
  return isSupabaseConfigured() && isSupabaseAdminConfigured();
}

let cached: { signature: string; service: StorageService } | null = null;

/**
 * Returns the server-only storage service. The secret key is read here and is
 * never returned to callers, embedded in a response, or exposed to the client.
 */
export function getStorageService(): StorageService {
  const config = resolveConfig();
  const signature = `${config.url}:${config.secretKey}`;

  if (cached?.signature === signature) {
    return cached.service;
  }

  const client = createSupabaseStorageClient({
    url: config.url,
    secretKey: config.secretKey,
  });
  const service = createStorageService(client);
  cached = { signature, service };
  return service;
}
