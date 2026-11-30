"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CircleAlert, RefreshCw, ShieldCheck } from "lucide-react";

import { updateItemStatusAction } from "@/actions/admin";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { itemStatusDescriptions, itemStatusLabels } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { FoundItem, ItemStatus } from "@/types";

interface ItemStatusActionsProps {
  item: FoundItem;
  /** An approved claim exists, so the item may move to pickup states. */
  hasApprovedClaim: boolean;
}

interface Feedback {
  type: "success" | "error";
  message: string;
}

const IMPORTANT_STATUSES: ItemStatus[] = ["picked_up", "archived"];

/**
 * Only offer transitions the database workflow accepts:
 *
 * - a handed-over item can only be archived;
 * - pickup states require an approved claim;
 * - `available` is blocked while an approved claim exists.
 *
 * The RPC re-checks every rule under a row lock, so this is a usability filter,
 * not the authorization boundary.
 */
function allowedTargets(
  item: FoundItem,
  hasApprovedClaim: boolean,
): ItemStatus[] {
  if (item.status === "picked_up") return ["archived"];

  if (hasApprovedClaim) {
    return (["ready_for_pickup", "picked_up", "archived"] as ItemStatus[]).filter(
      (status) => status !== item.status,
    );
  }

  if (item.status === "available") return ["archived"];
  return ["available"];
}

function confirmationDescription(
  itemName: string,
  status: ItemStatus,
  hasApprovedClaim: boolean,
): string {
  switch (status) {
    case "available":
      return `Barang ${itemName} akan kembali ditampilkan di katalog publik dan dapat diklaim pengunjung. Perubahan ditolak bila sudah ada klaim yang disetujui.`;
    case "ready_for_pickup":
      return `Barang ${itemName} tetap tampil di katalog dengan status Siap Diambil. Hanya klaim yang sudah disetujui yang dapat mengubah status ini.`;
    case "picked_up":
      return hasApprovedClaim
        ? `Barang ${itemName} akan dihapus dari katalog publik dan ditandai sudah diserahkan kepada pemilik. Perubahan ini tercatat di riwayat aktivitas.`
        : `Barang ${itemName} hanya dapat ditandai Telah Diambil setelah ada klaim yang disetujui.`;
    case "archived":
      return `Barang ${itemName} akan dihapus dari katalog publik dan dipindahkan ke arsip. Perubahan ini tercatat di riwayat aktivitas.`;
  }
}

export function ItemStatusActions({
  item,
  hasApprovedClaim,
}: ItemStatusActionsProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<ItemStatus | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const options = allowedTargets(item, hasApprovedClaim);

  async function handleConfirm() {
    if (!target) return;

    const result = await updateItemStatusAction({
      id: item.id,
      status: target,
    });

    setFeedback({
      type: result.ok ? "success" : "error",
      message: result.message,
    });

    if (result.ok) {
      router.refresh();
    }
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <Select
        value=""
        onValueChange={(value) => {
          setFeedback(null);
          setTarget(value as ItemStatus);
          setOpen(true);
        }}
      >
        <SelectTrigger
          size="sm"
          className="h-8 w-[142px] bg-card"
          aria-label={`Ubah status barang ${item.name}`}
        >
          <RefreshCw className="size-3.5" aria-hidden />
          <SelectValue placeholder="Ubah status" />
        </SelectTrigger>
        <SelectContent>
          {options.map((status) => (
            <SelectItem key={status} value={status}>
              {itemStatusLabels[status]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {hasApprovedClaim && item.status !== "picked_up" && (
        <p className="flex items-center gap-1 text-[10px] leading-snug text-[#1f7a4d]">
          <ShieldCheck className="size-3 shrink-0" aria-hidden />
          Klaim sudah disetujui
        </p>
      )}

      {target && (
        <p className="text-[10px] leading-snug text-muted-foreground">
          {itemStatusDescriptions[target]}
        </p>
      )}

      {feedback && (
        <p
          role={feedback.type === "error" ? "alert" : "status"}
          className={cn(
            "flex items-start gap-1 text-[11px] leading-snug",
            feedback.type === "error" ? "text-destructive" : "text-[#1f7a4d]",
          )}
        >
          {feedback.type === "error" && (
            <CircleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
          )}
          {feedback.message}
        </p>
      )}

      <ConfirmationDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setTarget(null);
        }}
        title={
          target
            ? `Ubah status menjadi ${itemStatusLabels[target]}?`
            : "Ubah status barang?"
        }
        description={
          target
            ? confirmationDescription(item.name, target, hasApprovedClaim)
            : "Pilih status baru untuk barang ini."
        }
        confirmLabel="Ubah status"
        destructive={target ? IMPORTANT_STATUSES.includes(target) : false}
        onConfirm={handleConfirm}
      />
    </div>
  );
}
