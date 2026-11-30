import type { BaseQuery, ID, ISODateString } from "@/types/common";

export const CLAIM_STATUSES = ["pending", "approved", "rejected"] as const;

export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

/**
 * An ownership claim submitted against a verified found item.
 * Item fields are snapshotted so the claim remains readable even if the item
 * record is later archived.
 */
export interface OwnershipClaim {
  id: ID;
  /** Code the claimant uses on /track, e.g. CLM-2026-0031. */
  trackingCode: string;
  itemId: ID;
  itemCode: string;
  itemName: string;
  claimantName: string;
  studentId: string | null;
  faculty: string;
  email: string;
  phone: string;
  /** Description of distinguishing marks, contents, or other proof. */
  proofDescription: string;
  /** Optional context such as supporting documents or witnesses. */
  supportingInfo: string | null;
  status: ClaimStatus;
  reviewNote: string | null;
  reviewedBy: string | null;
  reviewedAt: ISODateString | null;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface CreateClaimInput {
  itemId: ID;
  claimantName: string;
  studentId?: string | null;
  faculty: string;
  email: string;
  phone: string;
  proofDescription: string;
  supportingInfo?: string | null;
}

export interface ClaimQuery extends BaseQuery {
  status?: ClaimStatus;
  itemId?: ID;
}

export interface ReviewClaimInput {
  decision: "approved" | "rejected";
  reviewNote?: string;
  reviewer?: string;
}
