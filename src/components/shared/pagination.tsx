import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PaginationProps {
  page: number;
  totalPages: number;
  buildHref: (page: number) => string;
  className?: string;
}

type PageToken = number | "ellipsis";

function getPageTokens(page: number, totalPages: number): PageToken[] {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const candidates = new Set([
    1,
    totalPages,
    page - 1,
    page,
    page + 1,
  ]);
  const sorted = [...candidates]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((a, b) => a - b);

  const tokens: PageToken[] = [];
  sorted.forEach((value, index) => {
    const previous = sorted[index - 1];
    if (previous && value - previous > 1) {
      tokens.push("ellipsis");
    }
    tokens.push(value);
  });

  return tokens;
}

export function Pagination({
  page,
  totalPages,
  buildHref,
  className,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  const tokens = getPageTokens(page, totalPages);

  return (
    <nav
      aria-label="Navigasi halaman katalog"
      className={cn("flex flex-wrap items-center justify-center gap-1.5", className)}
    >
      {page > 1 ? (
        <Button asChild variant="outline" size="sm" className="gap-1">
          <Link href={buildHref(page - 1)} rel="prev">
            <ChevronLeft className="size-4" aria-hidden />
            Sebelumnya
          </Link>
        </Button>
      ) : (
        <Button variant="outline" size="sm" className="gap-1" disabled>
          <ChevronLeft className="size-4" aria-hidden />
          Sebelumnya
        </Button>
      )}

      <ul className="flex items-center gap-1">
        {tokens.map((token, index) =>
          token === "ellipsis" ? (
            <li
              key={`ellipsis-${index}`}
              aria-hidden
              className="px-1 text-sm text-muted-foreground"
            >
              …
            </li>
          ) : (
            <li key={token}>
              <Button
                asChild={token !== page}
                variant={token === page ? "default" : "ghost"}
                size="sm"
                className={cn(
                  "min-w-8 px-2",
                  token === page && "pointer-events-none",
                )}
              >
                {token === page ? (
                  <span aria-current="page">{token}</span>
                ) : (
                  <Link
                    href={buildHref(token)}
                    aria-label={`Halaman ${token}`}
                  >
                    {token}
                  </Link>
                )}
              </Button>
            </li>
          ),
        )}
      </ul>

      {page < totalPages ? (
        <Button asChild variant="outline" size="sm" className="gap-1">
          <Link href={buildHref(page + 1)} rel="next">
            Berikutnya
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        </Button>
      ) : (
        <Button variant="outline" size="sm" className="gap-1" disabled>
          Berikutnya
          <ChevronRight className="size-4" aria-hidden />
        </Button>
      )}
    </nav>
  );
}
