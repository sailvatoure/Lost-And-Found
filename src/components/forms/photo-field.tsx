"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ImagePlus, Trash2, UploadCloud } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  formatFileSize,
  isAcceptedPhotoType,
  MAX_PHOTO_BYTES,
} from "@/lib/validation";
import { cn } from "@/lib/utils";

interface PhotoFieldProps {
  error?: string;
  /** Unique DOM id; also keeps multiple upload fields on one page distinct. */
  id?: string;
  /** FormData key. */
  name?: string;
  title?: string;
  hint?: string;
  note?: string;
}

interface Preview {
  url: string;
  name: string;
  size: number;
}

/**
 * Optional file upload with local preview and removal. The file input keeps its
 * name so the server action receives the selected file on submit.
 *
 * Used for the report photo (`photo`) and claim evidence (`evidence`). Both
 * accept JPEG/PNG/WebP up to the shared 5 MiB limit.
 */
export function PhotoField({
  error,
  id = "report-photo",
  name = "photo",
  title = "Pilih foto barang",
  hint = "JPG, PNG, atau WebP · maksimal 5 MB",
  note = "Foto membantu petugas mencocokkan barang. Hindari memperlihatkan data pribadi yang sensitif.",
}: PhotoFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setLocalError(null);

    if (!file) {
      setPreview(null);
      return;
    }

    if (!isAcceptedPhotoType(file.type, file.name)) {
      setLocalError("Format foto harus JPG, PNG, atau WebP.");
      event.target.value = "";
      setPreview(null);
      return;
    }

    if (file.size > MAX_PHOTO_BYTES) {
      setLocalError(
        `Ukuran foto maksimal 5 MB. Foto Anda ${formatFileSize(file.size)}.`,
      );
      event.target.value = "";
      setPreview(null);
      return;
    }

    setPreview((current) => {
      if (current) URL.revokeObjectURL(current.url);
      return {
        url: URL.createObjectURL(file),
        name: file.name,
        size: file.size,
      };
    });
  }

  function removePhoto() {
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
    setLocalError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  const message = localError ?? error;

  return (
    <div>
      <input
        ref={inputRef}
        id={id}
        type="file"
        name={name}
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={handleChange}
        aria-describedby={message ? errorId : hintId}
        aria-invalid={message ? true : undefined}
      />

      {preview ? (
        <div className="overflow-hidden rounded-xl border border-border bg-muted/30">
          <div className="relative aspect-16/9 w-full bg-muted">
            <Image
              src={preview.url}
              alt={`Pratinjau foto ${preview.name}`}
              fill
              unoptimized
              className="object-contain"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-card p-3">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium">{preview.name}</p>
              <p className="text-[11px] text-muted-foreground">
                {formatFileSize(preview.size)}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 bg-background"
                onClick={() => inputRef.current?.click()}
              >
                <ImagePlus className="size-3.5" aria-hidden />
                Ganti
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 gap-1.5 text-destructive hover:text-destructive"
                onClick={removePhoto}
              >
                <Trash2 className="size-3.5" aria-hidden />
                Hapus
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <label
          htmlFor={id}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 px-4 py-8 text-center transition-colors hover:border-[#f8d3e7] hover:bg-accent/40 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring",
            message && "border-destructive/50",
          )}
        >
          <span className="grid size-10 place-items-center rounded-lg bg-card text-muted-foreground ring-1 ring-border">
            <UploadCloud className="size-5" aria-hidden />
          </span>
          <span className="mt-3 text-sm font-medium">{title}</span>
          <span className="mt-1 text-xs text-muted-foreground">{hint}</span>
        </label>
      )}

      {message ? (
        <p
          id={errorId}
          className="mt-1.5 text-xs leading-relaxed text-destructive"
        >
          {message}
        </p>
      ) : (
        <p
          id={hintId}
          className="mt-1.5 text-xs leading-relaxed text-muted-foreground"
        >
          {note}
        </p>
      )}
    </div>
  );
}
