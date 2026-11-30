import type {
  ClaimQuery,
  CreateClaimInput,
  ID,
  OwnershipClaim,
  PaginatedResult,
  ReviewClaimInput,
} from "@/types";

/**
 * Ownership claims against catalogue items, including admin review.
 */
export interface ClaimService {
  list(query?: ClaimQuery): Promise<PaginatedResult<OwnershipClaim>>;
  getById(id: ID): Promise<OwnershipClaim | null>;
  getByTrackingCode(code: string): Promise<OwnershipClaim | null>;
  listByItem(itemId: ID): Promise<OwnershipClaim[]>;
  create(input: CreateClaimInput): Promise<OwnershipClaim>;
  review(id: ID, input: ReviewClaimInput): Promise<OwnershipClaim>;
}
