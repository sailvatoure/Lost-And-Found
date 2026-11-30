/**
 * Anonymous Supabase connectivity check.
 *
 * Run with the public environment variables loaded, for example:
 *
 *   npm run check:supabase
 *
 * The script uses the publishable key and no user session, so Row Level
 * Security decides what it can read. It never prints keys, JWTs or full URLs.
 */
import { createClient } from "@supabase/supabase-js";

import {
  getSupabasePublicConfig,
  type SupabasePublicConfig,
} from "../src/lib/supabase/config";
import { checkPublicItems } from "../src/lib/supabase/connection";
import { toSafeSupabaseError } from "../src/lib/supabase/errors";

async function main(): Promise<void> {
  let config: SupabasePublicConfig;
  try {
    config = getSupabasePublicConfig();
  } catch (error) {
    const safe = toSafeSupabaseError(error);
    console.error(`Supabase is not configured (${safe.code}): ${safe.message}`);
    process.exitCode = 1;
    return;
  }

  const { url, publishableKey } = config;
  const supabase = createClient(url, publishableKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });

  const items = await checkPublicItems(supabase);

  console.log(
    JSON.stringify(
      {
        ok: items.reachable,
        service: "supabase",
        status: items.reachable ? "connected" : "unreachable",
        projectHost: new URL(url).hostname,
        auth: { mode: "anonymous" },
        items,
      },
      null,
      2,
    ),
  );

  if (!items.reachable) {
    process.exitCode = 1;
  }
}

void main().catch((error: unknown) => {
  // Do not print the error object: it can contain request details. The route
  // and service layer already map errors to safe messages.
  console.error(
    "Supabase check failed unexpectedly:",
    error instanceof Error ? error.name : "unknown error",
  );
  process.exitCode = 1;
});
