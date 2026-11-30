import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Hash,
  Info,
  MapPin,
  PackageCheck,
  ShieldCheck,
  Tag,
  Truck,
} from "lucide-react";

import { ItemStatusBadge } from "@/components/shared/item-status-badge";
import { ItemVisual } from "@/components/shared/item-visual";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { formatDate } from "@/lib/format";
import { categoryLabels, itemStatusDescriptions, itemStatusLabels } from "@/lib/labels";
import type { FoundItem } from "@/types";

interface ItemDetailProps {
  item: FoundItem;
}

/**
 * Public detail view for a verified found item.
 *
 * Deliberately limited to the fields the library agreed to publish: never
 * renders finder names, internal storage notes, claimant evidence, or contact
 * details.
 */
export function ItemDetail({ item }: ItemDetailProps) {
  // Only items still waiting for an owner accept new claims. Once a claim is
  // approved the item moves to `ready_for_pickup` and the form is closed.
  const claimable = item.status === "available";

  return (
    <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8">
      <div className="space-y-5">
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <ItemVisual
            category={item.category}
            code={item.code}
            imageUrl={item.imageUrl}
            alt={`Foto ${item.name}`}
            className="aspect-4/3 sm:aspect-16/10"
          />
        </div>

        <section
          aria-labelledby="detail-deskripsi"
          className="rounded-xl border border-border bg-card p-5 sm:p-6"
        >
          <h2
            id="detail-deskripsi"
            className="font-heading text-base font-semibold"
          >
            Deskripsi barang
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {item.description ||
              "Deskripsi rinci barang ini tidak dipublikasikan untuk melindungi pemilik. Silakan sebutkan ciri khusus saat mengajukan klaim."}
          </p>
          <p className="mt-4 flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Ciri rahasia seperti isi dompet, nomor kartu, atau tanda khusus
            sengaja tidak ditampilkan untuk melindungi pemilik.
          </p>
        </section>
      </div>

      <aside className="space-y-5">
        <section
          aria-labelledby="detail-informasi"
          className="rounded-xl border border-border bg-card p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="detail-informasi"
              className="font-heading text-base font-semibold"
            >
              Informasi barang
            </h2>
            <ItemStatusBadge status={item.status} />
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            {itemStatusDescriptions[item.status]}
          </p>

          <dl className="mt-4 grid gap-4 border-t border-border/70 pt-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <DetailRow
              icon={Tag}
              label="Kategori"
              value={categoryLabels[item.category]}
            />
            <DetailRow
              icon={CalendarDays}
              label="Tanggal ditemukan"
              value={formatDate(item.dateFound)}
            />
            <DetailRow
              icon={MapPin}
              label="Lokasi ditemukan"
              value={item.locationFound}
            />
            <DetailRow
              icon={PackageCheck}
              label="Status ketersediaan"
              value={itemStatusLabels[item.status]}
            />
            <DetailRow icon={Hash} label="Kode barang" value={item.code} mono />
          </dl>
        </section>

        <section
          aria-labelledby="detail-klaim"
          className="rounded-xl border border-border bg-card p-5"
        >
          <h2
            id="detail-klaim"
            className="font-heading text-base font-semibold"
          >
            {claimable
              ? "Apakah ini barang Anda?"
              : item.status === "ready_for_pickup"
                ? "Klaim sudah disetujui"
                : "Barang tidak tersedia"}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {claimable
              ? "Ajukan klaim dengan menyebutkan ciri khusus yang tidak ditampilkan di halaman ini. Petugas akan memverifikasi sebelum barang diserahkan."
              : item.status === "ready_for_pickup"
                ? "Barang ini sedang menunggu pengambilan oleh pemilik yang klaimnya telah disetujui, sehingga klaim baru tidak dibuka. Jika Anda merasa berhak, hubungi meja layanan dengan membawa identitas asli dan bukti kepemilikan."
                : "Barang ini tidak lagi dapat diklaim melalui katalog publik. Hubungi meja layanan jika Anda membutuhkan informasi lebih lanjut."}
          </p>

          {claimable ? (
            <Button asChild className="mt-4 h-10 w-full">
              <Link href={`/claim/${item.id}`}>
                Ajukan Klaim Kepemilikan
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </Button>
          ) : null}

          <Button
            asChild
            variant="outline"
            className="mt-2 h-10 w-full bg-background"
          >
            <Link href="/catalog">Kembali ke katalog</Link>
          </Button>
        </section>

        <section
          aria-labelledby="detail-pengambilan"
          className="rounded-xl border border-[#f8d3e7] bg-accent p-5"
        >
          <h2
            id="detail-pengambilan"
            className="font-heading text-base font-semibold"
          >
            Lokasi pengambilan
          </h2>
          <p className="mt-2 flex items-start gap-1.5 text-sm leading-relaxed text-foreground/80">
            <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
            {siteConfig.serviceDesk}, {siteConfig.organization}
          </p>
          <p className="mt-1 pl-6 text-xs leading-relaxed text-foreground/60">
            {siteConfig.address}
          </p>

          <p className="mt-4 flex items-start gap-2 rounded-lg bg-white px-3 py-2.5 text-xs leading-relaxed text-foreground/80 ring-1 ring-[#f8d3e7]">
            <Truck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Barang hanya dapat diambil langsung di Perpustakaan Pusat UGM.
            Tidak tersedia layanan pengiriman.
          </p>
        </section>

        <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Bawa identitas asli saat mengambil barang. Petugas akan mencocokkan
          ciri barang sebelum menyerahkannya.
        </p>
      </aside>
    </div>
  );
}

function DetailRow({
  icon: Icon,
  label,
  value,
  mono = false,
}: {
  icon: typeof MapPin;
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
        <Icon className="size-3.5" aria-hidden />
      </span>
      <div className="min-w-0">
        <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          {label}
        </dt>
        <dd
          className={
            mono
              ? "mt-0.5 truncate font-mono text-xs text-foreground"
              : "mt-0.5 text-sm"
          }
        >
          {value}
        </dd>
      </div>
    </div>
  );
}
