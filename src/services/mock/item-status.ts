import { ServiceError } from "@/services/errors";
import { mockDb, nowIso, recordActivity } from "@/services/mock/store";
import {
  ITEM_STATUSES,
  type FoundItem,
  type ItemStatus,
  type UpdateItemStatusOptions,
} from "@/types";

/**
 * Applies an item lifecycle transition synchronously and records the matching
 * activity entry.
 *
 * The synchronous shape is intentional: callers such as claim approval can
 * perform the final consistency checks and the mutation without yielding to
 * another request. That closes the race where two claims for the same item
 * could both observe `available` and both be approved.
 */
export function applyItemStatusChange(
  item: FoundItem,
  status: ItemStatus,
  options: UpdateItemStatusOptions = {},
): FoundItem {
  if (!(ITEM_STATUSES as readonly string[]).includes(status)) {
    throw new ServiceError("VALIDATION", "Status barang tidak dikenali.");
  }

  if (item.status === status) {
    return { ...item };
  }

  // An item with an approved claim must not silently return to the open
  // catalogue. Otherwise a second claim could be approved for the same item.
  if (status === "available") {
    const approvedClaim = mockDb.claims.some(
      (claim) =>
        claim.itemId === item.id && claim.status === "approved",
    );

    if (approvedClaim) {
      throw new ServiceError(
        "CONFLICT",
        "Barang ini memiliki klaim yang sudah disetujui dan tidak dapat dikembalikan ke status Tersedia.",
      );
    }
  }

  const previousStatus = item.status;
  const timestamp = nowIso();
  const actor = options.actor?.trim() || "Admin Layanan";
  const note = options.note?.trim() || null;

  item.status = status;
  item.updatedAt = timestamp;

  recordActivity({
    kind: "item",
    action: "status_changed",
    code: item.code,
    subject: item.name,
    actor,
    note,
    fromStatus: previousStatus,
    toStatus: status,
    createdAt: timestamp,
  });

  return { ...item };
}
