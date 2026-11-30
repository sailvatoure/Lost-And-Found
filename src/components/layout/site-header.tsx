import Link from "next/link";
import { Suspense } from "react";
import { ShieldCheck } from "lucide-react";

import { BrandMark } from "@/components/layout/brand-mark";
import { Container } from "@/components/layout/container";
import {
  DesktopNav,
  DesktopNavFallback,
} from "@/components/layout/desktop-nav";
import { MobileNav } from "@/components/layout/mobile-nav";
import { Button } from "@/components/ui/button";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <Container className="flex h-16 items-center justify-between gap-4">
        <BrandMark />

        <div className="hidden lg:block">
          <Suspense fallback={<DesktopNavFallback />}>
            <DesktopNav />
          </Suspense>
        </div>

        <div className="flex items-center gap-2">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="hidden text-muted-foreground sm:inline-flex"
          >
            <Link href="/admin/login">
              <ShieldCheck className="size-4" aria-hidden />
              Admin Login
            </Link>
          </Button>
          <Button asChild size="sm" className="hidden sm:inline-flex">
            <Link href="/report">Laporkan Barang</Link>
          </Button>

          <Suspense
            fallback={
              <Button
                variant="outline"
                size="icon"
                className="lg:hidden"
                aria-label="Menu navigasi"
                aria-disabled
              >
                <span className="sr-only">Menu</span>
              </Button>
            }
          >
            <MobileNav />
          </Suspense>
        </div>
      </Container>
    </header>
  );
}
