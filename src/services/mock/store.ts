import {
  mockActivities,
  mockClaims,
  mockItems,
  mockReports,
} from "@/data/mock";
import type {
  AdminActivity,
  FoundItem,
  FoundItemReport,
  OwnershipClaim,
} from "@/types";

/**
 * In-memory database used by the mock service implementations.
 *
 * It is deliberately mutable so that the mock review flows behave realistically
 * during development. Data resets whenever the server restarts. Nothing here
 * should be imported by a production Supabase implementation.
 *
 * Activities are kept in the same object as items, reports, and claims on
 * purpose: there is exactly one source of truth for the whole demo.
 */
export const mockDb = {
  items: structuredClone(mockItems) as FoundItem[],
  reports: structuredClone(mockReports) as FoundItemReport[],
  claims: structuredClone(mockClaims) as OwnershipClaim[],
  activities: structuredClone(mockActivities) as AdminActivity[],
};

export function nowIso(): string {
  return new Date().toISOString();
}

export function createId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replaceAll("-", "").slice(0, 10)}`;
}

/**
 * Appends an activity record to the shared mock database.
 *
 * Every mutation that matters to administrators calls this helper from inside
 * the service layer, so a decision and its audit trail cannot drift apart.
 */
export function recordActivity(
  entry: Omit<AdminActivity, "id">,
): AdminActivity {
  const activity: AdminActivity = {
    id: createId("activity"),
    ...entry,
  };

  mockDb.activities = [activity, ...mockDb.activities];
  return activity;
}

/**
 * Generates a public reference such as LF-2026-0143 by continuing the highest
 * sequence number already present for the current year.
 */
export function createCode(
  prefix: "LF" | "RPT" | "CLM",
  existingCodes: string[],
): string {
  const year = new Date().getFullYear();
  const highest = existingCodes.reduce((max, code) => {
    const sequence = Number(code.split("-").at(-1));
    return Number.isFinite(sequence) ? Math.max(max, sequence) : max;
  }, 0);

  return `${prefix}-${year}-${String(highest + 1).padStart(4, "0")}`;
}
