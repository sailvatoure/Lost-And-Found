import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  KeyRound,
  ListChecks,
  MailQuestion,
  SearchCheck,
  ShieldCheck,
} from "lucide-react";

import { TrackForm } from "@/components/forms/track-form";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: "Lacak Laporan",
  description:
    "Pantau status laporan barang temuan dan klaim kepemilikan pada layanan Lost & Found Perpustakaan Pusat UGM.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const flow = [
  {
    icon: KeyRound,
    title: "Masukkan kode dan kontak",
    description:
      "Kode pelacakan dikombinasikan dengan kontak yang Anda pakai saat mengirim: email atau nomor telepon untuk laporan, dan email untuk klaim.",
  },
  {
    icon: SearchCheck,
    title: "Lihat status terbaru",
    description:
      "Status menunjukkan apakah pengajuan masih ditinjau, disetujui, atau ditolak.",
  },
  {
    icon: ListChecks,
    title: "Ikuti langkah berikutnya",
    description:
      "Jika klaim disetujui, instruksi pengambilan barang langsung di meja layanan akan ditampilkan.",
  },
] as const;

function firstValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default function TrackPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Beranda", href: "/" },
          { label: "Lacak Laporan" },
        ]}
        eyebrow="Status pengajuan"
        title="Lacak Laporan & Klaim"
        description="Pantau proses verifikasi laporan barang temuan dan peninjauan klaim kepemilikan menggunakan kode pelacakan Anda."
        actions={
          <Button asChild variant="outline" className="h-10 rounded-xl px-4">
            <Link href="/catalog">Lihat katalog</Link>
          </Button>
        }
      />

      <Container className="py-8 sm:py-10">
        <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-start lg:gap-8">
          <Suspense fallback={<TrackFallback />}>
            <TrackContent searchParams={searchParams} />
          </Suspense>

          <aside className="space-y-5 lg:sticky lg:top-24">
            <section className="rounded-xl border border-border bg-card p-5">
              <h2 className="font-heading text-base font-semibold">
                Cara kerja pelacakan
              </h2>
              <ol className="mt-4 space-y-4">
                {flow.map((entry, index) => (
                  <li key={entry.title} className="flex items-start gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent font-mono text-[11px] font-semibold text-accent-foreground">
                      0{index + 1}
                    </span>
                    <div>
                      <p className="flex items-center gap-1.5 text-sm font-medium">
                        <entry.icon
                          className="size-3.5 text-muted-foreground"
                          aria-hidden
                        />
                        {entry.title}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        {entry.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <section className="rounded-xl border border-border bg-card p-5">
              <p className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                Format kode
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <code className="rounded-md bg-muted px-2.5 py-1.5 font-mono text-xs">
                  RPT-2026-0091
                </code>
                <code className="rounded-md bg-muted px-2.5 py-1.5 font-mono text-xs">
                  CLM-2026-0031
                </code>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                <span className="font-mono">RPT-</span> untuk laporan barang
                temuan, <span className="font-mono">CLM-</span> untuk klaim
                kepemilikan.
              </p>
            </section>

            <section className="flex items-start gap-2 rounded-xl border border-[#f8d3e7] bg-accent p-4 text-xs leading-relaxed text-foreground/80">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Kode pelacakan saja tidak cukup untuk membuka status. Kontak yang
              Anda masukkan harus sama dengan yang dipakai saat mengirim.
            </section>

            <section className="flex items-start gap-3 rounded-xl border border-border bg-card p-5 text-xs leading-relaxed text-muted-foreground">
              <MailQuestion className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p>
                Kehilangan kode pelacakan? Hubungi{" "}
                <a
                  href={`mailto:${siteConfig.email}`}
                  className="font-medium text-primary-strong underline-offset-2 hover:underline"
                >
                  {siteConfig.email}
                </a>{" "}
                dengan menyebutkan nama dan perkiraan tanggal pengajuan.
              </p>
            </section>
          </aside>
        </div>
      </Container>
    </>
  );
}

async function TrackContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const code = firstValue(params.code)?.trim().toUpperCase();

  return (
    <div className="min-w-0">
      <TrackForm defaultCode={code} />
    </div>
  );
}

function TrackFallback() {
  return (
    <div aria-busy="true" className="rounded-xl border border-border bg-card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <Skeleton className="size-10 shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-3 w-full max-w-sm" />
        </div>
      </div>
      <div className="mt-5 grid gap-4">
        <Skeleton className="h-10 w-full rounded-lg" />
        <Skeleton className="h-10 w-full rounded-lg" />
        <Skeleton className="h-10 w-44 rounded-lg" />
      </div>
    </div>
  );
}
