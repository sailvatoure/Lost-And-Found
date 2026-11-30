import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { getSupabasePublicConfig } from "@/lib/supabase/config";

/**
 * Request-scoped Supabase client for Server Components, Server Actions, Route
 * Handlers and other server code.
 *
 * It uses the publishable key plus the visitor's auth cookies, so every query is
 * still evaluated by Row Level Security. It must be created per request: do not
 * cache it in a module variable.
 *
 * `setAll` can fail inside a Server Component because cookies are read-only
 * there. The proxy (`src/proxy.ts`) is the place that refreshes and writes the
 * session cookies, so the failure is intentionally ignored here.
 */
export async function createSupabaseServerClient() {
  const { url, publishableKey } = getSupabasePublicConfig();
  const cookieStore = await cookies();

  return createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot write cookies. The proxy handles refresh.
        }
      },
    },
  });
}
