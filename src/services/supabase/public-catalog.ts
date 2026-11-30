import "server-only";

import { isPublicItemStatus, parseIsoDate } from "@/lib/items";
import { normalizePagination } from "@/lib/pagination";
import { logSupabaseError } from "@/lib/supabase/errors";
import { createSupabasePublicServerClient } from "@/lib/supabase/public-server";
import {
  ITEM_CATEGORIES,
  LIBRARY_LOCATIONS,
  PUBLIC_ITEM_STATUSES,
  type FoundItem,
  type ID,
  type ItemCategory,
  type ItemQuery,
  type ItemStatus,
  type LibraryLocation,
  type PaginatedResult,
} from "@/types";

/**
 * The only `public.items` columns the anonymous role may read.
 *
 * The catalogue deliberately excludes `description_public`, `photo_path`,
 * `storage_location`, `report_id`, and every audit/verification column. Adding
 * one here would make PostgREST reject the whole query with `42501`, so this
 * list must stay in sync with the database grants.
 */
export const PUBLIC_ITEM_COLUMNS =
  "id, code, name, category, status, found_date, found_location" as const;

const MAX_SEARCH_LENGTH = 80;

/** Shape check only; PostgreSQL accepts any 32-hex-digit UUID. */
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class PublicCatalogError extends Error {
  readonly code = "CATALOG_UNAVAILABLE";

  constructor() {
    super("Katalog barang tidak dapat dimuat.");
    this.name = "PublicCatalogError";
  }
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function toCategory(value: string): ItemCategory | null {
  return (ITEM_CATEGORIES as readonly string[]).includes(value)
    ? (value as ItemCategory)
    : null;
}

function toLocation(value: string): LibraryLocation {
  return (LIBRARY_LOCATIONS as readonly string[]).includes(value)
    ? (value as LibraryLocation)
    : "Lainnya";
}

/**
 * Turns one anonymous catalogue row into the `FoundItem` shape used by the
 * existing UI.
 *
 * Fields that are not part of the public column set stay empty: the public
 * catalogue must not receive the private description, storage shelf, finder
 * identity, source report, or photo path. The UI renders those fields only
 * when they are present.
 */
export function mapPublicItemRow(raw: unknown): FoundItem | null {
  if (typeof raw !== "object" || raw === null) return null;

  const row = raw as Record<string, unknown>;
  const id = asString(row.id);
  const code = asString(row.code);
  const name = asString(row.name);
  const category = toCategory(asString(row.category));
  const status = asString(row.status);
  const dateFound = asString(row.found_date);

  if (
    !id ||
    !code ||
    !name ||
    !category ||
    !dateFound ||
    !isPublicItemStatus(status as ItemStatus)
  ) {
    return null;
  }

  return {
    id,
    code,
    name,
    description: "",
    category,
    status: status as ItemStatus,
    locationFound: toLocation(asString(row.found_location)),
    dateFound,
    storageLocation: "",
    foundBy: "",
    // The public route verifies the item is still in a public status and then
    // resolves the approved photo from the public `item-images` bucket. The
    // catalogue cannot read `photo_path` directly because the anonymous role
    // has no grant for that column.
    imageUrl: `/api/media/items/${id}`,
    sourceReportId: undefined,
    // Not public columns; no component in the catalogue renders them.
    createdAt: "",
    updatedAt: "",
  };
}

/**
 * PostgREST `or=(...)` expressions use commas and parentheses as syntax, and
 * `ilike` treats `%` and `_` as wildcards. Only letters, digits, spaces, and
 * hyphens survive, so a visitor cannot inject extra filters or wildcards.
 */
function toSearchPattern(search: string): string | null {
  const cleaned = search
    .slice(0, MAX_SEARCH_LENGTH)
    .replace(/[^A-Za-z0-9\s-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned ? `%${cleaned}%` : null;
}

function emptyResult(pageSize: number): PaginatedResult<FoundItem> {
  return {
    data: [],
    meta: {
      page: 1,
      pageSize,
      total: 0,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    },
  };
}

/**
 * Reads the public catalogue through the anonymous Supabase client.
 *
 * RLS and the column grants are the authorization layer; this function only
 * narrows further: public statuses, real category/date filters, and a search
 * over the two fields the brief allows (`name` and `code`).
 */
export async function listPublicCatalogItems(
  query: ItemQuery = {},
): Promise<PaginatedResult<FoundItem>> {
  const { page: requestedPage, pageSize } = normalizePagination(
    query.page,
    query.pageSize,
  );

  const requestedStatuses = query.status
    ? Array.isArray(query.status)
      ? query.status
      : [query.status]
    : [...PUBLIC_ITEM_STATUSES];
  const statuses = [
    ...new Set(
      requestedStatuses.filter((status) => isPublicItemStatus(status)),
    ),
  ];

  // A crafted URL can only ever request a public status. Anything else would
  // be dropped by `parsePublicItemStatus` before reaching this service.
  if (statuses.length === 0) return emptyResult(pageSize);

  const category =
    query.category && ITEM_CATEGORIES.includes(query.category)
      ? query.category
      : undefined;
  const dateFrom = parseIsoDate(query.dateFrom);
  const dateTo = parseIsoDate(query.dateTo);
  const search = query.search?.trim();
  const searchPattern = search ? toSearchPattern(search) : null;

  // A search made only of characters the PostgREST filter cannot carry can
  // never match a name or code. Return empty instead of showing everything.
  if (search && !searchPattern) return emptyResult(pageSize);

  const ascending = query.sort === "oldest";

  try {
    const supabase = createSupabasePublicServerClient();

    const filteredQuery = (options: { count: "exact"; head?: boolean }) => {
      let request = supabase
        .from("items")
        .select(PUBLIC_ITEM_COLUMNS, options)
        .in("status", statuses);

      if (category) request = request.eq("category", category);
      if (dateFrom) request = request.gte("found_date", dateFrom);
      if (dateTo) request = request.lte("found_date", dateTo);
      if (searchPattern) {
        request = request.or(
          `name.ilike.${searchPattern},code.ilike.${searchPattern}`,
        );
      }

      return request;
    };

    const fetchPage = (page: number) => {
      const from = (page - 1) * pageSize;
      return filteredQuery({ count: "exact" })
        .order("found_date", { ascending })
        .order("code", { ascending: true })
        .range(from, from + pageSize - 1);
    };

    const fetchTotal = async (): Promise<number> => {
      const { count, error } = await filteredQuery({
        count: "exact",
        head: true,
      });

      if (error) {
        logSupabaseError("catalog count", error);
        throw new PublicCatalogError();
      }

      return count ?? 0;
    };

    let result = await fetchPage(requestedPage);
    let total: number | null = result.count;

    // PostgREST answers 416 (PGRST103) when the requested offset is past the
    // last row. Treat that as an empty requested page by clamping to the last
    // existing page instead of showing the catalogue error boundary.
    if (result.error?.code === "PGRST103" && requestedPage > 1) {
      total = await fetchTotal();
      const lastPage = Math.max(1, Math.ceil(total / pageSize));
      result = await fetchPage(lastPage);
    }

    if (result.error) {
      logSupabaseError("catalog list", result.error);
      throw new PublicCatalogError();
    }

    total ??= result.count ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(requestedPage, totalPages);

    const data = (result.data ?? [])
      .map(mapPublicItemRow)
      .filter((item): item is FoundItem => item !== null);

    return {
      data,
      meta: {
        page,
        pageSize,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  } catch (error) {
    if (error instanceof PublicCatalogError) throw error;
    logSupabaseError("catalog list", error);
    throw new PublicCatalogError();
  }
}

/**
 * Reads one public catalogue item. Returns `null` for malformed ids, unknown
 * items, and items that are no longer in a public status, so the page can
 * answer with `notFound()` without leaking whether a private record exists.
 */
export async function getPublicCatalogItem(id: ID): Promise<FoundItem | null> {
  if (!UUID_PATTERN.test(id)) return null;

  try {
    const supabase = createSupabasePublicServerClient();
    const { data, error } = await supabase
      .from("items")
      .select(PUBLIC_ITEM_COLUMNS)
      .eq("id", id)
      .in("status", [...PUBLIC_ITEM_STATUSES])
      .maybeSingle();

    if (error) {
      logSupabaseError("catalog detail", error);
      throw new PublicCatalogError();
    }

    return data ? mapPublicItemRow(data) : null;
  } catch (error) {
    if (error instanceof PublicCatalogError) throw error;
    logSupabaseError("catalog detail", error);
    throw new PublicCatalogError();
  }
}

/**
 * Public status check for the media route.
 *
 * The route cannot use the server role to read `items` on the live project, so
 * it runs this query as `anon` with the same column grants as the catalogue.
 * A missing row, a non-public status, or a database error all resolve to
 * `null`, which the route turns into `404`.
 */
export async function getPublicItemStatus(id: ID): Promise<ItemStatus | null> {
  if (!UUID_PATTERN.test(id)) return null;

  try {
    const supabase = createSupabasePublicServerClient();
    const { data, error } = await supabase
      .from("items")
      .select("status")
      .eq("id", id)
      .in("status", [...PUBLIC_ITEM_STATUSES])
      .maybeSingle();

    if (error) {
      logSupabaseError("catalog item status", error);
      return null;
    }

    const status = data
      ? asString((data as Record<string, unknown>).status)
      : "";

    return isPublicItemStatus(status as ItemStatus)
      ? (status as ItemStatus)
      : null;
  } catch (error) {
    logSupabaseError("catalog item status", error);
    return null;
  }
}
