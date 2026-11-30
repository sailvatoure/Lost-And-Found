import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { getSupabasePublicConfig } from "@/lib/supabase/config";

/**
 * Anonymous, request-independent Supabase client for public server-rendered
 * data such as the catalogue.
 *
 * It uses only the publishable key and never attaches the visitor's auth
 * cookies. Every query therefore runs as the `anon` role, exactly like an
 * unauthenticated visitor, and Row Level Security decides what is visible.
 *
 * The service-role key is never imported here. Do not use this client for
 * admin reads or actions that need the signed-in user's identity; use
 * `createSupabaseServerClient()` for those.
 */
export function createSupabasePublicServerClient(): SupabaseClient {
  const { url, publishableKey } = getSupabasePublicConfig();

  return createClient(url, publishableKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}
