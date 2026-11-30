import {
  CheckCircle2,
  RefreshCw,
  XCircle,
  type LucideIcon,
} from "lucide-react";

import { StatusBadge } from "@/components/shared/status-badge";
import { itemStatusLabels } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { AdminActivity } from "@/types";

const timeFormatter = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

interface ActivityRowProps {
  entry: AdminActivity;
  className?: string;
}

interface Appearance {
  icon: LucideIcon;
  iconClass: string;
  label: string;
}

function getAppearance(entry: AdminActivity): Appearance {
  if (entry.kind === "item") {
    return {
      icon: RefreshCw,
      iconClass: "bg-[#eaf3fb] text-[#205a8a] ring-[#c7dff3]",
      label: "Status barang diperbarui",
    };
  }

  if (entry.action === "approved") {
    return {
      icon: CheckCircle2,
      iconClass: "bg-[#e8f5ee] text-[#1f7a4d] ring-[#bfe3ce]",
      label: entry.kind === "report" ? "Laporan disetujui" : "Klaim disetujui",
    };
  }

  return {
    icon: XCircle,
    iconClass: "bg-[#fdecea] text-[#b42318] ring-[#f5c6c0]",
    label: entry.kind === "report" ? "Laporan ditolak" : "Klaim ditolak",
  };
}

/**
 * Shared, server-compatible activity row used on the dashboard and the full
 * activity history page.
 */
export function ActivityRow({ entry, className }: ActivityRowProps) {
  const appearance = getAppearance(entry);
  const Icon = appearance.icon;
  const isItem = entry.kind === "item";

  return (
    <li className={cn("flex items-start gap-3 px-4 py-3.5", className)}>
      <span
        className={cn(
          "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ring-1",
          appearance.iconClass,
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug">
          <span className="font-medium">{appearance.label}</span>{" "}
          <span className="font-mono text-[11px] text-muted-foreground">
            {entry.code}
          </span>
        </p>

        {isItem && entry.fromStatus && entry.toStatus ? (
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {itemStatusLabels[entry.fromStatus]}{" "}
            <span aria-hidden>→</span> {itemStatusLabels[entry.toStatus]}
          </p>
        ) : null}

        <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
          {entry.subject} · {entry.actor ?? "Admin Layanan"}
          {entry.note ? ` · ${entry.note}` : ""}
        </p>

        <time
          dateTime={entry.createdAt}
          className="mt-1 block text-[11px] text-muted-foreground sm:hidden"
        >
          {timeFormatter.format(new Date(entry.createdAt))} WIB
        </time>
      </div>

      <div className="flex shrink-0 flex-col items-end gap-1.5">
        {isItem && entry.toStatus ? (
          <StatusBadge kind="item" status={entry.toStatus} />
        ) : entry.kind === "report" ? (
          <StatusBadge
            kind="report"
            status={entry.action === "approved" ? "approved" : "rejected"}
          />
        ) : (
          <StatusBadge
            kind="claim"
            status={entry.action === "approved" ? "approved" : "rejected"}
          />
        )}

        <time
          dateTime={entry.createdAt}
          className="hidden text-[11px] text-muted-foreground sm:block"
        >
          {timeFormatter.format(new Date(entry.createdAt))} WIB
        </time>
      </div>
    </li>
  );
}
