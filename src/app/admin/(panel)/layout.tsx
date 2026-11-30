import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { AdminPageSkeleton } from "@/components/admin/page-skeleton";
import { AdminSidebar } from "@/components/layout/admin-sidebar";
import { AdminTopbar } from "@/components/layout/admin-topbar";
import { Skeleton } from "@/components/ui/skeleton";
import { getAdminProfile } from "@/lib/auth/admin-session";

/**
 * Every admin page blocks on the request-time session check before it can
 * render, so navigations into the panel are allowed to wait for that check
 * instead of being validated as instant. Without this, Next.js's Cache
 * Components validation reports the `connection()` call in each page as
 * blocking and aborts the dev render, leaving the panel stuck on its skeleton.
 */
export const instant = false;

export const metadata: Metadata = {
  title: {
    default: "Portal Admin",
    template: "%s · Admin Lost & Found",
  },
  robots: {
    index: false,
    follow: false,
  },
};

function AdminShellFallback() {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[272px_1fr]">
      <div className="hidden border-r border-border bg-sidebar lg:block" />
      <div className="flex min-w-0 flex-col">
        <div className="flex h-16 items-center border-b border-border bg-card px-4 sm:px-6 lg:px-8">
          <Skeleton className="h-6 w-40" />
        </div>
        <div className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <AdminPageSkeleton />
        </div>
      </div>
    </div>
  );
}

export default function AdminPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The session read is dynamic, so it must stream behind Suspense with Cache
  // Components enabled. This guard is repeated by every admin page, and the
  // proxy rejects anonymous requests before any page streams; the layout alone
  // cannot prevent the shell from rendering while the check is pending.
  return (
    <Suspense fallback={<AdminShellFallback />}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}

async function AdminShell({ children }: { children: React.ReactNode }) {
  // The session check talks to Supabase Auth, which reads the clock to validate
  // token expiry. Defer to request time so Cache Components never tries to
  // prerender a session-dependent admin shell.
  await connection();

  const admin = await getAdminProfile();

  if (!admin) {
    redirect("/admin/login");
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[272px_1fr]">
      <AdminSidebar fullName={admin.fullName} email={admin.email} />

      <div className="flex min-w-0 flex-col">
        <AdminTopbar fullName={admin.fullName} email={admin.email} />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
