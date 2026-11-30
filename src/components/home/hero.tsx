import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  MapPin,
  Megaphone,
  Search,
  ShieldCheck,
} from "lucide-react";
import type { ReactNode } from "react";

import { Container } from "@/components/layout/container";
import {
  CategoryIcon,
  categoryVisuals,
} from "@/components/shared/category-icon";
import { ItemStatusBadge } from "@/components/shared/item-status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatShortDate } from "@/lib/format";
import { categoryLabels } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { FoundItem } from "@/types";

interface HeroProps {
  /** Async featured-item panel, streamed behind a Suspense boundary. */
  children: ReactNode;
}

export function Hero({ children }: HeroProps) {
  return (
    <section className="relative overflow-hidden border-b border-border/70">
      <div
        aria-hidden
        className="hero-glow pointer-events-none absolute inset-0"
      />

      <Container className="relative py-12 sm:py-16 lg:py-20">
        <div className="grid items-center gap-12 lg:grid-cols-[1.03fr_0.97fr] lg:gap-16">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#f8d3e7] bg-card px-3 py-1.5 text-xs font-medium text-foreground/80 shadow-[0_1px_2px_rgba(37,37,37,0.04)]">
              <ShieldCheck
                className="size-3.5 text-primary-strong"
                aria-hidden
              />
              Layanan resmi Perpustakaan Pusat UGM
            </div>

            <h1
              lang="en"
              className="mt-5 text-4xl leading-[1.06] font-semibold tracking-tight text-balance sm:text-5xl lg:text-[3.6rem]"
            >
              Oops,{" "}
              <span className="text-primary-strong">Lost Something?</span>
            </h1>

            <p
              lang="en"
              className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg"
            >
              Don&apos;t worry! Find your lost belongings or report something
              you&apos;ve found around the library.
            </p>

            <div className="mt-7 flex flex-col gap-2 sm:flex-row">
              <Button asChild size="lg" className="h-11 rounded-xl px-5 text-sm">
                <Link href="/catalog">
                  <Search className="size-4" aria-hidden />
                  Cari Barang
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="h-11 rounded-xl border-border bg-card px-5 text-sm"
              >
                <Link href="/report">
                  <Megaphone className="size-4" aria-hidden />
                  Laporkan Barang
                </Link>
              </Button>
            </div>

            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
              {[
                "Tanpa biaya",
                "Diverifikasi petugas",
                "Tanpa layanan pengiriman",
              ].map((entry) => (
                <li key={entry} className="flex items-center gap-1.5">
                  <span
                    className="size-1.5 rounded-full bg-[#1f7a4d]"
                    aria-hidden
                  />
                  {entry}
                </li>
              ))}
            </ul>
          </div>

          {children}
        </div>
      </Container>
    </section>
  );
}

export function HeroPanel({ items }: { items: FoundItem[] }) {
  const item = items[0];

  return (
    <div className="relative mx-auto w-full max-w-md lg:max-w-none">
      <div
        aria-hidden
        className="absolute -top-5 -right-4 size-24 rounded-full bg-secondary/80"
      />
      <div
        aria-hidden
        className="absolute -bottom-8 -left-6 size-20 rounded-full border border-[#f8d3e7]"
      />

      <div className="relative overflow-hidden rounded-2xl border border-border bg-card shadow-[0_18px_50px_rgba(37,37,37,0.10)]">
        <div className="flex items-center justify-between gap-3 border-b border-border/80 px-4 py-3.5 sm:px-5">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
              Baru ditemukan
            </p>
            <p className="mt-0.5 font-heading text-sm font-semibold">
              Barang terverifikasi
            </p>
          </div>
          <Badge
            variant="outline"
            className="h-6 gap-1 rounded-full border-[#bfe3ce] bg-[#e8f5ee] px-2 text-[10px] font-semibold text-[#1f7a4d]"
          >
            <ShieldCheck className="size-3" aria-hidden />
            Terverifikasi
          </Badge>
        </div>

        {item ? (
          <>
            <Link
              href={`/catalog/${item.id}`}
              aria-label={`Lihat detail ${item.name}`}
              className="group block focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
            >
              <div
                className={cn(
                  "relative flex aspect-[16/10] items-center justify-center overflow-hidden",
                  categoryVisuals[item.category].surface,
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "absolute -top-12 -right-10 size-40 rounded-full border-2 border-current opacity-10",
                    categoryVisuals[item.category].ink,
                  )}
                />
                <span
                  aria-hidden
                  className={cn(
                    "absolute -bottom-14 -left-12 size-44 rounded-full border border-current opacity-10",
                    categoryVisuals[item.category].ink,
                  )}
                />
                <CategoryIcon
                  category={item.category}
                  className={cn(
                    "size-20 transition-transform duration-300 group-hover:scale-105 sm:size-24",
                    categoryVisuals[item.category].ink,
                  )}
                />
                <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-2.5 py-1 font-mono text-[10px] font-medium tracking-wide text-foreground/80 ring-1 ring-black/5 backdrop-blur-sm">
                  {item.code}
                </span>
              </div>
            </Link>

            <div className="p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge
                  variant="secondary"
                  className="h-6 rounded-full bg-secondary px-2.5 text-[11px] font-semibold text-secondary-foreground"
                >
                  {categoryLabels[item.category]}
                </Badge>
                <ItemStatusBadge status={item.status} />
              </div>

              <h2 className="mt-3 font-heading text-lg leading-snug font-semibold text-balance">
                <Link
                  href={`/catalog/${item.id}`}
                  className="rounded-sm transition-colors hover:text-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {item.name}
                </Link>
              </h2>

              <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" aria-hidden />
                  {item.locationFound}
                </span>
                <span aria-hidden className="text-border">
                  ·
                </span>
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="size-3.5" aria-hidden />
                  {formatShortDate(item.dateFound)}
                </span>
              </p>

              <Button
                asChild
                variant="outline"
                className="mt-4 h-10 w-full justify-between bg-background"
              >
                <Link href={`/catalog/${item.id}`}>
                  Lihat detail barang
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </Button>
            </div>
          </>
        ) : (
          <div className="px-5 py-10 text-center">
            <p className="font-heading text-sm font-semibold">
              Belum ada barang terverifikasi
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Katalog akan diperbarui setelah laporan ditinjau petugas.
            </p>
            <Button asChild variant="outline" className="mt-4">
              <Link href="/catalog">Jelajahi katalog</Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export function HeroPanelSkeleton() {
  return (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-border bg-card shadow-[0_18px_50px_rgba(37,37,37,0.06)] lg:max-w-none">
      <div className="flex items-center justify-between gap-3 border-b border-border/80 px-4 py-3.5 sm:px-5">
        <div className="space-y-1.5">
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className="h-4 w-32" />
        </div>
        <Skeleton className="h-6 w-24 rounded-full" />
      </div>
      <Skeleton className="aspect-[16/10] w-full rounded-none" />
      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <Skeleton className="h-6 w-24 rounded-full" />
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-3.5 w-1/2" />
        <Skeleton className="h-10 w-full rounded-lg" />
      </div>
    </div>
  );
}
