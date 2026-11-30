"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import {
  CircleAlert,
  ClipboardList,
  ContactRound,
  FileText,
  ImagePlus,
  MapPin,
  ShieldCheck,
  Tag,
} from "lucide-react";

import { submitReportAction } from "@/actions/report";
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
import { todayInJakarta } from "@/lib/format";
import {
  categoryLabels,
  finderTypeLabels,
  locationLabels,
} from "@/lib/labels";
import {
  FINDER_TYPES,
  ITEM_CATEGORIES,
  LIBRARY_LOCATIONS,
  type ReportFormState,
} from "@/types";

const initialState: ReportFormState = { status: "idle" };

export function ReportForm() {
  const [state, formAction, pending] = useActionState(
    submitReportAction,
    initialState,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [reviewSummary, setReviewSummary] = useState<
    Array<{ label: string; value: string }>
  >([]);
  // Resolved after mount so the prerender never reads the current time.
  const dateRef = useRef<HTMLInputElement>(null);

  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (dateRef.current) dateRef.current.max = todayInJakarta();
  }, []);

  useEffect(() => {
    if (state.status === "error") errorRef.current?.focus();
  }, [state]);

  if (state.status === "success" && state.submission) {
    return (
      <SubmissionSuccess
        variant="report"
        trackingCode={state.submission.trackingCode}
        itemName={state.submission.itemName}
        createdAt={state.submission.createdAt}
        trackHref={`/track?code=${encodeURIComponent(state.submission.trackingCode)}`}
        secondaryHref="/catalog"
        secondaryLabel="Lihat katalog"
      />
    );
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!formRef.current?.reportValidity()) return;

    // Snapshot the visible values so the review dialog never reads the form
    // ref during render.
    const data = new FormData(formRef.current);
    setReviewSummary([
      { label: "Pelapor", value: String(data.get("finderName") ?? "") },
      { label: "Kontak", value: String(data.get("finderContact") ?? "") },
      { label: "Barang", value: String(data.get("itemName") ?? "") },
      {
        label: "Tanggal ditemukan",
        value: String(data.get("dateFound") ?? ""),
      },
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
          <ClipboardList className="mt-0.5 size-4 shrink-0 text-secondary-foreground" aria-hidden />
          <p>
            Kolom bertanda <span className="font-semibold text-destructive">*</span> wajib
            diisi. Laporan akan diverifikasi petugas sebelum barang tayang di
            katalog.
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
          id="reporter"
          number="01"
          title="Informasi pelapor"
          description="Kami menggunakan data ini hanya untuk menghubungi Anda bila laporan perlu dikonfirmasi."
          icon={ContactRound}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="finderName"
              label="Nama lengkap"
              error={errors.finderName}
              hint="Sesuai identitas yang dapat diverifikasi petugas."
              required
            >
              <input
                id="finderName"
                name="finderName"
                type="text"
                required
                minLength={3}
                maxLength={80}
                autoComplete="name"
                placeholder="Contoh: Aulia Rahmadani"
                className={fieldControlClass}
                {...controlAria("finderName", errors.finderName, "Sesuai identitas yang dapat diverifikasi petugas.")}
              />
            </FormField>

            <FormField
              id="finderType"
              label="Peran Anda"
              error={errors.finderType}
              required
            >
              <select
                id="finderType"
                name="finderType"
                required
                defaultValue=""
                className={fieldControlClass}
                {...controlAria("finderType", errors.finderType)}
              >
                <option value="" disabled>
                  Pilih peran
                </option>
                {FINDER_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {finderTypeLabels[type]}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              id="finderContact"
              label="Email atau nomor telepon"
              error={errors.finderContact}
              hint="Dipakai juga untuk membuka status di halaman Lacak Laporan."
              required
              className="sm:col-span-2"
            >
              <input
                id="finderContact"
                name="finderContact"
                type="text"
                required
                minLength={8}
                maxLength={80}
                autoComplete="email"
                placeholder="nama@mail.ugm.ac.id atau 0812-3456-7890"
                className={fieldControlClass}
                {...controlAria("finderContact", errors.finderContact, "Dipakai juga untuk membuka status di halaman Lacak Laporan.")}
              />
            </FormField>
          </div>
        </FormSection>

        <FormSection
          id="item"
          number="02"
          title="Detail barang temuan"
          description="Tulis informasi umum yang aman ditampilkan di katalog publik."
          icon={Tag}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="itemName"
              label="Nama barang"
              error={errors.itemName}
              required
              className="sm:col-span-2"
            >
              <input
                id="itemName"
                name="itemName"
                type="text"
                required
                minLength={3}
                maxLength={100}
                placeholder="Contoh: Dompet kulit cokelat"
                className={fieldControlClass}
                {...controlAria("itemName", errors.itemName)}
              />
            </FormField>

            <FormField
              id="category"
              label="Kategori"
              error={errors.category}
              required
            >
              <select
                id="category"
                name="category"
                required
                defaultValue=""
                className={fieldControlClass}
                {...controlAria("category", errors.category)}
              >
                <option value="" disabled>
                  Pilih kategori
                </option>
                {ITEM_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {categoryLabels[category]}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              id="dateFound"
              label="Tanggal ditemukan"
              error={errors.dateFound}
              required
            >
              <input
                ref={dateRef}
                id="dateFound"
                name="dateFound"
                type="date"
                required
                className={fieldControlClass}
                {...controlAria("dateFound", errors.dateFound)}
              />
            </FormField>

            <FormField
              id="locationFound"
              label="Lokasi ditemukan"
              error={errors.locationFound}
              required
              className="sm:col-span-2"
            >
              <div className="relative">
                <select
                  id="locationFound"
                  name="locationFound"
                  required
                  defaultValue=""
                  className={`${fieldControlClass} appearance-none pr-9`}
                  {...controlAria("locationFound", errors.locationFound)}
                >
                  <option value="" disabled>
                    Pilih lokasi di Perpustakaan Pusat UGM
                  </option>
                  {LIBRARY_LOCATIONS.map((location) => (
                    <option key={location} value={location}>
                      {locationLabels[location]}
                    </option>
                  ))}
                </select>
                <MapPin
                  className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
              </div>
            </FormField>
          </div>
        </FormSection>

        <FormSection
          id="description"
          number="03"
          title="Deskripsi barang"
          description="Pisahkan informasi publik dari ciri khusus yang hanya boleh dilihat petugas."
          icon={FileText}
        >
          <div className="grid gap-4">
            <FormField
              id="description"
              label="Deskripsi publik"
              error={errors.description}
              hint="Tampil di katalog. Jangan tulis isi dompet, nomor kartu, atau data pribadi."
              required
            >
              <textarea
                id="description"
                name="description"
                required
                minLength={10}
                maxLength={600}
                rows={4}
                placeholder="Jelaskan warna, bahan, dan kondisi umum barang tanpa membuka ciri rahasia."
                className={fieldTextareaClass}
                {...controlAria("description", errors.description, "Tampil di katalog. Jangan tulis isi dompet, nomor kartu, atau data pribadi.")}
              />
            </FormField>

            <FormField
              id="privateDescription"
              label="Ciri khusus (rahasia)"
              error={errors.privateDescription}
              hint="Hanya dilihat petugas untuk memverifikasi pemilik. Tidak pernah ditampilkan di katalog."
              required
            >
              <textarea
                id="privateDescription"
                name="privateDescription"
                required
                minLength={10}
                maxLength={600}
                rows={4}
                placeholder="Contoh: ada goresan di sudut kanan, nama pemilik di bagian dalam, atau isi dompet."
                className={fieldTextareaClass}
                {...controlAria("privateDescription", errors.privateDescription, "Hanya dilihat petugas untuk memverifikasi pemilik. Tidak pernah ditampilkan di katalog.")}
              />
            </FormField>

            <p className="flex items-start gap-2 rounded-lg bg-accent px-3 py-2.5 text-xs leading-relaxed text-foreground/80">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Ciri khusus disimpan terpisah dan tidak dipakai di halaman publik,
              klaim, maupun pelacakan.
            </p>
          </div>
        </FormSection>

        <FormSection
          id="photo"
          number="04"
          title="Foto barang"
          description="Opsional, tetapi sangat membantu petugas dan calon pemilik."
          icon={ImagePlus}
        >
          <PhotoField error={errors.photo} />
        </FormSection>

        <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Dengan mengirim laporan, Anda menyatakan bahwa informasi yang diisi
            benar dan barang telah diserahkan atau akan diserahkan ke Meja
            Layanan Lantai 1. Status awal laporan adalah{" "}
            <span className="font-medium text-foreground">menunggu verifikasi</span>.
          </p>
          <Button
            type="submit"
            size="lg"
            disabled={pending}
            className="mt-4 h-11 w-full sm:w-auto"
          >
            {pending && <Spinner className="size-4" />}
            {pending ? "Mengirim laporan…" : "Tinjau & kirim laporan"}
          </Button>
        </div>
      </form>

      <SubmissionDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="Kirim laporan barang temuan?"
        description="Periksa kembali data berikut. Setelah dikirim, laporan akan masuk antrean verifikasi petugas."
        confirmLabel="Kirim laporan"
        summary={reviewSummary}
        warning="Laporan belum diverifikasi. Barang baru tayang di katalog setelah petugas menyetujui laporan."
        onConfirm={confirmSubmit}
      />
    </>
  );
}
