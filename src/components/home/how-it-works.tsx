import Link from "next/link";
import {
  ArrowRight,
  ClipboardCheck,
  Megaphone,
  PackageCheck,
  Search,
} from "lucide-react";

import { Container } from "@/components/layout/container";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";

const steps = [
  {
    icon: Search,
    title: "Cari Barang",
    description:
      "Telusuri katalog barang temuan yang sudah diverifikasi petugas. Gunakan kata kunci, kategori, atau lokasi tempat barang ditemukan.",
  },
  {
    icon: ClipboardCheck,
    title: "Ajukan Klaim",
    description:
      "Temukan barang Anda? Ajukan klaim dengan menyebutkan ciri khusus yang hanya diketahui pemilik agar petugas dapat memverifikasi.",
  },
  {
    icon: PackageCheck,
    title: "Ambil Barang di Perpustakaan",
    description:
      "Bawa identitas asli dan ambil barang langsung di Meja Layanan Lantai 1 pada jam layanan. Barang tidak dikirim ke alamat pemilik.",
  },
] as const;

export function HowItWorks() {
  return (
    <section
      id="cara-kerja"
      className="scroll-mt-20 border-b border-border/70 py-14 sm:py-18"
    >
      <Container>
        <SectionHeading
          eyebrow="Cara kerja"
          title="Tiga langkah, tanpa proses berbelit"
          description="Dirancang agar barang temuan cepat kembali ke pemiliknya dan setiap klaim tetap dapat dipertanggungjawabkan."
        />

        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {steps.map((step, index) => (
            <li
              key={step.title}
              className="relative flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-[0_1px_2px_rgba(37,37,37,0.04)] sm:p-6"
            >
              <div className="flex items-center justify-between">
                <span className="grid size-10 place-items-center rounded-lg bg-accent text-accent-foreground">
                  <step.icon className="size-5" aria-hidden />
                </span>
                <span className="font-mono text-xs font-medium text-muted-foreground/70">
                  0{index + 1}
                </span>
              </div>
              <div>
                <h3 className="font-heading text-base font-semibold">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {step.description}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <div className="relative mt-6 overflow-hidden rounded-2xl border border-[#f8d3e7] bg-accent">
          <div
            aria-hidden
            className="absolute -top-16 -right-10 size-48 rounded-full border border-[#f8d3e7]"
          />
          <div className="relative flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-primary-strong ring-1 ring-[#f8d3e7]">
                <Megaphone className="size-5" aria-hidden />
              </span>
              <div className="max-w-2xl">
                <p className="text-[11px] font-semibold tracking-[0.14em] text-primary-strong uppercase">
                  Menemukan barang?
                </p>
                <h3 className="mt-1.5 font-heading text-lg font-semibold text-balance sm:text-xl">
                  Laporkan agar cepat kembali ke pemiliknya
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-foreground/70">
                  Serahkan barang ke Meja Layanan Lantai 1 atau laporkan secara
                  digital. Petugas akan memverifikasi laporan sebelum barang
                  tayang di katalog. Hindari menuliskan detail rahasia seperti
                  isi dompet atau nomor kartu di kolom publik.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
              <Button asChild size="lg" className="h-11 rounded-xl px-5">
                <Link href="/report">
                  Laporkan Barang
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="h-11 rounded-xl border-[#f8d3e7] bg-white px-5"
              >
                <Link href="/track">Lacak Laporan</Link>
              </Button>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
