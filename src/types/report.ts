import type { BaseQuery, ID, ISODateString } from "@/types/common";
import type { ItemCategory, LibraryLocation } from "@/types/item";

export const FINDER_TYPES = [
  "mahasiswa",
  "dosen",
  "tenaga-kependidikan",
  "umum",
] as const;

export type FinderType = (typeof FINDER_TYPES)[number];

export const REPORT_STATUSES = ["pending", "approved", "rejected"] as const;

export type ReportStatus = (typeof REPORT_STATUSES)[number];

/**
 * A submission from a visitor who found an item. Reports stay private until an
 * administrator verifies them; only approved reports become catalogue items.
 */
export interface FoundItemReport {
  id: ID;
  /** Code the finder uses on /track, e.g. RPT-2026-0088. */
  trackingCode: string;
  itemName: string;
  /** Safe description that may be shown in the catalogue after approval. */
  description: string;
  /** Distinguishing marks for staff verification. Never shown publicly. */
  privateDescription: string;
  category: ItemCategory;
  locationFound: LibraryLocation;
  dateFound: ISODateString;
  finderName: string;
  finderContact: string;
  finderType: FinderType;
  photoUrl: string | null;
  status: ReportStatus;
  reviewNote: string | null;
  reviewedBy: string | null;
  reviewedAt: ISODateString | null;
  /** Set when the report has been approved and published as an item. */
  itemId: ID | null;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface CreateReportInput {
  itemName: string;
  description: string;
  privateDescription: string;
  category: ItemCategory;
  locationFound: LibraryLocation;
  dateFound: ISODateString;
  finderName: string;
  finderContact: string;
  finderType: FinderType;
  photoUrl?: string | null;
}

export interface ReportQuery extends BaseQuery {
  status?: ReportStatus;
  category?: ItemCategory;
}

export interface ReviewReportInput {
  decision: "approved" | "rejected";
  reviewNote?: string;
  reviewer?: string;
  /** Required when approving: where the item is stored physically. */
  storageLocation?: string;
}
