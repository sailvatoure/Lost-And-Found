export type QueryValue = string | number | null | undefined;

/** Next.js search params may contain repeated keys; pages only use the first. */
export function firstValue(
  value: string | string[] | undefined,
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Parses a 1-based page param and falls back to page 1 for junk values. */
export function parsePage(value: string | string[] | undefined): number {
  const parsed = Number(firstValue(value));
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 1;
}

/**
 * Builds a URL with only the defined, non-empty query parameters.
 * Keeps pagination and filter links readable.
 */
export function buildHref(
  pathname: string,
  params: Record<string, QueryValue> = {},
): string {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const serialized = String(value);
    if (serialized.length === 0) continue;
    search.set(key, serialized);
  }

  const query = search.toString();
  return query ? `${pathname}?${query}` : pathname;
}
