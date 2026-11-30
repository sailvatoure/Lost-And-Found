import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Database } from "lucide-react";

import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getSupabaseProjectHost } from "@/lib/supabase/config";
import {
  checkPublicItems,
  type PublicItemsCheck,
} from "@/lib/supabase/connection";
import { toSafeSupabaseError, type SafeSupabaseError } from "@/lib/supabase/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Diagnostik Supabase",
  description:
    "Pemeriksaan baca-saja koneksi server ke Supabase dan penerapan Row Level Security.",
  robots: { index: false, follow: false },
};

type DiagnosticState =
  | { kind: "config-error"; error: SafeSupabaseError }
  | { kind: "query"; result: PublicItemsCheck };

interface StatusView {
  label: string;
  variant: "default" | "destructive" | "outline" | "secondary";
}

function resolveStatus(state: DiagnosticState): StatusView {
  if (state.kind === "config-error") {
    return { label: "Belum dikonfigurasi", variant: "destructive" };
  }

  if (!state.result.reachable) {
    return { label: "Gagal terhubung", variant: "destructive" };
  }

  if (!state.result.readable) {
    return { label: "Terhubung — akses ditolak RLS", variant: "outline" };
  }

  return { label: "Terhubung — data dapat dibaca", variant: "default" };
}

function DiagnosticFallback() {
  return (
    <div className="grid gap-4">
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}

export default function TestSupabasePage() {
  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Beranda", href: "/" },
          { label: "Diagnostik Supabase" },
        ]}
        eyebrow="Pemeriksaan koneksi"
        title="Diagnostik Supabase"
        description="Halaman uji baca-saja untuk memastikan koneksi server ke Supabase dan kebijakan Row Level Security berjalan sebagaimana mestinya."
      />

      <Container className="py-8 sm:py-10">
        <Suspense fallback={<DiagnosticFallback />}>
          <SupabaseDiagnostic />
        </Suspense>
      </Container>
    </>
  );
}

async function SupabaseDiagnostic() {
  // Never prerender this page: it must reflect the live database, not build-time
  // data, and it must not be cached by a CDN.
  await connection();

  let state: DiagnosticState;

  try {
    // Normal cookie-bound client: publishable key + the visitor's session. The
    // secret key is never used here, so RLS is always applied.
    const supabase = await createSupabaseServerClient();
    state = { kind: "query", result: await checkPublicItems(supabase) };
  } catch (error) {
    state = { kind: "config-error", error: toSafeSupabaseError(error) };
  }

  const status = resolveStatus(state);
  const projectHost = getSupabaseProjectHost();

  const rowCount =
    state.kind === "query" && state.result.readable
      ? state.result.rowCount
      : null;

  const rows = state.kind === "query" ? state.result.sample : [];

  const failure =
    state.kind === "config-error"
      ? {
          title: "Konfigurasi Supabase belum lengkap",
          code: state.error.code,
          message: state.error.message,
        }
      : !state.result.reachable
        ? {
            title: "Koneksi ke Supabase gagal",
            code: state.result.error.code,
            message: state.result.error.message,
          }
        : !state.result.readable
          ? {
              title: "Query berhasil dikirim, tetapi ditolak database",
              code: state.result.error.code,
              message: state.result.error.message,
            }
          : null;

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database aria-hidden="true" className="size-4 text-muted-foreground" />
            Status koneksi Supabase
          </CardTitle>
          <CardDescription>
            Dibaca di server melalui klien publishable-key dan cookie sesi
            pengunjung. Tidak ada secret key yang digunakan.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={status.variant}>{status.label}</Badge>
            {projectHost ? (
              <span className="text-xs text-muted-foreground">
                Host proyek: <span className="font-mono">{projectHost}</span>
              </span>
            ) : null}
          </div>

          <dl className="grid gap-2 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted-foreground">Tabel</dt>
              <dd className="font-mono">public.items</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Jumlah data ditemukan</dt>
              <dd className="font-semibold">
                {rowCount === null ? "Tidak tersedia" : `${rowCount} baris`}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Batas sampel</dt>
              <dd className="font-mono">5 baris</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {failure ? (
        <Alert variant="destructive">
          <AlertTitle>{failure.title}</AlertTitle>
          <AlertDescription>
            <p>
              Kode: <span className="font-mono">{failure.code}</span>
            </p>
            <p>{failure.message}</p>
            {state.kind === "query" && !state.result.readable ? (
              <p>
                Alasan: <span className="font-mono">{state.result.reason}</span>.
                Penolakan RLS berarti koneksi database berhasil, tetapi grant
                atau policy belum mengizinkan pembacaan anonim.
              </p>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Data barang (JSON)</CardTitle>
          <CardDescription>
            Hanya memuat kolom katalog yang aman: id, code, name, category,
            status, found_date, found_location.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <pre className="max-h-96 overflow-auto rounded-lg bg-muted p-4 font-mono text-xs leading-relaxed">
            {JSON.stringify(rows, null, 2)}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}
