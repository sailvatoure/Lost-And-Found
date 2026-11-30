import type { PaginatedResult } from "@/types";

export const DEFAULT_PAGE_SIZE = 9;

/**
 * Normalises pagination input so services never receive 0, negative, or
 * non-numeric page values from the URL.
 */
export function normalizePagination(
  page?: number | string,
  pageSize?: number | string,
  defaultPageSize: number = DEFAULT_PAGE_SIZE,
) {
  const parsedPage = Number(page);
  const parsedPageSize = Number(pageSize);

  const safePage =
    Number.isFinite(parsedPage) && parsedPage > 0 ? Math.floor(parsedPage) : 1;
  const safePageSize =
    Number.isFinite(parsedPageSize) && parsedPageSize > 0
      ? Math.min(Math.floor(parsedPageSize), 100)
      : defaultPageSize;

  return { page: safePage, pageSize: safePageSize };
}

/** Slices an in-memory collection and builds the shared pagination envelope. */
export function paginate<T>(
  rows: T[],
  page = 1,
  pageSize = DEFAULT_PAGE_SIZE,
): PaginatedResult<T> {
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(Math.max(page, 1), totalPages);
  const start = (currentPage - 1) * pageSize;
  const data = rows.slice(start, start + pageSize);

  return {
    data,
    meta: {
      page: currentPage,
      pageSize,
      total,
      totalPages,
      hasNextPage: currentPage < totalPages,
      hasPreviousPage: currentPage > 1,
    },
  };
}
