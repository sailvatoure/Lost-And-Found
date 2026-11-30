import { Badge } from "@/components/ui/badge";
import { claimStatusLabels, itemStatusLabels, reportStatusLabels, statusTones, type StatusTone } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { ClaimStatus, ItemStatus, ReportStatus } from "@/types";

const toneClasses: Record<StatusTone, string> = {
  success: "border-[#bfe3ce] bg-[#e8f5ee] text-[#1f7a4d]",
  warning: "border-[#f0ddb7] bg-[#fff6e5] text-[#8a5a00]",
  info: "border-[#c7dff3] bg-[#eaf3fb] text-[#205a8a]",
  neutral: "border-border bg-muted text-muted-foreground",
  destructive: "border-[#f5c6c0] bg-[#fdecea] text-[#b42318]",
};

type StatusBadgeProps =
  | {
      kind: "item";
      status: ItemStatus;
      className?: string;
    }
  | {
      kind: "report";
      status: ReportStatus;
      className?: string;
    }
  | {
      kind: "claim";
      status: ClaimStatus;
      className?: string;
    };

const labelGetter = {
  item: itemStatusLabels,
  report: reportStatusLabels,
  claim: claimStatusLabels,
} as const;

export function StatusBadge({ kind, status, className }: StatusBadgeProps) {
  const labels = labelGetter[kind] as Record<string, string>;
  const label = labels[status] ?? status;
  const tone = statusTones[status as keyof typeof statusTones] ?? "neutral";

  return (
    <Badge
      variant="outline"
      className={cn(
        "h-6 gap-1.5 rounded-full px-2.5 text-[11px] font-semibold",
        toneClasses[tone],
        className,
      )}
    >
      <span
        aria-hidden
        className="size-1.5 rounded-full bg-current opacity-80"
      />
      {label}
    </Badge>
  );
}
