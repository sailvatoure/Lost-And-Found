import Link from "next/link";
import { TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface AdminDataErrorProps {
  title?: string;
  description?: string;
  /** Same-origin page to reload, usually the current admin page. */
  retryHref: string;
  className?: string;
}

/**
 * Server-rendered error state for admin pages. Service errors are already
 * translated into safe messages, so the raw database response is never shown.
 */
export function AdminDataError({
  title = "Data admin belum dapat dimuat",
  description = "Terjadi kendala saat membaca data dari database. Coba muat ulang halaman.",
  retryHref,
  className,
}: AdminDataErrorProps) {
  return (
    <section
      role="alert"
      className={cn(
        "rounded-xl border border-[#f5c6c0] bg-[#fdecea] p-6 text-center text-[#b42318]",
        className,
      )}
    >
      <span className="mx-auto grid size-11 place-items-center rounded-xl bg-card/70 ring-1 ring-[#f5c6c0]">
        <TriangleAlert className="size-5" aria-hidden />
      </span>
      <h2 className="mt-3 font-heading text-base font-semibold">{title}</h2>
      <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-[#8f2a22]">
        {description}
      </p>
      <Button asChild variant="outline" className="mt-4 bg-card">
        <Link href={retryHref}>Coba lagi</Link>
      </Button>
    </section>
  );
}
