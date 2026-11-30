"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { ChevronDown, RotateCcw, SlidersHorizontal } from "lucide-react";

import { SearchInput } from "@/components/shared/search-input";
import { Button } from "@/components/ui/button";
import { categoryLabels, itemStatusLabels } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { ITEM_CATEGORIES, PUBLIC_ITEM_STATUSES } from "@/types";

interface CatalogFiltersProps {
  q?: string;
  category?: string;
  status?: string;
  from?: string;
  to?: string;
}

const controlClass =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground shadow-[0_1px_2px_rgba(37,37,37,0.04)] outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/**
 * Combined catalogue filters.
 *
 * The surrounding `<form>` is a plain GET form, so every control still works
 * without JavaScript. When JS is available, changing a select or date applies
 * the filters immediately and pushes an updated, shareable URL.
 */
export function CatalogFilters({
  q,
  category,
  status,
  from,
  to,
}: CatalogFiltersProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();

  const hasFilters = Boolean(q || category || status || from || to);

  function submitForm() {
    const form = formRef.current;
    if (!form) return;

    const params = new URLSearchParams();
    for (const [key, raw] of new FormData(form).entries()) {
      const value = String(raw).trim();
      if (value) params.set(key, value);
    }

    const query = params.toString();
    startTransition(() => {
      router.push(query ? `/catalog?${query}` : "/catalog");
    });
  }

  return (
    <form
      ref={formRef}
      action="/catalog"
      method="get"
      role="search"
      aria-busy={isPending}
      onSubmit={(event) => {
        event.preventDefault();
        submitForm();
      }}
      className="rounded-xl border border-border bg-card p-4 shadow-[0_1px_2px_rgba(37,37,37,0.04)] sm:p-5"
    >
      <label htmlFor="catalog-q" className="sr-only">
        Cari barang yang hilang
      </label>
      <SearchInput
        id="catalog-q"
        name="q"
        defaultValue={q}
        placeholder="Cari barang yang hilang..."
        label="Cari barang yang hilang"
      />

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FilterField label="Kategori" htmlFor="catalog-category">
          <div className="relative">
            <select
              id="catalog-category"
              name="category"
              defaultValue={category ?? ""}
              onChange={submitForm}
              className={cn(controlClass, "appearance-none pr-9")}
            >
              <option value="">Semua kategori</option>
              {ITEM_CATEGORIES.map((entry) => (
                <option key={entry} value={entry}>
                  {categoryLabels[entry]}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
          </div>
        </FilterField>

        <FilterField label="Status ketersediaan" htmlFor="catalog-status">
          <div className="relative">
            <select
              id="catalog-status"
              name="status"
              defaultValue={status ?? ""}
              onChange={submitForm}
              className={cn(controlClass, "appearance-none pr-9")}
            >
              <option value="">Semua status</option>
              {PUBLIC_ITEM_STATUSES.map((entry) => (
                <option key={entry} value={entry}>
                  {itemStatusLabels[entry]}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
          </div>
        </FilterField>

        <FilterField label="Ditemukan dari" htmlFor="catalog-from">
          <input
            id="catalog-from"
            type="date"
            name="from"
            defaultValue={from}
            onChange={submitForm}
            className={controlClass}
          />
        </FilterField>

        <FilterField label="Ditemukan sampai" htmlFor="catalog-to">
          <input
            id="catalog-to"
            type="date"
            name="to"
            defaultValue={to}
            onChange={submitForm}
            className={controlClass}
          />
        </FilterField>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" className="h-9 gap-1.5 rounded-lg px-3">
          <SlidersHorizontal className="size-3.5" aria-hidden />
          Terapkan filter
        </Button>

        {hasFilters && (
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-9 gap-1.5 rounded-lg px-3 text-muted-foreground"
          >
            <Link href="/catalog">
              <RotateCcw className="size-3.5" aria-hidden />
              Hapus filter
            </Link>
          </Button>
        )}

        <p
          aria-live="polite"
          className="ml-auto min-h-4 text-xs text-muted-foreground"
        >
          {isPending ? "Memperbarui hasil…" : null}
        </p>
      </div>
    </form>
  );
}

function FilterField({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label
        htmlFor={htmlFor}
        className="mb-1.5 block text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase"
      >
        {label}
      </label>
      {children}
    </div>
  );
}
