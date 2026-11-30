import type { ID, ISODateString } from "@/types/common";
import type { ClaimStatus } from "@/types/claim";

/**
 * Result returned by admin server actions.
 *
 * Server actions never throw to the client. They translate service errors into
 * a small, serialisable result so dialogs can show inline feedback.
 */
export interface AdminActionResult {
  ok: boolean;
  message: string;
  fieldErrors?: Record<string, string>;
}

/** One day in the dashboard report chart. `date` is a Jakarta YYYY-MM-DD key. */
export interface ReportTrendPoint {
  date: string;
  label: string;
  count: number;
}

/**
 * The small claim summary rendered on the dashboard. It intentionally excludes
 * claimant contact and evidence; those stay in the claim review screen.
 */
export interface DashboardClaim {
  id: ID;
  trackingCode: string;
  itemId: ID;
  itemName: string;
  claimantName: string;
  status: ClaimStatus;
  createdAt: ISODateString;
}
