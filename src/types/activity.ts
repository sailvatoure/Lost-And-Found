import type { BaseQuery, ID, ISODateString } from "@/types/common";
import type { ItemStatus } from "@/types/item";

/** Domains that can produce an entry in the admin activity feed. */
export const ACTIVITY_KINDS = ["report", "claim", "item"] as const;

export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/**
 * Report and claim entries reuse the review decision. Item entries record a
 * lifecycle transition instead.
 */
export const ACTIVITY_ACTIONS = [
  "approved",
  "rejected",
  "status_changed",
] as const;

export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

/**
 * A single admin activity record.
 *
 * Activities are written by the database workflow RPCs when a report or claim
 * decision or an item status transition succeeds, so the dashboard, activity
 * page, and management tables always agree.
 */
export interface AdminActivity {
  id: ID;
  kind: ActivityKind;
  action: ActivityAction;
  /** Report/claim tracking code, or the item code for item updates. */
  code: string;
  /** Item name or subject snapshotted at the time of the activity. */
  subject: string;
  actor: string | null;
  note: string | null;
  fromStatus: ItemStatus | null;
  toStatus: ItemStatus | null;
  createdAt: ISODateString;
}

export interface ActivityQuery extends BaseQuery {
  kind?: ActivityKind;
}
