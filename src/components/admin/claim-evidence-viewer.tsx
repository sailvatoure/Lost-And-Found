"use client";

import { useState } from "react";
import { CircleAlert, ExternalLink, FileSearch, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * Opens private claim evidence through the admin-only route, which redirects to
 * a 60-second signed URL. The route is fetched first so an expired session, a
 * missing object, or a storage failure becomes a readable message instead of a
 * browser tab full of plain text.
 */
export function ClaimEvidenceViewer({ url }: { url: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showFallback, setShowFallback] = useState(false);

  async function handleOpen() {
    setLoading(true);
    setError(null);
    setShowFallback(false);

    try {
      const response = await fetch(url, { cache: "no-store" });

      if (!response.ok) {
        setError(
          response.status === 401 || response.status === 403
            ? "Sesi admin tidak berwenang membuka bukti ini. Masuk kembali lalu coba lagi."
            : response.status === 404
              ? "Berkas bukti tidak ditemukan di penyimpanan."
              : "Bukti klaim belum dapat dibuka karena kendala penyimpanan.",
        );
        return;
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch {
      // A cross-origin redirect can be blocked by CORS even though the guarded
      // route is valid. Offer the direct link instead of failing silently.
      setShowFallback(true);
      setError(
        "Bukti tidak dapat dipratinjau di sini. Gunakan tautan langsung di bawah.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-3 space-y-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 bg-card"
        onClick={handleOpen}
        disabled={loading}
      >
        {loading ? (
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
        ) : (
          <FileSearch className="size-3.5" aria-hidden />
        )}
        {loading ? "Membuka bukti…" : "Buka bukti privat"}
      </Button>

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Berkas disajikan melalui tautan bertanda tangan yang berlaku 60 detik
        dan hanya dapat dibuka oleh admin.
      </p>

      {error && (
        <p
          role="alert"
          className="flex items-start gap-1.5 text-[11px] leading-snug text-destructive"
        >
          <CircleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
          {error}
        </p>
      )}

      {showFallback && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-medium text-primary-strong underline-offset-4 hover:underline"
        >
          Buka tautan bukti langsung
          <ExternalLink className="size-3" aria-hidden />
        </a>
      )}
    </div>
  );
}
