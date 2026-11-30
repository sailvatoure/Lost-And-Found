import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";

import { Container } from "@/components/layout/container";
import {
  CategoryIcon,
  categoryVisuals,
} from "@/components/shared/category-icon";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { categoryDescriptions, categoryLabels } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { ITEM_CATEGORIES } from "@/types";

/**
 * Landing-page category shortcuts. Labels and descriptions come from the
 * canonical maps in `lib/labels` so the home page never drifts from the
 * catalogue taxonomy.
 */
const featuredCategories = ITEM_CATEGORIES;

export function CategoryGrid() {
  return (
    <section className="border-b border-border/70 py-14 sm:py-18">
      <Container>
        <SectionHeading
          eyebrow="Kategori"
          title="Barang apa yang paling sering tertinggal?"
          description="Pilih kategori untuk langsung membuka katalog yang sudah difilter."
          action={
            <Button asChild variant="outline" className="bg-card">
              <Link href="/catalog">
                Lihat semua barang
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </Button>
          }
        />

        <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {featuredCategories.map((category) => {
            const visual = categoryVisuals[category];
            return (
              <Link
                key={category}
                href={`/catalog?category=${category}`}
                className="group flex items-center gap-4 rounded-xl border border-border bg-card p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#f8d3e7] hover:shadow-[0_8px_24px_rgba(37,37,37,0.06)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span
                  className={cn(
                    "grid size-11 shrink-0 place-items-center rounded-lg",
                    visual.surface,
                    visual.ink,
                  )}
                >
                  <CategoryIcon category={category} className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold transition-colors group-hover:text-primary-strong">
                    {categoryLabels[category]}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                    {categoryDescriptions[category]}
                  </span>
                </span>
                <ArrowUpRight
                  className="size-4 shrink-0 text-muted-foreground/60 transition-all group-hover:text-primary-strong"
                  aria-hidden
                />
              </Link>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
