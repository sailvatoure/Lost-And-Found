import type { BaseQuery, ID, ISODateString } from "@/types/common";

/** Categories are stored as stable slugs and translated in the UI layer. */
export const ITEM_CATEGORIES = [
  "elektronik",
  "dokumen",
  "tas",
  "buku",
  "pakaian",
  "aksesori",
  "kunci",
  "lainnya",
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

/** Physical places inside Perpustakaan Pusat UGM where items are found. */
export const LIBRARY_LOCATIONS = [
  "Lobby Utama",
  "Ruang Baca Lantai 1",
  "Ruang Baca Lantai 2",
  "Ruang Referensi & Koleksi Khusus",
  "Ruang Diskusi",
  "Area Kantin",
  "Area Parkir",
  "Toilet",
  "Lainnya",
] as const;

export type LibraryLocation = (typeof LIBRARY_LOCATIONS)[number];

/**
 * Lifecycle of a found item.
 *
 * - `available`        still waiting for its owner, claimable.
 * - `ready_for_pickup` claim approved, owner has been asked to collect it.
 * - `picked_up`        handed over to the owner, no longer public.
 * - `archived`         written off / stored away, no longer public.
 */
export const ITEM_STATUSES = [
  "available",
  "ready_for_pickup",
  "picked_up",
  "archived",
] as const;

export type ItemStatus = (typeof ITEM_STATUSES)[number];

/** Statuses that may be shown in the public catalogue. */
export const PUBLIC_ITEM_STATUSES = [
  "available",
  "ready_for_pickup",
] as const;

export type PublicItemStatus = (typeof PUBLIC_ITEM_STATUSES)[number];

/**
 * A verified found item. Reports are only promoted to items after an
 * administrator reviews them, so everything in the public catalogue has
 * already passed a human check.
 */
export interface FoundItem {
  id: ID;
  /** Human readable reference shared with visitors, e.g. LF-2026-0142. */
  code: string;
  name: string;
  description: string;
  category: ItemCategory;
  status: ItemStatus;
  locationFound: LibraryLocation;
  /** ISO date (YYYY-MM-DD) the item was found. */
  dateFound: ISODateString;
  /** Where the item is physically kept, e.g. "Lemari B — Meja Layanan". */
  storageLocation: string;
  foundBy: string;
  imageUrl: string | null;
  /**
   * Report that produced this item. The service layer uses it to guarantee that
   * approving a single report can never create a duplicate catalogue item.
   */
  sourceReportId?: ID | null;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export type ItemSort = "newest" | "oldest";

export interface ItemQuery extends BaseQuery {
  category?: ItemCategory;
  status?: ItemStatus | ItemStatus[];
  /** Inclusive lower bound for `dateFound` (YYYY-MM-DD). */
  dateFrom?: ISODateString;
  /** Inclusive upper bound for `dateFound` (YYYY-MM-DD). */
  dateTo?: ISODateString;
  sort?: ItemSort;
}

export interface ItemStats {
  /** Every recorded item, including retired ones. */
  total: number;
  available: number;
  readyForPickup: number;
  pickedUp: number;
  archived: number;
}

/** Payload used when a verified report is converted into a catalogue item. */
export interface CreateItemInput {
  name: string;
  description: string;
  category: ItemCategory;
  locationFound: LibraryLocation;
  dateFound: ISODateString;
  storageLocation: string;
  foundBy: string;
  imageUrl?: string | null;
  sourceReportId?: ID | null;
}

export interface UpdateItemInput {
  status?: ItemStatus;
  storageLocation?: string;
  description?: string;
}

/** Optional audit context for an item lifecycle transition. */
export interface UpdateItemStatusOptions {
  actor?: string | null;
  note?: string | null;
}
