import { Check, Construction } from "lucide-react";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface PhaseNoticeProps {
  title: string;
  description: string;
  /** Concrete items that will be delivered in the next phase. */
  scope?: string[];
  action?: ReactNode;
  className?: string;
  badge?: string;
}

/**
 * Honest, clearly labelled placeholder for flows that are not implemented yet.
 * It avoids presenting non-functional inputs or fake authentication.
 */
export function PhaseNotice({
  title,
  description,
  scope,
  action,
  className,
  badge = "Pratinjau · Belum aktif",
}: PhaseNoticeProps) {
  return (
    <section
      className={cn(
        "rounded-xl border border-[#f8d3e7] bg-[#fff8fc] p-6 sm:p-8",
        className,
      )}
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-primary-strong ring-1 ring-[#f8d3e7]">
          <Construction className="size-5" aria-hidden />
        </span>

        <div className="min-w-0 space-y-3">
          <Badge className="h-6 rounded-full bg-white px-2.5 text-[11px] font-semibold text-primary-strong ring-1 ring-[#f8d3e7]">
            {badge}
          </Badge>
          <div className="space-y-1.5">
            <h2 className="font-heading text-lg font-semibold sm:text-xl">
              {title}
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          </div>

          {scope && scope.length > 0 && (
            <ul className="grid gap-2 pt-1 sm:grid-cols-2">
              {scope.map((entry) => (
                <li
                  key={entry}
                  className="flex items-start gap-2 text-sm text-foreground/80"
                >
                  <Check
                    className="mt-0.5 size-4 shrink-0 text-[#1f7a4d]"
                    aria-hidden
                  />
                  <span>{entry}</span>
                </li>
              ))}
            </ul>
          )}

          {action && <div className="flex flex-wrap gap-2 pt-2">{action}</div>}
        </div>
      </div>
    </section>
  );
}
