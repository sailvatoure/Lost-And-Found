"use client";

import Link from "next/link";
import { useState } from "react";
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  PackageCheck,
  Truck,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";

interface SubmissionSuccessProps {
  variant: "report" | "claim";
  trackingCode: string;
  itemName: string;
  createdAt: string;
  trackHref: string;
  secondaryHref: string;
  secondaryLabel: string;
}

export function SubmissionSuccess({
  variant,
  trackingCode,
  itemName,
  createdAt,
  trackHref,
  secondaryHref,
  secondaryLabel,
}: SubmissionSuccessProps) {
  const [copied, setCopied] = useState(false);
  const isReport = variant === "report";

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(trackingCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section
      role="status"
      aria-live="polite"
      className="overflow-hidden rounded-xl border border-[#bfe3ce] bg-card shadow-[0_1px_2px_rgba(37,37,37,0.04)]"
    >
      <div className="border-b border-[#d9efe2] bg-[#e8f5ee] p-5 sm:p-6">
        <span className="grid size-11 place-items-center rounded-xl bg-white text-[#1f7a4d] ring-1 ring-[#bfe3ce]">
          <CheckCircle2 className="size-5" aria-hidden />
        </span>
        <p className="mt-4 text-[11px] font-semibold tracking-[0.14em] text-[#1f7a4d] uppercase">
          Pengajuan diterima
        </p>
        <h2 className="mt-1 font-heading text-xl font-semibold text-balance">
          {isReport ? "Laporan berhasil dikirim" : "Klaim berhasil dikirim"}
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-foreground/70">
          {isReport
            ? "Laporan Anda sudah masuk antrean verifikasi petugas. Barang baru akan tampil di katalog setelah laporan disetujui — laporan ini belum diverifikasi."
            : "Klaim Anda menunggu peninjauan petugas. Bukti kepemilikan akan diverifikasi sebelum barang diserahkan."}
        </p>
      </div>

      <div className="space-y-5 p-5 sm:p-6">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
            Kode pelacakan
          </p>
          <div className="mt-2 flex flex-col gap-2 rounded-xl border border-dashed border-[#bfe3ce] bg-[#f6fbf8] p-3 sm:flex-row sm:items-center sm:justify-between">
            <code className="font-mono text-lg font-semibold tracking-wide text-foreground">
              {trackingCode}
            </code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 gap-1.5 bg-white"
              onClick={copyCode}
            >
              {copied ? (
                <Check className="size-3.5" aria-hidden />
              ) : (
                <Copy className="size-3.5" aria-hidden />
              )}
              {copied ? "Tersalin" : "Salin kode"}
            </Button>
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarClock className="size-3.5 shrink-0" aria-hidden />
            Dikirim {formatDateTime(createdAt)} · {itemName}
          </p>
        </div>

        <div className="rounded-lg bg-muted px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
          <p className="flex items-center gap-1.5 font-medium text-foreground">
            <KeyRound className="size-3.5" aria-hidden />
            Simpan kode ini
          </p>
          <p className="mt-1">
            Kode dan kontak yang Anda pakai diperlukan untuk membuka status di
            halaman Lacak Laporan. Jangan bagikan kode kepada orang lain.
          </p>
        </div>

        <div>
          <p className="text-sm font-semibold">Langkah berikutnya</p>
          <ol className="mt-2 space-y-2 text-sm text-muted-foreground">
            <li className="flex items-start gap-2">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-secondary font-mono text-[10px] font-semibold text-secondary-foreground">
                1
              </span>
              {isReport
                ? "Petugas memeriksa laporan dan mencocokkannya dengan barang yang diserahkan."
                : "Petugas memverifikasi identitas dan bukti kepemilikan Anda."}
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-secondary font-mono text-[10px] font-semibold text-secondary-foreground">
                2
              </span>
              Pantau status kapan saja menggunakan kode pelacakan dan kontak
              Anda.
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-secondary font-mono text-[10px] font-semibold text-secondary-foreground">
                3
              </span>
              {isReport
                ? "Jika disetujui, barang akan tayang di katalog dan dapat diklaim pemiliknya."
                : "Jika disetujui, ambil barang langsung di Meja Layanan Lantai 1 dengan identitas asli."}
            </li>
          </ol>
        </div>

        {!isReport && (
          <p className="flex items-start gap-2 rounded-lg bg-accent px-3 py-2.5 text-xs leading-relaxed text-foreground/80 ring-1 ring-[#f8d3e7]">
            <Truck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Barang hanya dapat diambil langsung di Perpustakaan Pusat UGM.
            Tidak tersedia layanan pengiriman.
          </p>
        )}

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild className="h-10">
            <Link href={trackHref}>
              <PackageCheck className="size-4" aria-hidden />
              Lacak status
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-10 bg-background">
            <Link href={secondaryHref}>{secondaryLabel}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
