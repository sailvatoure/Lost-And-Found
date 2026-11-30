"use client";

import Link from "next/link";

import { Container } from "@/components/layout/container";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";

export default function ErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-dvh items-center bg-background py-16">
      <Container size="narrow">
        <ErrorState
          className="mx-auto max-w-lg"
          title="Halaman gagal dimuat"
          description="Terjadi kendala saat memuat data. Ini bukan kesalahan Anda — silakan coba lagi atau kembali ke beranda."
          action={
            <>
              <Button onClick={reset}>Coba lagi</Button>
              <Button asChild variant="outline">
                <Link href="/">Kembali ke beranda</Link>
              </Button>
            </>
          }
        />
      </Container>
    </div>
  );
}
