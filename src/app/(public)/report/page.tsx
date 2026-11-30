import type { Metadata } from "next";
import Link from "next/link";
import {
  Camera,
  Clock3,
  MapPin,
  PackageCheck,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { ReportForm } from "@/components/forms/report-form";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: "Laporkan Barang Temuan",
  description:
    "Laporkan barang yang Anda temukan di Perpustakaan Pusat UGM. Laporan diverifikasi petugas sebelum tampil di katalog publik.",
};

const preparation = [
  {
    icon: Camera,
    title: "Siapkan foto barang",
    description:
      "Ambil foto yang jelas dan tidak memperlihatkan data pribadi sensitif.",
  },
  {
    icon: MapPin,
    title: "Catat lokasi spesifik",
    description:
      "Misalnya meja baca lantai 2 dekat jendela atau sofa lobby utama.",
  },
  {
    icon: Sparkles,
    title: "Pisahkan ciri rahasia",
    description:
      "Ciri khusus untuk verifikasi ditulis di kolom rahasia, bukan deskripsi publik.",
  },
] as const;

export default function ReportPage() {
  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Beranda", href: "/" },
          { label: "Laporkan Temuan" },
        ]}
        eyebrow="Partisipasi pengunjung"
        title="Laporkan Barang Temuan"
        description="Menemukan barang yang tertinggal? Laporkan agar petugas dapat memverifikasi dan mengembalikannya kepada pemilik yang berhak."
        actions={
          <Button asChild variant="outline" className="h-10 rounded-xl px-4">
            <Link href="/catalog">Lihat katalog</Link>
          </Button>
        }
      />

      <Container className="py-8 sm:py-10">
        <div className="grid gap-6 lg:grid-cols-[1.12fr_0.88fr] lg:items-start lg:gap-8">
          <ReportForm />

          <aside className="space-y-5 lg:sticky lg:top-24">
            <section className="rounded-xl border border-border bg-card p-5">
              <h2 className="font-heading text-base font-semibold">
                Siapkan sebelum melapor
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Informasi yang lengkap mempercepat verifikasi.
              </p>
              <ul className="mt-4 space-y-4">
                {preparation.map((entry) => (
                  <li key={entry.title} className="flex items-start gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                      <entry.icon className="size-4" aria-hidden />
                    </span>
                    <div>
                      <p className="text-sm font-medium">{entry.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        {entry.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-xl border border-[#c7dff3] bg-secondary/50 p-5">
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white text-secondary-foreground">
                  <ShieldCheck className="size-4.5" aria-hidden />
                </span>
                <div>
                  <h2 className="font-heading text-sm font-semibold">
                    Deskripsi publik dan ciri rahasia
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-secondary-foreground/80">
                    Deskripsi publik dapat tampil di katalog setelah laporan
                    disetujui. Ciri khusus hanya dilihat petugas dan tidak pernah
                    ditampilkan di katalog, halaman klaim, atau pelacakan.
                  </p>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-border bg-card p-5">
              <p className="flex items-center gap-2 font-heading text-sm font-semibold">
                <Clock3 className="size-4" aria-hidden />
                Serahkan juga di meja layanan
              </p>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Barang temuan dapat diserahkan langsung ke{" "}
                {siteConfig.serviceDesk}, {siteConfig.organization}, pada jam
                layanan.
              </p>
              <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                {siteConfig.operatingHours.map((entry) => (
                  <li key={entry.day} className="flex justify-between gap-3">
                    <span>{entry.day}</span>
                    <span className="font-medium text-foreground/80">
                      {entry.hours}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="flex items-start gap-2 rounded-xl border border-[#f8d3e7] bg-accent p-4 text-xs leading-relaxed text-foreground/80">
              <PackageCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Barang hanya dapat diambil langsung di Perpustakaan Pusat UGM.
              Tidak tersedia layanan pengiriman.
            </section>
          </aside>
        </div>
      </Container>
    </>
  );
}
