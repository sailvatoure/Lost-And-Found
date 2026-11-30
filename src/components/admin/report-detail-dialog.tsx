"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  FileText,
  LockKeyhole,
  MapPin,
  User,
} from "lucide-react";

import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { DetailDialog } from "@/components/shared/detail-dialog";
import { ItemVisual } from "@/components/shared/item-visual";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { reviewReportAction } from "@/actions/admin";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  categoryLabels,
  finderTypeLabels,
} from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { FoundItemReport } from "@/types";

interface ReportDetailDialogProps {
  report: FoundItemReport;
  linkedItemCode?: string | null;
}

interface Feedback {
  type: "success" | "error";
  message: string;
}

export function ReportDetailDialog({
  report,
  linkedItemCode,
}: ReportDetailDialogProps) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [storageLocation, setStorageLocation] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [completed, setCompleted] = useState(false);

  const hasPhoto = Boolean(report.photoUrl);
  const pending = report.status === "pending" && !completed;

  async function handleReview(decision: "approved" | "rejected") {
    const result = await reviewReportAction({
      id: report.id,
      decision,
      reviewNote: note,
      storageLocation,
    });

    if (!result.ok) {
      setFeedback({ type: "error", message: result.message });
      return;
    }

    setFeedback({ type: "success", message: result.message });
    setCompleted(true);
    router.refresh();
  }

  return (
    <DetailDialog
      trigger={
        <Button
          variant={report.status === "pending" ? "default" : "outline"}
          size="sm"
          className="h-8"
        >
          {report.status === "pending" ? "Tinjau" : "Lihat"}
        </Button>
      }
      title="Detail laporan temuan"
      description={`${report.trackingCode} · dikirim ${formatDateTime(report.createdAt)}`}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge kind="report" status={report.status} />
          {report.itemId && (
            <span className="font-mono text-[11px] text-muted-foreground">
              Barang: {linkedItemCode ?? report.itemId}
            </span>
          )}
        </div>

        <div className="relative aspect-16/9 w-full overflow-hidden rounded-xl border border-border bg-muted">
          {hasPhoto ? (
            <Image
              src={report.photoUrl as string}
              alt={`Foto ${report.itemName}`}
              fill
              unoptimized
              className="object-contain"
            />
          ) : (
            <ItemVisual
              category={report.category}
              code={report.trackingCode}
              className="aspect-auto h-full"
            />
          )}
        </div>
        {!hasPhoto && (
          <p className="-mt-2 text-[11px] text-muted-foreground">
            Pelapor tidak melampirkan foto. Gunakan ciri khusus di bawah untuk
            verifikasi.
          </p>
        )}

        <dl className="grid gap-3 rounded-xl border border-border bg-muted/25 p-4 sm:grid-cols-2">
          <DetailField label="Nama barang">{report.itemName}</DetailField>
          <DetailField label="Kategori">
            {categoryLabels[report.category]}
          </DetailField>
          <DetailField label="Lokasi ditemukan">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-3.5 text-muted-foreground" aria-hidden />
              {report.locationFound}
            </span>
          </DetailField>
          <DetailField label="Tanggal ditemukan">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays
                className="size-3.5 text-muted-foreground"
                aria-hidden
              />
              {formatDate(report.dateFound)}
            </span>
          </DetailField>
          <DetailField label="Pelapor">
            <span className="inline-flex items-center gap-1.5">
              <User className="size-3.5 text-muted-foreground" aria-hidden />
              {report.finderName}
            </span>
          </DetailField>
          <DetailField label="Peran pelapor">
            {finderTypeLabels[report.finderType]}
          </DetailField>
          <DetailField label="Kontak pelapor">
            <span className="break-all">{report.finderContact}</span>
          </DetailField>
          <DetailField label="Tanggal laporan">
            {formatDateTime(report.createdAt)}
          </DetailField>
        </dl>

        <Section
          title="Deskripsi publik"
          icon={<FileText className="size-4" aria-hidden />}
        >
          <p className="text-sm leading-relaxed text-foreground/90">
            {report.description}
          </p>
        </Section>

        <Section
          title="Ciri khusus — hanya untuk petugas"
          icon={<LockKeyhole className="size-4" aria-hidden />}
          className="border-[#f0ddb7] bg-[#fff6e5]"
          titleClassName="text-[#8a5a00]"
        >
          <p className="text-sm leading-relaxed text-[#6b4a10]">
            {report.privateDescription}
          </p>
          <p className="mt-2 text-[11px] leading-relaxed text-[#8a5a00]">
            Jangan menyalin ciri khusus ini ke deskripsi publik atau katalog.
          </p>
        </Section>

        {report.reviewNote && !pending && (
          <Section
            title="Catatan peninjauan"
            icon={<CheckCircle2 className="size-4" aria-hidden />}
          >
            <p className="text-sm leading-relaxed text-foreground/90">
              {report.reviewNote}
            </p>
            <p className="mt-2 text-[11px] text-muted-foreground">
              {report.reviewedBy ?? "Admin Layanan"}
              {report.reviewedAt
                ? ` · ${formatDateTime(report.reviewedAt)}`
                : ""}
            </p>
          </Section>
        )}

        {feedback && (
          <div
            role={feedback.type === "error" ? "alert" : "status"}
            className={cn(
              "flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm",
              feedback.type === "error"
                ? "border-[#f5c6c0] bg-[#fdecea] text-[#b42318]"
                : "border-[#bfe3ce] bg-[#e8f5ee] text-[#1f7a4d]",
            )}
          >
            {feedback.type === "error" ? (
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            ) : (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
            )}
            <p>{feedback.message}</p>
          </div>
        )}

        {completed && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">
              Data pada tabel sudah diperbarui.
            </p>
            <DialogClose asChild>
              <Button size="sm" variant="outline" className="h-8">
                Tutup
              </Button>
            </DialogClose>
          </div>
        )}

        {pending && (
          <div className="space-y-3 rounded-xl border border-border p-4">
            <div>
              <label
                htmlFor={`report-note-${report.id}`}
                className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase"
              >
                Catatan internal
              </label>
              <Textarea
                id={`report-note-${report.id}`}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Contoh: Ciri khusus sesuai dengan barang yang diserahkan. Barang disimpan di Lemari A."
                className="mt-1.5 min-h-20 bg-card"
              />
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                Catatan ini tersimpan pada laporan dan riwayat aktivitas admin.
              </p>
            </div>

            <div>
              <label
                htmlFor={`report-storage-${report.id}`}
                className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase"
              >
                Lokasi penyimpanan (opsional)
              </label>
              <Input
                id={`report-storage-${report.id}`}
                value={storageLocation}
                onChange={(event) => setStorageLocation(event.target.value)}
                placeholder="Rak Barang — Meja Layanan Lantai 1"
                className="mt-1.5 bg-card"
              />
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                Digunakan saat laporan disetujui. Kosongkan untuk memakai lokasi
                default meja layanan.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <ConfirmationDialog
                trigger={
                  <Button size="sm" className="h-9">
                    <CheckCircle2 className="size-3.5" aria-hidden />
                    Setujui laporan
                  </Button>
                }
                title="Setujui laporan ini?"
                description={
                  <>
                    Laporan <strong>{report.trackingCode}</strong> akan
                    disetujui dan barang <strong>{report.itemName}</strong>{" "}
                    dibuat di katalog publik dengan status Tersedia. Pastikan
                    ciri khusus sudah dicocokkan.
                  </>
                }
                confirmLabel="Setujui dan terbitkan"
                onConfirm={() => handleReview("approved")}
              />

              <ConfirmationDialog
                trigger={
                  <Button variant="destructive" size="sm" className="h-9">
                    <CircleAlert className="size-3.5" aria-hidden />
                    Tolak laporan
                  </Button>
                }
                title="Tolak laporan ini?"
                description={
                  <>
                    Laporan <strong>{report.trackingCode}</strong> akan ditolak
                    dan tidak ada barang yang dibuat di katalog. Catatan
                    internal tetap tersimpan untuk riwayat.
                  </>
                }
                confirmLabel="Tolak laporan"
                destructive
                onConfirm={() => handleReview("rejected")}
              />
            </div>
          </div>
        )}
      </div>
    </DetailDialog>
  );
}

function DetailField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="mt-1 text-sm text-foreground/90">{children}</dd>
    </div>
  );
}

function Section({
  title,
  icon,
  children,
  className,
  titleClassName,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
  className?: string;
  titleClassName?: string;
}) {
  return (
    <section className={cn("rounded-xl border border-border p-4", className)}>
      <h3
        className={cn(
          "flex items-center gap-2 text-xs font-semibold",
          titleClassName,
        )}
      >
        {icon}
        {title}
      </h3>
      <div className="mt-2">{children}</div>
    </section>
  );
}
