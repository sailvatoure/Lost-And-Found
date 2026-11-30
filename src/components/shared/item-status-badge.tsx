import { StatusBadge } from "@/components/shared/status-badge";
import type { ItemStatus } from "@/types";

interface ItemStatusBadgeProps {
  status: ItemStatus;
  className?: string;
}

/**
 * Public, item-specific wrapper around the shared status badge. Keeping a
 * dedicated component makes the catalogue's status vocabulary explicit and
 * lets the label/tone mapping evolve without touching item views.
 */
export function ItemStatusBadge({ status, className }: ItemStatusBadgeProps) {
  return <StatusBadge kind="item" status={status} className={className} />;
}
