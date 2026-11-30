import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface AdminPageHeadingProps {
  title: string;
  description: string;
  eyebrow?: string;
  actions?: ReactNode;
  className?: string;
}

export function AdminPageHeading({
  title,
  description,
  eyebrow = "Portal admin",
  actions,
  className,
}: AdminPageHeadingProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="max-w-2xl">
        <p className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
          {eyebrow}
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold text-balance sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
