import Link from "next/link";
import { LibraryBig } from "lucide-react";

import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

interface BrandMarkProps {
  className?: string;
  /** Hide the wordmark and keep only the icon (used in compact admin bars). */
  iconOnly?: boolean;
}

export function BrandMark({ className, iconOnly = false }: BrandMarkProps) {
  return (
    <Link
      href="/"
      aria-label={`${siteConfig.name} — ${siteConfig.organization}`}
      className={cn(
        "group inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring",
        className,
      )}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground shadow-[0_1px_0_rgba(37,37,37,0.08)] ring-1 ring-primary/50 transition-transform group-hover:-rotate-3">
        <LibraryBig className="size-5" aria-hidden />
      </span>
      {!iconOnly && (
        <span className="flex flex-col leading-none">
          <span className="font-heading text-[15px] font-semibold tracking-tight text-foreground">
            {siteConfig.name}
          </span>
          <span className="mt-1 text-[11px] font-medium text-muted-foreground">
            {siteConfig.organization}
          </span>
        </span>
      )}
    </Link>
  );
}
