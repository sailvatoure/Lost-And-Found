import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Clock3, LockKeyhole, ShieldCheck } from "lucide-react";

import { ClaimItemSummary } from "@/components/claim/claim-item-summary";
import { ClaimForm } from "@/components/forms/claim-form";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { siteConfig } from "@/config/site";
import { isPublicItem } from "@/lib/items";
import { getPublicCatalogItem } from "@/services/supabase/public-catalog";

export const metadata: Metadata = {
  title: "Ajukan Klaim Kepemilikan",
  description:
    "Ajukan klaim kepemilikan barang temuan Perpustakaan Pusat UGM dengan bukti ciri khusus barang.",
};

type ClaimParams = Promise<{ id: string }>;

export default function ClaimPage({ params }: { params: ClaimParams }) {
  return (
    <Suspense fallback={<ClaimSkeleton />}>
      <ClaimForItem params={params} />
    </Suspense>
  );
}

async function ClaimForItem({ params }: { params: ClaimParams }) {
  const { id } = await params;
  const item = await getPublicCatalogItem(id);

  if (!item || !isPublicItem(item)) {
    notFound();
  }

  const canClaim = item.status === "available";

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Beranda", href: "/" },
          { label: "Katalog", href: "/catalog" },
          { label: item.name, href: `/catalog/${item.id}` },
          { label: "Klaim" },
        ]}
        eyebrow="Klaim kepemilikan"
        title={canClaim ? "Ajukan Klaim Kepemilikan" : "Barang Tidak Dapat Diklaim"}
        description={
          canClaim
            ? "Klaim hanya dapat diproses jika Anda dapat menjelaskan ciri khusus barang yang tidak ditampilkan pada katalog publik."
            : "Barang ini tidak menerima klaim baru. Lihat informasi status dan langkah berikutnya di bawah."
        }
        actions={
          <Button asChild variant="outline" className="h-10 rounded-xl px-4">
            <Link href={`/catalog/${item.id}`}>Kembali ke detail barang</Link>
          </Button>
        }
      />

      <Container className="py-8 sm:py-10">
        <div className="grid gap-6 lg:grid-cols-[0.82fr_1.18fr] lg:items-start lg:gap-8">
          <aside className="space-y-5">
            <ClaimItemSummary item={item} />

            <section className="rounded-xl border border-border bg-card p-4 text-xs leading-relaxed text-muted-foreground">
              <p className="flex items-center gap-2 font-heading text-sm font-semibold text-foreground">
                <Clock3 className="size-4" aria-hidden />
                Pengambilan barang
              </p>
              <p className="mt-1.5">
                Barang harus diambil sendiri di {siteConfig.serviceDesk},{" "}
                {siteConfig.organization}, dengan membawa identitas asli.
                Layanan pengiriman tidak tersedia.
              </p>
            </section>

            <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Halaman ini tidak menampilkan deskripsi rahasia laporan atau data
              pelapor. Bukti yang Anda kirim hanya dibaca petugas.
            </p>
          </aside>

          <div className="min-w-0">
            {canClaim ? (
              <ClaimForm
                itemId={item.id}
                itemName={item.name}
                itemCode={item.code}
              />
            ) : (
              <UnavailableClaim itemName={item.name} itemId={item.id} />
            )}
          </div>
        </div>
      </Container>
    </>
  );
}

function UnavailableClaim({
  itemName,
  itemId,
}: {
  itemName: string;
  itemId: string;
}) {
  return (
    <section
      aria-labelledby="claim-unavailable-title"
      className="rounded-xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(37,37,37,0.04)] sm:p-8"
    >
      <span className="grid size-12 place-items-center rounded-xl bg-muted text-muted-foreground">
        <LockKeyhole className="size-5" aria-hidden />
      </span>
      <p className="mt-4 text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
        Klaim ditutup
      </p>
      <h2
        id="claim-unavailable-title"
        className="mt-1 font-heading text-lg font-semibold text-balance"
      >
        {itemName} tidak menerima klaim baru
      </h2>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
        Klaim untuk barang ini sudah disetujui dan barang sedang menunggu
        pengambilan oleh pemilik yang terverifikasi. Untuk alasan keamanan, kami
        tidak menampilkan data pengklaim.
      </p>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
        Jika Anda merasa berhak atas barang ini, hubungi {siteConfig.serviceDesk}{" "}
        dengan membawa identitas asli dan bukti kepemilikan.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link href={`/catalog/${itemId}`}>Lihat detail barang</Link>
        </Button>
        <Button asChild>
          <Link href="/catalog">Telusuri katalog lain</Link>
        </Button>
      </div>
    </section>
  );
}

function ClaimSkeleton() {
  return (
    <>
      <div className="border-b border-border/80 bg-background/70">
        <Container className="py-8 sm:py-10">
          <Skeleton className="h-3 w-56" />
          <Skeleton className="mt-5 h-9 w-80 max-w-full" />
          <Skeleton className="mt-3 h-4 w-full max-w-xl" />
        </Container>
      </div>
      <Container className="py-8 sm:py-10" aria-busy="true">
        <div className="grid gap-6 lg:grid-cols-[0.82fr_1.18fr] lg:gap-8">
          <Skeleton className="h-[28rem] w-full rounded-xl" />
          <div className="space-y-5">
            <Skeleton className="h-64 w-full rounded-xl" />
            <Skeleton className="h-56 w-full rounded-xl" />
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
        </div>
      </Container>
    </>
  );
}
