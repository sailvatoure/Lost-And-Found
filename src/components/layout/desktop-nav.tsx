"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { publicNav } from "@/config/site";
import { cn } from "@/lib/utils";

const baseLinkClass =
  "inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Runtime-aware navigation. Wrapped in Suspense by SiteHeader because
 * `usePathname` is request data under Cache Components.
 */
export function DesktopNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Navigasi utama">
      <ul className="flex items-center gap-1">
        {publicNav.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  baseLinkClass,
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Static shell rendered while the pathname streams in. */
export function DesktopNavFallback() {
  return (
    <nav aria-label="Navigasi utama">
      <ul className="flex items-center gap-1">
        {publicNav.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className={cn(
                baseLinkClass,
                "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
