import { CalendarDays, Hash, MapPin, Tag } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { ItemStatusBadge } from "@/components/shared/item-status-badge";
import { ItemVisual } from "@/components/shared/item-visual";
import { formatDate } from "@/lib/format";
import { categoryLabels } from "@/lib/labels";
import type { FoundItem } from "@/types";

interface ClaimItemSummaryProps {
  item: FoundItem;
}

/**
 * Public item snapshot shown beside the claim form. Uses only catalogue-safe
 * fields: no finder identity, storage notes, or private report details.
 */
export function ClaimItemSummary({ item }: ClaimItemSummaryProps) {
  return (
    <section
      aria-labelledby="claim-item-title"
      className="overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(37,37,37,0.04)]"
    >
      <ItemVisual
        category={item.category}
        code={item.code}
        imageUrl={item.imageUrl}
        alt={`Foto ${item.name}`}
      />
      <div className="space-y-3 p-4 sm:p-5">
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
          <p className="text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
            Barang yang diklaim
          </p>
          <h2
            id="claim-item-title"
            className="mt-1 font-heading text-lg font-semibold text-balance"
          >
            {item.name}
          </h2>
        </div>

        <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
          {item.description}
        </p>

        <dl className="grid gap-2 border-t border-border/70 pt-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <Tag className="size-3.5 shrink-0" aria-hidden />
            <dt className="sr-only">Kategori</dt>
            <dd>{categoryLabels[item.category]}</dd>
          </div>
          <div className="flex items-center gap-2">
            <CalendarDays className="size-3.5 shrink-0" aria-hidden />
            <dt className="sr-only">Tanggal ditemukan</dt>
            <dd>Ditemukan {formatDate(item.dateFound)}</dd>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="size-3.5 shrink-0" aria-hidden />
            <dt className="sr-only">Lokasi ditemukan</dt>
            <dd>{item.locationFound}</dd>
          </div>
          <div className="flex items-center gap-2">
            <Hash className="size-3.5 shrink-0" aria-hidden />
            <dt className="sr-only">Kode barang</dt>
            <dd className="font-mono">{item.code}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
