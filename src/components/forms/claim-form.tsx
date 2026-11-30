"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BadgeCheck,
  CircleAlert,
  ContactRound,
  FileCheck2,
  Info,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from "lucide-react";

import { submitClaimAction } from "@/actions/claim";
import {
  controlAria,
  fieldControlClass,
  fieldTextareaClass,
  FormField,
} from "@/components/forms/form-field";
import { FormSection } from "@/components/forms/form-section";
import { PhotoField } from "@/components/forms/photo-field";
import { SubmissionDialog } from "@/components/forms/submission-dialog";
import { SubmissionSuccess } from "@/components/forms/submission-success";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { ClaimFormState } from "@/types";

const initialState: ClaimFormState = { status: "idle" };

interface ClaimFormProps {
  itemId: string;
  itemName: string;
  itemCode: string;
}

export function ClaimForm({ itemId, itemName, itemCode }: ClaimFormProps) {
  const action = useMemo(
    () => submitClaimAction.bind(null, itemId),
    [itemId],
  );
  const [state, formAction, pending] = useActionState(action, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [reviewSummary, setReviewSummary] = useState<
    Array<{ label: string; value: string }>
  >([]);

  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.status === "error") errorRef.current?.focus();
  }, [state]);

  if (state.status === "success" && state.submission) {
    return (
      <SubmissionSuccess
        variant="claim"
        trackingCode={state.submission.trackingCode}
        itemName={state.submission.itemName}
        createdAt={state.submission.createdAt}
        trackHref={`/track?code=${encodeURIComponent(state.submission.trackingCode)}`}
        secondaryHref={`/catalog`}
        secondaryLabel="Kembali ke katalog"
      />
    );
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!formRef.current?.reportValidity()) return;

    const data = new FormData(formRef.current);
    setReviewSummary([
      { label: "Barang", value: itemName },
      { label: "Kode barang", value: itemCode },
      {
        label: "Pengklaim",
        value: String(data.get("claimantName") ?? ""),
      },
      { label: "Email", value: String(data.get("email") ?? "") },
    ]);
    setDialogOpen(true);
  }

  function confirmSubmit() {
    const form = formRef.current;
    if (!form || pending) return;
    const data = new FormData(form);
    setDialogOpen(false);
    startTransition(() => formAction(data));
  }

  return (
    <>
      <form
        ref={formRef}
        action={formAction}
        onSubmit={handleSubmit}
        className="space-y-5"
      >
        <div className="flex items-start gap-2 rounded-xl border border-border bg-secondary/40 p-4 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-secondary-foreground" aria-hidden />
          <p>
            Isi data dengan benar. Petugas akan membandingkan bukti Anda dengan
            ciri barang yang hanya diketahui pemilik. Kolom bertanda{" "}
            <span className="font-semibold text-destructive">*</span> wajib
            diisi.
          </p>
        </div>

        {state.status === "error" && (
          <div
            ref={errorRef}
            tabIndex={-1}
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-[#f5c6c0] bg-[#fdecea] px-4 py-3 text-sm text-[#b42318] outline-none"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>{state.message}</p>
          </div>
        )}

        <FormSection
          id="claimant"
          number="01"
          title="Identitas pengklaim"
          description="Gunakan identitas resmi yang dapat ditunjukkan saat pengambilan barang."
          icon={ContactRound}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="claimantName"
              label="Nama lengkap"
              error={errors.claimantName}
              required
            >
              <input
                id="claimantName"
                name="claimantName"
                type="text"
                required
                minLength={3}
                maxLength={80}
                autoComplete="name"
                placeholder="Sesuai KTM atau KTP"
                className={fieldControlClass}
                {...controlAria("claimantName", errors.claimantName)}
              />
            </FormField>

            <FormField
              id="studentId"
              label="NIM / nomor identitas"
              error={errors.studentId}
              optional
            >
              <input
                id="studentId"
                name="studentId"
                type="text"
                maxLength={40}
                placeholder="Contoh: 22/501234/PA/12345"
                className={fieldControlClass}
                {...controlAria("studentId", errors.studentId)}
              />
            </FormField>

            <FormField
              id="faculty"
              label="Fakultas / unit asal"
              error={errors.faculty}
              required
              className="sm:col-span-2"
            >
              <input
                id="faculty"
                name="faculty"
                type="text"
                required
                maxLength={100}
                placeholder="Contoh: Fakultas Teknik"
                className={fieldControlClass}
                {...controlAria("faculty", errors.faculty)}
              />
            </FormField>
          </div>
        </FormSection>

        <FormSection
          id="contact"
          number="02"
          title="Kontak"
          description="Email dan nomor telepon dipakai petugas untuk mengonfirmasi klaim. Keduanya tidak ditampilkan publik."
          icon={Mail}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="claimEmail"
              label="Email"
              error={errors.email}
              required
            >
              <input
                id="claimEmail"
                name="email"
                type="email"
                required
                maxLength={120}
                autoComplete="email"
                placeholder="nama@mail.ugm.ac.id"
                className={fieldControlClass}
                {...controlAria("claimEmail", errors.email)}
              />
            </FormField>

            <FormField
              id="claimPhone"
              label="Nomor telepon"
              error={errors.phone}
              required
            >
              <input
                id="claimPhone"
                name="phone"
                type="tel"
                required
                minLength={8}
                maxLength={24}
                autoComplete="tel"
                placeholder="0812-3456-7890"
                className={fieldControlClass}
                {...controlAria("claimPhone", errors.phone)}
              />
            </FormField>
          </div>
          <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <LockKeyhole className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Salah satu kontak ini juga diperlukan untuk membuka status klaim di
            halaman Lacak Laporan.
          </p>
        </FormSection>

        <FormSection
          id="evidence"
          number="03"
          title="Bukti kepemilikan"
          description="Jelaskan ciri yang tidak tampil di katalog publik agar petugas dapat menilai klaim Anda."
          icon={FileCheck2}
        >
          <div className="grid gap-4">
            <FormField
              id="proofDescription"
              label="Ciri khusus dan bukti kepemilikan"
              error={errors.proofDescription}
              hint="Minimal 20 karakter. Sebutkan isi, tanda khusus, atau riwayat kehilangan."
              required
            >
              <textarea
                id="proofDescription"
                name="proofDescription"
                required
                minLength={20}
                maxLength={1000}
                rows={5}
                placeholder="Contoh: dompet berisi kartu perpustakaan atas nama saya, ada goresan di bagian dalam, dan saya dapat menyebutkan isi dompet lainnya."
                className={fieldTextareaClass}
                {...controlAria("proofDescription", errors.proofDescription, "Minimal 20 karakter. Sebutkan isi, tanda khusus, atau riwayat kehilangan.")}
              />
            </FormField>

            <FormField
              id="supportingInfo"
              label="Informasi pendukung"
              error={errors.supportingInfo}
              hint="Opsional. Misalnya dokumen lain yang dapat Anda tunjukkan di meja layanan."
              optional
            >
              <textarea
                id="supportingInfo"
                name="supportingInfo"
                maxLength={600}
                rows={3}
                placeholder="Contoh: saya dapat menunjukkan foto barang saat digunakan atau email konfirmasi pembelian."
                className={fieldTextareaClass}
                {...controlAria("supportingInfo", errors.supportingInfo, "Opsional. Misalnya dokumen lain yang dapat Anda tunjukkan di meja layanan.")}
              />
            </FormField>

            <div>
              <p className="mb-2 text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                Bukti pendukung <span className="normal-case tracking-normal">(opsional)</span>
              </p>
              <PhotoField
                id="claim-evidence"
                name="evidence"
                title="Pilih bukti kepemilikan"
                hint="JPG, PNG, atau WebP · maksimal 5 MB"
                note="Bukti hanya dapat dibaca petugas dan disimpan di penyimpanan privat. Jangan unggah foto KTP atau dokumen sensitif."
                error={errors.evidence}
              />
            </div>

            <p className="flex items-start gap-2 rounded-lg bg-accent px-3 py-2.5 text-xs leading-relaxed text-foreground/80">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Jangan mengunggah foto KTP atau dokumen sensitif melalui formulir
              ini. Tunjukkan dokumen asli langsung di meja layanan jika diminta.
            </p>
          </div>
        </FormSection>

        <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <BadgeCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Status awal klaim adalah{" "}
            <span className="font-medium text-foreground">menunggu peninjauan</span>.
            Klaim yang disetujui berarti barang dapat diambil langsung di Meja
            Layanan Lantai 1 — tidak ada layanan pengiriman.
          </p>
          <Button
            type="submit"
            size="lg"
            disabled={pending}
            className="mt-4 h-11 w-full sm:w-auto"
          >
            {pending && <Spinner className="size-4" />}
            {pending ? "Mengirim klaim…" : "Tinjau & kirim klaim"}
          </Button>
        </div>
      </form>

      <SubmissionDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="Kirim klaim kepemilikan?"
        description="Periksa kembali data dan bukti yang Anda tulis. Klaim akan ditinjau petugas sebelum barang diserahkan."
        confirmLabel="Kirim klaim"
        summary={reviewSummary}
        warning="Klaim yang disetujui tidak otomatis mengirim barang. Pengambilan dilakukan langsung di Meja Layanan Lantai 1 dengan identitas asli."
        onConfirm={confirmSubmit}
      />
    </>
  );
}
