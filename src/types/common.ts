export type ISODateString = string;

export type ID = string;

export interface PaginatedResult<T> {
  data: T[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export type SortDirection = "asc" | "desc";

export interface BaseQuery {
  /** Free-text search. Implementations decide which fields are searched. */
  search?: string;
  page?: number;
  pageSize?: number;
}

export type ReviewDecision = "approved" | "rejected";
