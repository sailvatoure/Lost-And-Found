import type { ActivityService } from "@/services/contracts/activity-service";
import type { ClaimService } from "@/services/contracts/claim-service";
import type { ItemService } from "@/services/contracts/item-service";
import type { ReportService } from "@/services/contracts/report-service";
import { MockActivityService } from "@/services/mock/mock-activity-service";
import { MockClaimService } from "@/services/mock/mock-claim-service";
import { MockItemService } from "@/services/mock/mock-item-service";
import { MockReportService } from "@/services/mock/mock-report-service";

/**
 * Application service registry.
 *
 * Phase 1 uses in-memory mock data. To move to Supabase later:
 *   1. Add `SupabaseItemService implements ItemService`, etc.
 *   2. Replace the three assignments below (or select an implementation from
 *      an environment variable in a small factory).
 *   3. No page or component needs to change.
 */
const itemService: ItemService = new MockItemService();
const reportService: ReportService = new MockReportService(itemService);
const claimService: ClaimService = new MockClaimService(itemService);
const activityService: ActivityService = new MockActivityService();

export const services = {
  items: itemService,
  reports: reportService,
  claims: claimService,
  activities: activityService,
} as const;

export { itemService, reportService, claimService, activityService };
export { ServiceError, isServiceError } from "@/services/errors";
export type { ServiceErrorCode } from "@/services/errors";
export type {
  ActivityService,
  ItemService,
  ReportService,
  ClaimService,
} from "@/services/contracts";
