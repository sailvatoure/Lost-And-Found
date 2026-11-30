import "server-only";

import {
  queryTrackedApplication,
  TrackingQueryError,
} from "@/lib/tracking";
import { logSupabaseError } from "@/lib/supabase/errors";
import { createSupabasePublicServerClient } from "@/lib/supabase/public-server";
import { ServiceError } from "@/services/errors";
import type { TrackedApplication } from "@/types";

export interface TrackingLookupInput {
  code: string;
  contact: string;
}

/**
 * Looks up a report or claim through the anonymous-safe `track_submission` RPC.
 *
 * The visitor never gets SELECT on `reports` or `claims`. The RPC is
 * SECURITY DEFINER, requires both the tracking code and the contact used at
 * submission, and returns only the fields the tracking page displays. A wrong
 * code, a wrong contact, and an unknown record all produce the same `null`
 * result so the page cannot be used to probe which codes exist.
 */
export async function lookupTrackedApplication(
  input: TrackingLookupInput,
): Promise<TrackedApplication | null> {
  try {
    const supabase = createSupabasePublicServerClient();

    return await queryTrackedApplication(async (args) => {
      const { data, error } = await supabase.rpc("track_submission", args);
      return { data, error };
    }, input);
  } catch (error) {
    if (error instanceof TrackingQueryError) {
      logSupabaseError("tracking lookup", {
        code: error.code ?? undefined,
        message: "tracking RPC failed",
      });

      if (error.code === "PGRST202") {
        throw new ServiceError(
          "UNAVAILABLE",
          "Layanan pelacakan belum tersedia di database. Hubungi meja layanan untuk memeriksa status Anda.",
        );
      }

      throw new ServiceError(
        "UNAVAILABLE",
        "Status belum dapat diambil karena kendala database. Silakan coba lagi.",
      );
    }

    logSupabaseError("tracking lookup", error);
    throw new ServiceError(
      "UNAVAILABLE",
      "Status belum dapat diambil karena kendala teknis. Silakan coba lagi.",
    );
  }
}
