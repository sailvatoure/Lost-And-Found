import Link from "next/link";

import { Container } from "@/components/layout/container";
import { SearchBar } from "@/components/shared/search-bar";

const popularSearches = [
  { label: "Dompet", query: "dompet" },
  { label: "Laptop", query: "laptop" },
  { label: "Kartu mahasiswa", query: "kartu mahasiswa" },
  { label: "Earphone", query: "earphone" },
] as const;

export function SearchSection() {
  return (
    <section
      id="pencarian"
      aria-labelledby="pencarian-title"
      className="scroll-mt-20 border-b border-border/70 py-8 sm:py-10"
    >
      <Container>
        <div className="mx-auto max-w-3xl rounded-2xl border border-[#f8d3e7] bg-card p-5 shadow-[0_1px_2px_rgba(37,37,37,0.04)] sm:p-7">
          <div className="text-center">
            <p className="text-[11px] font-semibold tracking-[0.14em] text-primary-strong uppercase">
              Pencarian cepat
            </p>
            <h2
              id="pencarian-title"
              className="mt-2 font-heading text-xl font-semibold text-balance sm:text-2xl"
            >
              Cari barang yang hilang
            </h2>
            <p className="mx-auto mt-1.5 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Gunakan nama barang, merek, atau lokasi tempat terakhir Anda
              melihatnya.
            </p>
          </div>

          <SearchBar
            action="/catalog"
            size="lg"
            placeholder="Cari barang yang hilang..."
            label="Cari barang yang hilang"
            className="mt-5"
          />

          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-2 text-xs">
            <span className="text-muted-foreground">Sering dicari:</span>
            {popularSearches.map((entry) => (
              <Link
                key={entry.query}
                href={`/catalog?q=${encodeURIComponent(entry.query)}`}
                className="rounded-full border border-border bg-background px-2.5 py-1 font-medium text-muted-foreground transition-colors hover:border-[#f8d3e7] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {entry.label}
              </Link>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}
