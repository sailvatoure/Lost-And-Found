import type { ClaimStatus } from "@/types/claim";
import type { ItemCategory, ItemStatus, LibraryLocation } from "@/types/item";
import type { FinderType, ReportStatus } from "@/types/report";

/** Shared state shape returned by every visitor-flow server action. */
export interface FlowFormState {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
}

export interface ReportSubmission {
  trackingCode: string;
  itemName: string;
  createdAt: string;
}

export interface ReportFormState extends FlowFormState {
  submission?: ReportSubmission;
}

export interface ClaimSubmission {
  trackingCode: string;
  itemName: string;
  createdAt: string;
}

export interface ClaimFormState extends FlowFormState {
  submission?: ClaimSubmission;
}

/**
 * Server-verified, publicly safe view of a tracked application.
 *
 * The lookup requires the tracking code plus the contact used at submission,
 * so this object is only ever built for the visitor who owns the application.
 * It never includes names, contact details, or evidence.
 */
export interface TrackedApplication {
  trackingCode: string;
  kind: "report" | "claim";
  status: ReportStatus | ClaimStatus;
  itemName: string;
  itemCode?: string | null;
  submittedAt: string;
  statusMessage: string;
  canCollect: boolean;
  /** Staff note written for the applicant, when the review is complete. */
  reviewNote?: string | null;
  /** Current item lifecycle, used to show pickup progress for a claim. */
  itemStatus?: ItemStatus | null;
}

export interface TrackFormState extends FlowFormState {
  result?: TrackedApplication;
}

/** Raw, already-trimmed values used by the report server action. */
export interface ReportValues {
  finderName: string;
  finderContact: string;
  finderType: FinderType;
  itemName: string;
  category: ItemCategory;
  dateFound: string;
  locationFound: LibraryLocation;
  description: string;
  privateDescription: string;
}

/** Raw, already-trimmed values used by the claim server action. */
export interface ClaimValues {
  claimantName: string;
  studentId: string;
  faculty: string;
  email: string;
  phone: string;
  proofDescription: string;
  supportingInfo: string;
}
