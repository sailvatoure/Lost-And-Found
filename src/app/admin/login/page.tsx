import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  ClipboardCheck,
  History,
  ShieldCheck,
} from "lucide-react";

import { AdminLoginForm } from "@/components/admin/login-form";
import { BrandMark } from "@/components/layout/brand-mark";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: "Login Admin",
  description:
    "Halaman masuk portal admin Lost & Found Perpustakaan Pusat UGM. Akses terbatas untuk petugas dengan peran administrator.",
  robots: {
    index: false,
    follow: false,
  },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const highlights = [
  {
    icon: ClipboardCheck,
    title: "Antrean terpusat",
    description: "Laporan barang dan klaim kepemilikan dalam satu tampilan.",
  },
  {
    icon: BadgeCheck,
    title: "Status yang jelas",
    description: "Indikator status membantu petugas memprioritaskan tindakan.",
  },
  {
    icon: History,
    title: "Jejak peninjauan",
    description: "Riwayat aktivitas diturunkan langsung dari data layanan.",
  },
] as const;

function firstValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default function AdminLoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-background">
      <div aria-hidden className="hero-glow pointer-events-none absolute inset-0" />

      <div className="relative mx-auto grid min-h-dvh w-full max-w-6xl lg:grid-cols-[1.02fr_1fr]">
        <aside className="relative hidden overflow-hidden border-r border-[#f8d3e7] bg-[#fff1f8] p-10 lg:flex lg:flex-col lg:justify-between">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-primary/25 blur-3xl"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-32 -left-20 size-72 rounded-full bg-[#ffd6ea]/60 blur-3xl"
          />

          <div className="relative">
            <BrandMark />
          </div>

          <div className="relative max-w-md">
            <p className="inline-flex items-center rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] text-primary-strong uppercase ring-1 ring-[#f8d3e7]">
              Portal admin
            </p>
            <h2 className="mt-5 font-heading text-3xl font-semibold text-balance text-[#3f1229]">
              Ruang kerja petugas layanan.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#6b2a49]">
              Kelola laporan barang temuan, tinjau klaim kepemilikan, dan pantau
              kondisi katalog Perpustakaan Pusat UGM.
            </p>

            <ul className="mt-7 space-y-4">
              {highlights.map((entry) => (
                <li key={entry.title} className="flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white text-primary-strong ring-1 ring-[#f8d3e7]">
                    <entry.icon className="size-4" aria-hidden />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#3f1229]">
                      {entry.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#6b2a49]">
                      {entry.description}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative space-y-1 text-[11px] leading-relaxed text-[#6b2a49]">
            <p className="inline-flex items-center gap-1.5 font-semibold">
              <ShieldCheck className="size-3.5" aria-hidden />
              Akses terbatas untuk administrator terverifikasi
            </p>
            <p>
              {siteConfig.organization} · {siteConfig.serviceDesk}
            </p>
          </div>
        </aside>

        <main className="flex flex-col px-4 py-5 sm:px-6 lg:px-10 lg:py-8">
          <div className="flex items-center justify-between gap-3">
            <div className="lg:hidden">
              <BrandMark />
            </div>
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="ml-auto text-muted-foreground"
            >
              <Link href="/">
                <ArrowLeft className="size-3.5" aria-hidden />
                <span className="hidden sm:inline">Kembali ke situs publik</span>
                <span className="sm:hidden">Kembali</span>
              </Link>
            </Button>
          </div>

          <div className="flex flex-1 items-center justify-center py-8">
            <div className="w-full max-w-md">
              <Suspense fallback={null}>
                <LoginNotice searchParams={searchParams} />
              </Suspense>

              <AdminLoginForm />

              <p className="mt-4 text-center text-[11px] leading-relaxed text-muted-foreground">
                {siteConfig.organization} · Halaman ini tidak diindeks mesin
                pencari.
              </p>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

async function LoginNotice({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  if (firstValue(params.status) !== "logout") return null;

  return (
    <div
      role="status"
      className="mb-4 flex items-start gap-2.5 rounded-lg border border-[#c7dff3] bg-[#eaf3fb] px-3.5 py-3 text-sm text-[#205a8a]"
    >
      <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>
        Anda telah keluar. Sesi admin sudah diakhiri; masuk kembali untuk
        membuka dashboard.
      </p>
    </div>
  );
}
