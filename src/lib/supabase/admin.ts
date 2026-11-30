import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { getSupabasePublicConfig } from "@/lib/supabase/config";
import { SupabaseConfigError } from "@/lib/supabase/errors";

/**
 * Privileged server-only configuration.
 *
 * `SUPABASE_SECRET_KEY` bypasses Row Level Security. It must never be imported
 * into a Client Component, exposed through `NEXT_PUBLIC_*`, returned from an
 * API route, or logged. Use the normal server client for anything that can be
 * authorized by the visitor's session.
 */
export function getSupabaseSecretKey(): string {
  const key =
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!key) {
    throw new SupabaseConfigError(
      "SUPABASE_SECRET_KEY belum diisi.",
      "SUPABASE_SECRET_KEY",
    );
  }

  if (/\s/.test(key) || key.length < 20) {
    throw new SupabaseConfigError(
      "SUPABASE_SECRET_KEY tidak valid.",
      "SUPABASE_SECRET_KEY",
    );
  }

  if (key.startsWith("sb_publishable_")) {
    throw new SupabaseConfigError(
      "SUPABASE_SECRET_KEY berisi publishable key. Gunakan secret key untuk operasi server.",
      "SUPABASE_SECRET_KEY",
    );
  }

  return key;
}

export function isSupabaseAdminConfigured(): boolean {
  try {
    getSupabasePublicConfig();
    getSupabaseSecretKey();
    return true;
  } catch {
    return false;
  }
}

let cached: { signature: string; client: SupabaseClient } | null = null;

/**
 * Server-only privileged client. It has no user session and no token refresh;
 * it is intended for trusted server jobs and admin-guarded operations.
 *
 * Import only from modules that already import `server-only`.
 */
export function createSupabaseAdminClient(): SupabaseClient {
  const { url } = getSupabasePublicConfig();
  const secretKey = getSupabaseSecretKey();
  const signature = `${url}:${secretKey}`;

  if (cached?.signature === signature) {
    return cached.client;
  }

  const client = createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });

  cached = { signature, client };
  return client;
}
