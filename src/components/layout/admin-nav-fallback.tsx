import Link from "next/link";

import { adminNav } from "@/config/site";
import { cn } from "@/lib/utils";

/**
 * Static navigation shown in the prerendered shell while the active pathname
 * streams in. Mirrors AdminNavList without hooks.
 */
export function AdminNavFallback({ className }: { className?: string }) {
  return (
    <nav
      aria-label="Navigasi admin"
      aria-busy="true"
      className={cn("flex flex-col gap-1", className)}
    >
      {adminNav.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="flex items-start gap-3 rounded-lg px-3 py-2.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span className="mt-0.5 size-4 shrink-0 rounded-sm bg-muted-foreground/20" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">{item.label}</span>
            <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
              {item.description}
            </span>
          </span>
        </Link>
      ))}
    </nav>
  );
}
