"use client";

import Link from "next/link";
import { Suspense, useState, useTransition } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
} from "lucide-react";

import { logoutAction } from "@/actions/auth";
import {
  AdminAvatar,
  AdminProfileCard,
} from "@/components/admin/admin-profile";
import { AdminNavFallback } from "@/components/layout/admin-nav-fallback";
import { AdminNavList } from "@/components/layout/admin-nav-list";
import {
  AdminSectionTitle,
  AdminSectionTitleFallback,
} from "@/components/layout/admin-section-title";
import { BrandMark } from "@/components/layout/brand-mark";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";

interface AdminTopbarProps {
  fullName: string;
  email: string | null;
}

export function AdminTopbar({ fullName, email }: AdminTopbarProps) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function signOut() {
    startTransition(async () => {
      await logoutAction();
    });
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="lg:hidden"
                aria-label="Buka menu admin"
              >
                <Menu className="size-5" aria-hidden />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[min(88vw,320px)] gap-0 p-0">
              <SheetHeader className="border-b border-border p-5 text-left">
                <SheetTitle className="sr-only">Menu admin</SheetTitle>
                <SheetDescription className="sr-only">
                  Navigasi portal admin
                </SheetDescription>
                <BrandMark />
              </SheetHeader>
              <div className="border-b border-border p-3">
                <AdminProfileCard fullName={fullName} email={email} />
              </div>
              <div className="flex-1 overflow-y-auto p-3">
                <Suspense fallback={<AdminNavFallback />}>
                  <AdminNavList onNavigate={() => setOpen(false)} />
                </Suspense>
              </div>
              <div className="border-t border-border p-4">
                <Button
                  asChild
                  variant="outline"
                  className="w-full justify-between"
                >
                  <Link href="/">
                    Lihat situs publik
                    <ArrowUpRight className="size-4" aria-hidden />
                  </Link>
                </Button>
              </div>
            </SheetContent>
          </Sheet>

          <div className="min-w-0">
            <p className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
              Portal Admin
            </p>
            <Suspense fallback={<AdminSectionTitleFallback />}>
              <AdminSectionTitle />
            </Suspense>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Buka menu profil admin"
                className="flex items-center gap-2 rounded-full border border-border bg-card py-1 pr-2 pl-1 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <AdminAvatar fullName={fullName} className="size-7 text-[10px]" />
                <span className="hidden leading-tight md:block">
                  <span className="block max-w-44 truncate text-xs font-semibold">
                    {fullName}
                  </span>
                  <span className="block text-[10px] text-muted-foreground">
                    Administrator
                  </span>
                </span>
                <ChevronDown
                  className="size-3.5 shrink-0 text-muted-foreground"
                  aria-hidden
                />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} className="w-64">
              <DropdownMenuLabel>
                <span className="block truncate text-xs font-semibold text-foreground">
                  {fullName}
                </span>
                {email && (
                  <span className="mt-0.5 block truncate text-[11px] font-normal text-muted-foreground">
                    {email}
                  </span>
                )}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/admin/dashboard">
                  <LayoutDashboard aria-hidden />
                  Dashboard
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/admin/activity">
                  <History aria-hidden />
                  Riwayat aktivitas
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/">
                  <ArrowUpRight aria-hidden />
                  Situs publik
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                disabled={pending}
                onSelect={(event) => {
                  event.preventDefault();
                  signOut();
                }}
              >
                {pending ? (
                  <Spinner className="size-4" />
                ) : (
                  <LogOut aria-hidden />
                )}
                {pending ? "Mengakhiri sesi…" : "Keluar"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
