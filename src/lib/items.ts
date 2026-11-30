import {
  PUBLIC_ITEM_STATUSES,
  type FoundItem,
  type ItemStatus,
  type PublicItemStatus,
} from "@/types";

/**
 * Business rules for the public catalogue.
 *
 * Items are only published once an administrator has verified the underlying
 * report. On top of that, the item lifecycle decides whether it may still be
 * listed: picked-up and archived records stay private.
 */
export function isPublicItemStatus(
  status: ItemStatus,
): status is PublicItemStatus {
  return (PUBLIC_ITEM_STATUSES as readonly ItemStatus[]).includes(status);
}

export function isPublicItem(item: Pick<FoundItem, "status">): boolean {
  return isPublicItemStatus(item.status);
}

/**
 * Parses a `status` query parameter and silently drops anything the public is
 * not allowed to list. This prevents a crafted URL from revealing retired
 * items.
 */
export function parsePublicItemStatus(
  value: string | undefined,
): PublicItemStatus | undefined {
  if (!value) return undefined;
  return (PUBLIC_ITEM_STATUSES as readonly string[]).includes(value)
    ? (value as PublicItemStatus)
    : undefined;
}

/** Validates a `YYYY-MM-DD` query parameter. */
export function parseIsoDate(value: string | undefined): string | undefined {
  if (!value) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? undefined : value;
}
