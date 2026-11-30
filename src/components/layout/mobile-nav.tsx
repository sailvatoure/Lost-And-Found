"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, ShieldCheck } from "lucide-react";

import { BrandMark } from "@/components/layout/brand-mark";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { publicNav, siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

export function MobileNav() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="lg:hidden"
          aria-label="Buka menu navigasi"
        >
          <Menu className="size-5" aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-[min(88vw,340px)] gap-0 p-0">
        <SheetHeader className="border-b border-border p-5 text-left">
          <SheetTitle className="sr-only">Menu navigasi</SheetTitle>
          <SheetDescription className="sr-only">
            Tautan utama {siteConfig.shortName}
          </SheetDescription>
          <BrandMark />
        </SheetHeader>

        <nav aria-label="Navigasi seluler" className="flex-1 p-3">
          <ul className="flex flex-col gap-1">
            {publicNav.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);
              return (
                <li key={item.href}>
                  <SheetClose asChild>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex h-11 items-center rounded-lg px-3 text-sm font-medium transition-colors",
                        active
                          ? "bg-accent text-accent-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {item.label}
                    </Link>
                  </SheetClose>
                </li>
              );
            })}
          </ul>

          <div className="my-4 border-t border-border" />

          <SheetClose asChild>
            <Button asChild className="w-full">
              <Link href="/report">Laporkan Barang</Link>
            </Button>
          </SheetClose>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <SheetClose asChild>
              <Button asChild variant="outline" className="w-full">
                <Link href="/track">Lacak Laporan</Link>
              </Button>
            </SheetClose>
            <SheetClose asChild>
              <Button asChild variant="outline" className="w-full">
                <Link href="/admin/login">
                  <ShieldCheck className="size-4" aria-hidden />
                  Admin Login
                </Link>
              </Button>
            </SheetClose>
          </div>
        </nav>

        <div className="border-t border-border p-5 text-xs leading-relaxed text-muted-foreground">
          {siteConfig.organization}
          <br />
          {siteConfig.address}
        </div>
      </SheetContent>
    </Sheet>
  );
}
