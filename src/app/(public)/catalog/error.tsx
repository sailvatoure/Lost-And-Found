"use client";

import Link from "next/link";

import { Container } from "@/components/layout/container";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";

export default function CatalogError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Container className="py-10 sm:py-14">
      <ErrorState
        title="Katalog gagal dimuat"
        description="Terjadi kendala saat mengambil data barang. Data Anda tidak hilang — silakan coba lagi atau kembali ke beranda."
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
  );
}
