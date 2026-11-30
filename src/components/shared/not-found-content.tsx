import Link from "next/link";

import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";

export function NotFoundContent() {
  return (
    <Container className="flex flex-col items-center justify-center py-20 text-center sm:py-28">
      <p className="font-mono text-xs font-semibold tracking-[0.2em] text-primary-strong uppercase">
        404 · Tidak ditemukan
      </p>
      <h1 className="mt-3 max-w-xl text-3xl font-semibold text-balance sm:text-4xl">
        Halaman atau barang yang Anda cari tidak tersedia.
      </h1>
      <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
        Tautan mungkin sudah berubah, barang telah dikembalikan, atau kode yang
        Anda gunakan tidak sesuai. Silakan kembali ke katalog untuk melihat
        barang temuan yang masih tersedia.
      </p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <Button asChild className="h-10 rounded-xl px-5">
          <Link href="/catalog">Lihat katalog</Link>
        </Button>
        <Button asChild variant="outline" className="h-10 rounded-xl bg-card px-5">
          <Link href="/">Kembali ke beranda</Link>
        </Button>
      </div>
    </Container>
  );
}
