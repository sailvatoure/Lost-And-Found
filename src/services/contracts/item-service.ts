import type {
  CreateItemInput,
  FoundItem,
  ID,
  ItemQuery,
  ItemStats,
  ItemStatus,
  PaginatedResult,
  UpdateItemStatusOptions,
} from "@/types";

/**
 * Read/write contract for verified found items.
 *
 * A future Supabase implementation will implement this same interface, so
 * pages and components never depend on the storage mechanism.
 */
export interface ItemService {
  list(query?: ItemQuery): Promise<PaginatedResult<FoundItem>>;
  getById(id: ID): Promise<FoundItem | null>;
  getByCode(code: string): Promise<FoundItem | null>;
  /** Latest available items for the landing page. */
  getFeatured(limit?: number): Promise<FoundItem[]>;
  getStats(): Promise<ItemStats>;
  create(input: CreateItemInput): Promise<FoundItem>;
  updateStatus(
    id: ID,
    status: ItemStatus,
    options?: UpdateItemStatusOptions,
  ): Promise<FoundItem>;
}
