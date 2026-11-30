"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { ChevronDown, RotateCcw, SlidersHorizontal } from "lucide-react";

import { SearchInput } from "@/components/shared/search-input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface FilterSelect {
  name: string;
  label: string;
  value?: string;
  allLabel: string;
  options: Array<{ value: string; label: string }>;
}

interface FilterToolbarProps {
  /** Management page path, e.g. `/admin/reports`. */
  action: string;
  searchLabel: string;
  searchPlaceholder: string;
  q?: string;
  selects: FilterSelect[];
  hasFilters: boolean;
  resetHref: string;
}

const selectClass =
  "h-10 w-full appearance-none rounded-lg border border-input bg-card px-3 pr-9 text-sm text-foreground shadow-[0_1px_2px_rgba(37,37,37,0.04)] outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/**
 * Shared search + select toolbar for the admin management pages.
 *
 * The form is a real GET form, so it still works without JavaScript. When JS is
 * available, changing a select applies the filter immediately and pushes a
 * shareable URL with the current filters.
 */
export function FilterToolbar({
  action,
  searchLabel,
  searchPlaceholder,
  q,
  selects,
  hasFilters,
  resetHref,
}: FilterToolbarProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();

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
      router.push(query ? `${action}?${query}` : action);
    });
  }

  const idPrefix = action.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");

  return (
    <form
      ref={formRef}
      action={action}
      method="get"
      role="search"
      aria-busy={isPending}
      onSubmit={(event) => {
        event.preventDefault();
        submitForm();
      }}
      className="rounded-xl border border-border bg-card p-4 shadow-[0_1px_2px_rgba(37,37,37,0.04)] sm:p-5"
    >
      <label htmlFor={`${idPrefix}-q`} className="sr-only">
        {searchLabel}
      </label>
      <SearchInput
        id={`${idPrefix}-q`}
        name="q"
        defaultValue={q}
        label={searchLabel}
        placeholder={searchPlaceholder}
        inputClassName="h-10 rounded-lg"
        className="sm:max-w-md"
      />

      <div
        className={cn(
          "mt-3 grid gap-3",
          selects.length > 1
            ? "sm:grid-cols-2 lg:grid-cols-3"
            : "sm:max-w-xs",
        )}
      >
        {selects.map((select) => {
          const id = `${idPrefix}-${select.name}`;

          return (
            <div key={select.name} className="min-w-0">
              <label
                htmlFor={id}
                className="mb-1.5 block text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase"
              >
                {select.label}
              </label>
              <div className="relative">
                <select
                  id={id}
                  name={select.name}
                  defaultValue={select.value ?? ""}
                  onChange={submitForm}
                  className={selectClass}
                >
                  <option value="">{select.allLabel}</option>
                  {select.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
              </div>
            </div>
          );
        })}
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
            <Link href={resetHref}>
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
