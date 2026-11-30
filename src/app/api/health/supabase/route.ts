import { connection, NextResponse } from "next/server";

import {
  getSupabaseProjectHost,
  getSupabasePublicConfig,
} from "@/lib/supabase/config";
import { checkPublicItems } from "@/lib/supabase/connection";
import { toSafeSupabaseError } from "@/lib/supabase/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow",
} as const;

/**
 * Server-side Supabase connectivity check.
 *
 * It uses the normal cookie-bound client (publishable key + the visitor's
 * session), never the service-role key, so Row Level Security is applied to the
 * `items` read. It returns no secrets, no connection strings, and no private
 * report/claim data.
 */
export async function GET(): Promise<NextResponse> {
  // Keep this route request-time; the result must not be prerendered or cached.
  await connection();

  const checkedAt = new Date().toISOString();

  try {
    // Validate the browser-safe configuration before creating a client.
    getSupabasePublicConfig();
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        service: "supabase",
        status: "not_configured",
        error: toSafeSupabaseError(error),
        checkedAt,
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const startedAt = Date.now();

  try {
    const supabase = await createSupabaseServerClient();
    const items = await checkPublicItems(supabase);

    const { data: claims } = await supabase.auth.getClaims();
    const authenticated = Boolean(claims?.claims.sub);

    const database = {
      reachable: items.reachable,
      latencyMs: Date.now() - startedAt,
    };

    return NextResponse.json(
      {
        ok: items.reachable,
        service: "supabase",
        status: items.reachable ? "connected" : "unreachable",
        projectHost: getSupabaseProjectHost(),
        auth: {
          mode: authenticated ? "authenticated" : "anonymous",
        },
        database,
        // RLS is the authorization layer. A `permission_denied` result still
        // means the database connection works, but anonymous catalogue access
        // has not been granted yet.
        items,
        checkedAt,
      },
      {
        status: items.reachable ? 200 : 502,
        headers: NO_STORE_HEADERS,
      },
    );
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        service: "supabase",
        status: "error",
        projectHost: getSupabaseProjectHost(),
        database: {
          reachable: false,
          latencyMs: Date.now() - startedAt,
        },
        error: toSafeSupabaseError(error),
        checkedAt,
      },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}
