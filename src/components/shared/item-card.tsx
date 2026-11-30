import Link from "next/link";
import { ArrowUpRight, CalendarDays, MapPin } from "lucide-react";

import { ItemStatusBadge } from "@/components/shared/item-status-badge";
import { ItemVisual } from "@/components/shared/item-visual";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatShortDate } from "@/lib/format";
import { categoryLabels } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { FoundItem } from "@/types";

interface ItemCardProps {
  item: FoundItem;
  className?: string;
}

export function ItemCard({ item, className }: ItemCardProps) {
  return (
    <article
      className={cn(
        "group flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(37,37,37,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#f8d3e7] hover:shadow-[0_8px_24px_rgba(37,37,37,0.07)]",
        className,
      )}
    >
      <Link
        href={`/catalog/${item.id}`}
        className="block focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
        aria-label={`Lihat detail ${item.name}`}
      >
        <ItemVisual
          category={item.category}
          code={item.code}
          imageUrl={item.imageUrl}
          alt={`Foto ${item.name}`}
        />
      </Link>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge
            variant="secondary"
            className="h-6 rounded-full bg-secondary px-2.5 text-[11px] font-semibold text-secondary-foreground"
          >
            {categoryLabels[item.category]}
          </Badge>
          <ItemStatusBadge status={item.status} />
        </div>

        <div>
          <h3 className="font-heading text-base leading-snug font-semibold text-balance">
            <Link
              href={`/catalog/${item.id}`}
              className="rounded-sm transition-colors hover:text-primary-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {item.name}
            </Link>
          </h3>
          {item.description ? (
            <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
              {item.description}
            </p>
          ) : null}
        </div>

        <dl className="mt-auto space-y-1.5 border-t border-border/70 pt-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <MapPin className="size-3.5 shrink-0" aria-hidden />
            <dt className="sr-only">Lokasi ditemukan</dt>
            <dd className="truncate">{item.locationFound}</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <CalendarDays className="size-3.5 shrink-0" aria-hidden />
            <dt className="sr-only">Tanggal ditemukan</dt>
            <dd>Ditemukan {formatShortDate(item.dateFound)}</dd>
          </div>
        </dl>

        <Button
          asChild
          variant="outline"
          size="sm"
          className="mt-1 w-full justify-between bg-background"
        >
          <Link href={`/catalog/${item.id}`}>
            Lihat detail
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        </Button>
      </div>
    </article>
  );
}
