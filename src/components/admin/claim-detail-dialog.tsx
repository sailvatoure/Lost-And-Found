"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  BadgeCheck,
  Building2,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  FileSearch,
  Mail,
  Phone,
  Quote,
  ShieldAlert,
  ShieldCheck,
  User,
} from "lucide-react";

import { reviewClaimAction } from "@/actions/admin";
import { ClaimEvidenceViewer } from "@/components/admin/claim-evidence-viewer";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { DetailDialog } from "@/components/shared/detail-dialog";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/format";
import { itemStatusLabels } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { ItemStatus, OwnershipClaim } from "@/types";

interface ClaimDetailDialogProps {
  claim: OwnershipClaim;
  itemStatus: ItemStatus | null;
  hasOtherApprovedClaim: boolean;
  /** Same-origin admin route for the private evidence object, when registered. */
  evidenceUrl?: string | null;
}

interface Feedback {
  type: "success" | "error";
  message: string;
}

export function ClaimDetailDialog({
  claim,
  itemStatus,
  hasOtherApprovedClaim,
  evidenceUrl,
}: ClaimDetailDialogProps) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [completed, setCompleted] = useState(false);

  const pending = claim.status === "pending" && !completed;
  const itemMissing = itemStatus === null;
  const itemUnavailable = itemStatus !== null && itemStatus !== "available";
  const canApprove =
    pending && !itemMissing && !itemUnavailable && !hasOtherApprovedClaim;

  const blockers: string[] = [];
  if (itemMissing) {
    blockers.push(
      "Data barang yang diklaim tidak ditemukan. Klaim tidak dapat disetujui.",
    );
  } else if (itemUnavailable) {
    blockers.push(
      `Barang saat ini berstatus ${itemStatusLabels[itemStatus]}. Hanya barang berstatus Tersedia yang dapat disetujui.`,
    );
  }
  if (hasOtherApprovedClaim) {
    blockers.push(
      "Sudah ada klaim lain yang disetujui untuk barang ini. Hanya satu klaim yang boleh disetujui per barang.",
    );
  }

  async function handleReview(decision: "approved" | "rejected") {
    const result = await reviewClaimAction({
      id: claim.id,
      decision,
      reviewNote: note,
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
          variant={claim.status === "pending" ? "default" : "outline"}
          size="sm"
          className="h-8"
        >
          {claim.status === "pending" ? "Tinjau" : "Lihat"}
        </Button>
      }
      title="Detail klaim kepemilikan"
      description={`${claim.trackingCode} · diajukan ${formatDateTime(claim.createdAt)}`}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge kind="claim" status={claim.status} />
          <span className="font-mono text-[11px] text-muted-foreground">
            {claim.trackingCode}
          </span>
        </div>

        <section className="rounded-xl border border-border bg-muted/25 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                Barang yang diklaim
              </p>
              <p className="mt-1 text-sm font-medium">{claim.itemName}</p>
              <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                {claim.itemCode}
              </p>
            </div>
            {itemStatus ? (
              <StatusBadge kind="item" status={itemStatus} />
            ) : (
              <span className="text-[11px] font-medium text-destructive">
                Barang tidak ditemukan
              </span>
            )}
          </div>
        </section>

        <dl className="grid gap-3 rounded-xl border border-border p-4 sm:grid-cols-2">
          <DetailField label="Nama pengklaim">
            <span className="inline-flex items-center gap-1.5">
              <User className="size-3.5 text-muted-foreground" aria-hidden />
              {claim.claimantName}
            </span>
          </DetailField>
          <DetailField label="NIM / identitas">
            {claim.studentId ?? "Tidak diisi"}
          </DetailField>
          <DetailField label="Fakultas / unit">
            <span className="inline-flex items-center gap-1.5">
              <Building2
                className="size-3.5 text-muted-foreground"
                aria-hidden
              />
              {claim.faculty}
            </span>
          </DetailField>
          <DetailField label="Tanggal pengajuan">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays
                className="size-3.5 text-muted-foreground"
                aria-hidden
              />
              {formatDateTime(claim.createdAt)}
            </span>
          </DetailField>
          <DetailField label="Email">
            <a
              href={`mailto:${claim.email}`}
              className="inline-flex items-center gap-1.5 break-all text-primary-strong underline-offset-4 hover:underline"
            >
              <Mail className="size-3.5 shrink-0" aria-hidden />
              {claim.email}
            </a>
          </DetailField>
          <DetailField label="Telepon">
            <a
              href={`tel:${claim.phone}`}
              className="inline-flex items-center gap-1.5 text-primary-strong underline-offset-4 hover:underline"
            >
              <Phone className="size-3.5" aria-hidden />
              {claim.phone}
            </a>
          </DetailField>
        </dl>

        <section className="rounded-xl border border-border p-4">
          <h3 className="flex items-center gap-2 text-xs font-semibold">
            <Quote className="size-4" aria-hidden />
            Bukti kepemilikan
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-foreground/90">
            {claim.proofDescription}
          </p>
          {claim.supportingInfo && (
            <div className="mt-3 rounded-lg border border-border bg-muted/30 p-3">
              <p className="text-[10px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                Informasi pendukung
              </p>
              <p className="mt-1 text-sm leading-relaxed text-foreground/90">
                {claim.supportingInfo}
              </p>
            </div>
          )}
        </section>

        {evidenceUrl && (
          <section className="rounded-xl border border-border p-4">
            <h3 className="flex items-center gap-2 text-xs font-semibold">
              <FileSearch className="size-4" aria-hidden />
              Berkas bukti
            </h3>
            <ClaimEvidenceViewer url={evidenceUrl} />
          </section>
        )}

        {pending && (
          <section
            className={cn(
              "rounded-xl border p-4",
              canApprove
                ? "border-[#bfe3ce] bg-[#e8f5ee]"
                : "border-[#f0ddb7] bg-[#fff6e5]",
            )}
          >
            <h3
              className={cn(
                "flex items-center gap-2 text-xs font-semibold",
                canApprove ? "text-[#1f7a4d]" : "text-[#8a5a00]",
              )}
            >
              {canApprove ? (
                <ShieldCheck className="size-4" aria-hidden />
              ) : (
                <ShieldAlert className="size-4" aria-hidden />
              )}
              Aturan persetujuan
            </h3>
            {canApprove ? (
              <p className="mt-1.5 text-xs leading-relaxed text-[#1f7a4d]">
                Barang masih Tersedia dan belum ada klaim lain yang disetujui.
                Klaim ini dapat disetujui.
              </p>
            ) : (
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[#8a5a00]">
                {blockers.map((blocker) => (
                  <li key={blocker}>{blocker}</li>
                ))}
              </ul>
            )}
          </section>
        )}

        {claim.reviewNote && !pending && (
          <section className="rounded-xl border border-border p-4">
            <h3 className="flex items-center gap-2 text-xs font-semibold">
              <BadgeCheck className="size-4" aria-hidden />
              Catatan peninjauan
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-foreground/90">
              {claim.reviewNote}
            </p>
            <p className="mt-2 text-[11px] text-muted-foreground">
              {claim.reviewedBy ?? "Admin Layanan"}
              {claim.reviewedAt
                ? ` · ${formatDateTime(claim.reviewedAt)}`
                : ""}
            </p>
          </section>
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
                htmlFor={`claim-note-${claim.id}`}
                className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase"
              >
                Catatan internal
              </label>
              <Textarea
                id={`claim-note-${claim.id}`}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Contoh: Ciri khusus pada bukti sesuai dengan kondisi barang. Identitas sudah dicocokkan saat pengambilan."
                className="mt-1.5 min-h-20 bg-card"
              />
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                Catatan ini tersimpan pada klaim dan riwayat aktivitas admin.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {canApprove ? (
                <ConfirmationDialog
                  trigger={
                    <Button size="sm" className="h-9">
                      <CheckCircle2 className="size-3.5" aria-hidden />
                      Setujui klaim
                    </Button>
                  }
                  title="Setujui klaim ini?"
                  description={
                    <>
                      Klaim <strong>{claim.trackingCode}</strong> atas barang{" "}
                      <strong>{claim.itemName}</strong> akan disetujui. Barang
                      akan berstatus Siap Diambil, dan klaim pending lain untuk
                      barang yang sama tidak dapat disetujui.
                    </>
                  }
                  confirmLabel="Setujui klaim"
                  onConfirm={() => handleReview("approved")}
                />
              ) : (
                <Button
                  size="sm"
                  className="h-9"
                  disabled
                  title="Klaim tidak dapat disetujui karena barang tidak tersedia atau sudah ada klaim yang disetujui."
                >
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  Setujui klaim
                </Button>
              )}

              <ConfirmationDialog
                trigger={
                  <Button variant="destructive" size="sm" className="h-9">
                    <CircleAlert className="size-3.5" aria-hidden />
                    Tolak klaim
                  </Button>
                }
                title="Tolak klaim ini?"
                description={
                  <>
                    Klaim <strong>{claim.trackingCode}</strong> akan ditolak.
                    Status barang tidak diubah, sehingga barang tetap tersedia
                    bila belum ada klaim yang disetujui.
                  </>
                }
                confirmLabel="Tolak klaim"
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
