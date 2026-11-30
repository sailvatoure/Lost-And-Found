import { createBrowserClient } from "@supabase/ssr";

import { getSupabasePublicConfig } from "@/lib/supabase/config";

let browserClient: ReturnType<typeof createBrowserClient> | null = null;

/**
 * Browser Supabase client.
 *
 * Import this only from Client Components (`"use client"`). It uses the public
 * URL and publishable key, so it can never bypass Row Level Security. The
 * service-role key lives in `src/lib/supabase/admin.ts`, which is server-only.
 *
 * The client is cached because `createBrowserClient` already manages a single
 * auth state and cookie store per browser tab.
 */
export function createBrowserSupabaseClient() {
  if (browserClient) return browserClient;

  const { url, publishableKey } = getSupabasePublicConfig();
  browserClient = createBrowserClient(url, publishableKey);
  return browserClient;
}
