import type {
  ActivityQuery,
  AdminActivity,
  PaginatedResult,
} from "@/types";

/**
 * Read-only access to the admin activity feed.
 *
 * Entries are written by the report, claim, and item services through the
 * shared `recordActivity` helper. This service does not own another store.
 */
export interface ActivityService {
  list(query?: ActivityQuery): Promise<PaginatedResult<AdminActivity>>;
}
