"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgeCheck,
  ChevronRight,
  ClipboardList,
  History,
  LayoutDashboard,
  Package,
  type LucideIcon,
} from "lucide-react";

import { LogoutNavItem } from "@/components/admin/logout-button";
import { adminNav, type AdminNavIcon } from "@/config/site";
import { cn } from "@/lib/utils";

const navIcons: Record<AdminNavIcon, LucideIcon> = {
  dashboard: LayoutDashboard,
  reports: ClipboardList,
  claims: BadgeCheck,
  items: Package,
  activity: History,
};

interface AdminNavListProps {
  className?: string;
  onNavigate?: () => void;
}

export function AdminNavList({ className, onNavigate }: AdminNavListProps) {
  const pathname = usePathname();

  return (
    <nav aria-label="Navigasi admin" className={cn("flex flex-col gap-1", className)}>
      {adminNav.map((item) => {
        const active =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = navIcons[item.icon];

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-start gap-3 rounded-lg px-3 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              active
                ? "bg-sidebar-accent text-sidebar-accent-foreground ring-1 ring-[#f8d3e7]"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon
              className={cn(
                "mt-0.5 size-4 shrink-0",
                active ? "text-primary-strong" : "text-muted-foreground",
              )}
              aria-hidden
            />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{item.label}</span>
              <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                {item.description}
              </span>
            </span>
            {active && (
              <ChevronRight
                className="mt-1 size-3.5 shrink-0 text-primary-strong"
                aria-hidden
              />
            )}
          </Link>
        );
      })}

      <div className="mt-2 border-t border-sidebar-border pt-2">
        <LogoutNavItem onNavigate={onNavigate} />
      </div>
    </nav>
  );
}
