"use client";

import { useActionState, useEffect, useRef } from "react";
import {
  CalendarClock,
  CircleAlert,
  ClipboardCheck,
  FileSearch,
  Info,
  KeyRound,
  MapPin,
  PackageCheck,
  ShieldCheck,
  Truck,
} from "lucide-react";

import { trackApplicationAction } from "@/actions/track";
import {
  controlAria,
  fieldControlClass,
  FormField,
} from "@/components/forms/form-field";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { siteConfig } from "@/config/site";
import { formatDateTime } from "@/lib/format";
import { itemStatusLabels } from "@/lib/labels";
import type {
  ClaimStatus,
  ReportStatus,
  TrackFormState,
} from "@/types";

const initialState: TrackFormState = { status: "idle" };

interface TrackFormProps {
  defaultCode?: string;
}

export function TrackForm({ defaultCode }: TrackFormProps) {
  const [state, formAction, pending] = useActionState(
    trackApplicationAction,
    initialState,
  );
  const errorRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLElement>(null);

  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.status === "error") errorRef.current?.focus();
    if (state.status === "success" && state.result) {
      resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      resultRef.current?.focus({ preventScroll: true });
    }
  }, [state]);

  const result = state.result;

  return (
    <div className="space-y-5">
      <form
        action={formAction}
        className="rounded-xl border border-border bg-card p-5 shadow-[0_1px_2px_rgba(37,37,37,0.04)] sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
            <KeyRound className="size-4.5" aria-hidden />
          </span>
          <div>
            <h2 className="font-heading text-base font-semibold">
              Masukkan kode pelacakan
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Gunakan kode yang tampil setelah laporan atau klaim berhasil
              dikirim, lalu cocokkan dengan kontak yang Anda pakai.
            </p>
          </div>
        </div>

        {state.status === "error" && (
          <div
            ref={errorRef}
            tabIndex={-1}
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#f5c6c0] bg-[#fdecea] px-3.5 py-3 text-sm text-[#b42318] outline-none"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>{state.message}</p>
          </div>
        )}

        <div className="mt-5 grid gap-4">
          <FormField
            id="track-code"
            label="Kode pelacakan"
            error={errors.code}
            hint="Format: RPT-2026-0091 untuk laporan atau CLM-2026-0031 untuk klaim."
            required
          >
            <input
              id="track-code"
              name="code"
              type="text"
              required
              maxLength={30}
              defaultValue={defaultCode}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="RPT-2026-0091"
              className={`${fieldControlClass} font-mono tracking-wide uppercase`}
              {...controlAria("track-code", errors.code, "Format: RPT-2026-0091 untuk laporan atau CLM-2026-0031 untuk klaim.")}
            />
          </FormField>

          <FormField
            id="track-contact"
            label="Email atau nomor telepon"
            error={errors.contact}
            hint="Gunakan kontak yang sama saat mengirim. Klaim selalu dilacak dengan email yang Anda isi."
            required
          >
            <input
              id="track-contact"
              name="contact"
              type="text"
              required
              maxLength={120}
              autoComplete="email"
              placeholder="nama@mail.ugm.ac.id atau 0812-3456-7890"
              className={fieldControlClass}
              {...controlAria("track-contact", errors.contact, "Gunakan kontak yang sama saat mengirim. Klaim selalu dilacak dengan email yang Anda isi.")}
            />
          </FormField>

          <Button type="submit" disabled={pending} className="h-10 sm:w-fit">
            {pending && <Spinner className="size-4" />}
            {pending ? "Mencari status…" : "Cek status pengajuan"}
          </Button>
        </div>
      </form>

      {result && (
        <section
          ref={resultRef}
          tabIndex={-1}
          aria-labelledby="track-result-title"
          aria-live="polite"
          className="scroll-mt-24 rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(37,37,37,0.04)] outline-none"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                <FileSearch className="size-4.5" aria-hidden />
              </span>
              <div>
                <p className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                  Hasil pelacakan
                </p>
                <h2
                  id="track-result-title"
                  className="mt-1 font-heading text-lg font-semibold text-balance"
                >
                  {result.itemName}
                </h2>
              </div>
            </div>
            {result.kind === "report" ? (
              <StatusBadge
                kind="report"
                status={result.status as ReportStatus}
              />
            ) : (
              <StatusBadge
                kind="claim"
                status={result.status as ClaimStatus}
              />
            )}
          </div>

          <div className="space-y-5 p-5 sm:p-6">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Kode pelacakan
                </dt>
                <dd className="mt-1 font-mono text-sm font-medium">
                  {result.trackingCode}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Jenis pengajuan
                </dt>
                <dd className="mt-1 flex items-center gap-1.5 text-sm">
                  <ClipboardCheck className="size-3.5 text-muted-foreground" aria-hidden />
                  {result.kind === "report"
                    ? "Laporan barang temuan"
                    : "Klaim kepemilikan"}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Tanggal pengajuan
                </dt>
                <dd className="mt-1 flex items-center gap-1.5 text-sm">
                  <CalendarClock className="size-3.5 text-muted-foreground" aria-hidden />
                  {formatDateTime(result.submittedAt)}
                </dd>
              </div>
              {result.itemCode && (
                <div>
                  <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                    Kode barang
                  </dt>
                  <dd className="mt-1 font-mono text-sm">{result.itemCode}</dd>
                </div>
              )}
              {result.kind === "claim" &&
                result.status === "approved" &&
                result.itemStatus && (
                  <div>
                    <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                      Status pengambilan
                    </dt>
                    <dd className="mt-1 flex items-center gap-1.5 text-sm">
                      <PackageCheck
                        className="size-3.5 text-muted-foreground"
                        aria-hidden
                      />
                      {itemStatusLabels[result.itemStatus]}
                    </dd>
                  </div>
                )}
            </dl>

            <div className="rounded-lg border border-border bg-muted/40 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold">
                <Info className="size-3.5 text-muted-foreground" aria-hidden />
                Informasi status
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {result.statusMessage}
              </p>
            </div>

            {result.reviewNote && (
              <div className="rounded-lg border border-border bg-muted/40 p-4">
                <p className="flex items-center gap-1.5 text-xs font-semibold">
                  <ClipboardCheck
                    className="size-3.5 text-muted-foreground"
                    aria-hidden
                  />
                  Catatan petugas
                </p>
                <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
                  {result.reviewNote}
                </p>
              </div>
            )}

            {result.canCollect && (
              <div className="rounded-lg border border-[#f8d3e7] bg-accent p-4">
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                  <PackageCheck className="size-4" aria-hidden />
                  Instruksi pengambilan
                </p>
                <p className="mt-2 flex items-start gap-1.5 text-sm leading-relaxed text-foreground/80">
                  <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {siteConfig.serviceDesk}, {siteConfig.organization}
                </p>
                <p className="mt-1 pl-5 text-xs leading-relaxed text-foreground/60">
                  {siteConfig.address}
                </p>
                <p className="mt-3 flex items-start gap-2 rounded-lg bg-white px-3 py-2.5 text-xs leading-relaxed text-foreground/80 ring-1 ring-[#f8d3e7]">
                  <Truck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  Barang hanya dapat diambil langsung di Perpustakaan Pusat UGM.
                  Tidak tersedia layanan pengiriman.
                </p>
              </div>
            )}

            <p className="flex items-start gap-2 border-t border-border/70 pt-4 text-xs leading-relaxed text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Halaman ini tidak menampilkan kontak, isi bukti, atau catatan
              internal petugas. Catatan di atas hanya yang ditujukan untuk
              Anda. Simpan kode pelacakan Anda dengan aman.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
