/**
 * Live tracking check.
 *
 * Run with the public environment variables loaded, for example:
 *
 *   npm run check:tracking -- RPT-2026-0001 nama@mail.ugm.ac.id
 *   npm run check:tracking -- CLM-2026-0001 0812-3456-7890
 *
 * The script uses the publishable key and no user session, so it exercises the
 * same anonymous `track_submission` RPC as the /track page. It never prints
 * keys, JWTs, or the contact used for the lookup.
 */
import { createClient } from "@supabase/supabase-js";

import {
  getSupabasePublicConfig,
  type SupabasePublicConfig,
} from "../src/lib/supabase/config";
import { queryTrackedApplication, TrackingQueryError } from "../src/lib/tracking";
import { toSafeSupabaseError } from "../src/lib/supabase/errors";

async function main(): Promise<void> {
  const [code, contact] = process.argv.slice(2);

  if (!code || !contact) {
    console.error(
      "Usage: npm run check:tracking -- <RPT-...|CLM-...> <email|phone>",
    );
    process.exitCode = 1;
    return;
  }

  let config: SupabasePublicConfig;
  try {
    config = getSupabasePublicConfig();
  } catch (error) {
    const safe = toSafeSupabaseError(error);
    console.error(`Supabase is not configured (${safe.code}): ${safe.message}`);
    process.exitCode = 1;
    return;
  }

  const supabase = createClient(config.url, config.publishableKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });

  try {
    const result = await queryTrackedApplication(async (args) => {
      const { data, error } = await supabase.rpc("track_submission", args);
      return { data, error };
    }, { code, contact });

    console.log(
      JSON.stringify(
        {
          ok: Boolean(result),
          service: "tracking",
          projectHost: new URL(config.url).hostname,
          result,
        },
        null,
        2,
      ),
    );

    if (!result) {
      process.exitCode = 1;
    }
  } catch (error) {
    const errorCode =
      error instanceof TrackingQueryError
        ? error.code
        : error instanceof Error
          ? error.name
          : "unknown";

    console.error(
      JSON.stringify(
        {
          ok: false,
          service: "tracking",
          error: errorCode,
          message:
            errorCode === "PGRST202"
              ? "track_submission is not installed. Apply supabase/migrations/20261128130000_phase_12g_tracking_lookup.sql."
              : "Tracking lookup failed. Check the server logs.",
        },
        null,
        2,
      ),
    );
    process.exitCode = 1;
  }
}

void main().catch(() => {
  console.error("Tracking check failed unexpectedly.");
  process.exitCode = 1;
});
