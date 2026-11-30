import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRight } from "lucide-react";

import { AdminProfileCard } from "@/components/admin/admin-profile";
import { AdminNavFallback } from "@/components/layout/admin-nav-fallback";
import { AdminNavList } from "@/components/layout/admin-nav-list";
import { BrandMark } from "@/components/layout/brand-mark";

interface AdminSidebarProps {
  fullName: string;
  email: string | null;
}

export function AdminSidebar({ fullName, email }: AdminSidebarProps) {
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col border-r border-border bg-sidebar lg:flex">
      <div className="border-b border-sidebar-border px-5 py-5">
        <BrandMark />
        <p className="mt-4 inline-flex items-center rounded-full bg-secondary px-2.5 py-1 text-[10px] font-semibold tracking-wide text-secondary-foreground uppercase">
          Portal Admin
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <p className="px-3 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
          Menu
        </p>
        <Suspense fallback={<AdminNavFallback className="mt-2" />}>
          <AdminNavList className="mt-2" />
        </Suspense>
      </div>

      <div className="space-y-3 border-t border-sidebar-border p-4">
        <AdminProfileCard fullName={fullName} email={email} />
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-sm text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Lihat situs publik
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </aside>
  );
}
