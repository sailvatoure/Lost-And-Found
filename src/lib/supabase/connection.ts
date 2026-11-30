import type { SupabaseClient } from "@supabase/supabase-js";

import { toSafeSupabaseError, type SafeSupabaseError } from "@/lib/supabase/errors";
import { PUBLIC_ITEM_STATUSES } from "@/types";

/**
 * Only catalogue-safe columns. Contact data, private descriptions and claim
 * evidence are never selected by this check.
 */
const PUBLIC_ITEM_COLUMNS =
  "id, code, name, category, status, found_date, found_location";

const SAMPLE_LIMIT = 5;

export interface PublicItemSample {
  id: string;
  code: string;
  name: string;
  category: string;
  status: string;
  found_date: string;
  found_location: string;
}

export type PublicItemsCheck =
  | {
      reachable: true;
      readable: true;
      rowCount: number;
      sample: PublicItemSample[];
    }
  | {
      reachable: boolean;
      readable: false;
      rowCount: null;
      sample: PublicItemSample[];
      reason: "permission_denied" | "error";
      error: SafeSupabaseError;
    };

function mapSample(rows: unknown[]): PublicItemSample[] {
  return rows.map((raw) => {
    const row = raw as Record<string, unknown>;

    return {
      id: String(row.id ?? ""),
      code: String(row.code ?? ""),
      name: String(row.name ?? ""),
      category: String(row.category ?? ""),
      status: String(row.status ?? ""),
      found_date: String(row.found_date ?? ""),
      found_location: String(row.found_location ?? ""),
    };
  });
}

/**
 * Reads the public catalogue through the normal (cookie-bound) Supabase client.
 *
 * Row Level Security is the authorization layer: an anonymous visitor receives
 * no rows until a public catalogue grant/view exists, and an authenticated
 * non-admin only sees what the policies allow. This function reports that
 * outcome instead of bypassing it with the service-role key.
 */
export async function checkPublicItems(
  supabase: SupabaseClient,
): Promise<PublicItemsCheck> {
  try {
    const { data, error, count } = await supabase
      .from("items")
      .select(PUBLIC_ITEM_COLUMNS, { count: "exact" })
      .in("status", [...PUBLIC_ITEM_STATUSES])
      .order("found_date", { ascending: false })
      .limit(SAMPLE_LIMIT);

    if (error) {
      // PostgREST answered, so the project is reachable even when RLS or a
      // missing grant denies the read.
      return {
        reachable: true,
        readable: false,
        rowCount: null,
        sample: [],
        reason: error.code === "42501" ? "permission_denied" : "error",
        error: toSafeSupabaseError(error),
      };
    }

    const rows = (data ?? []) as unknown[];

    return {
      reachable: true,
      readable: true,
      rowCount: count ?? rows.length,
      sample: mapSample(rows),
    };
  } catch (error) {
    return {
      reachable: false,
      readable: false,
      rowCount: null,
      sample: [],
      reason: "error",
      error: toSafeSupabaseError(error),
    };
  }
}
