"use client";

import Link from "next/link";

import { Container } from "@/components/layout/container";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";

export default function ItemDetailError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Container className="py-10 sm:py-14">
      <ErrorState
        title="Detail barang gagal dimuat"
        description="Terjadi kendala saat mengambil detail barang ini. Silakan coba lagi atau kembali ke katalog."
        action={
          <>
            <Button onClick={reset}>Coba lagi</Button>
            <Button asChild variant="outline">
              <Link href="/catalog">Kembali ke katalog</Link>
            </Button>
          </>
        }
      />
    </Container>
  );
}
