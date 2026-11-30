import Link from "next/link";
import {
  ArrowUpRight,
  Building2,
  Clock,
  Handshake,
  PackageX,
} from "lucide-react";

import { Container } from "@/components/layout/container";
import { SectionHeading } from "@/components/shared/section-heading";
import { siteConfig } from "@/config/site";

const points = [
  {
    icon: Building2,
    title: "Hanya di Perpustakaan Pusat UGM",
    description:
      "Layanan ini khusus menangani barang yang ditemukan di lingkungan Perpustakaan Pusat UGM. Barang dari fakultas atau unit lain tidak diproses di sini.",
  },
  {
    icon: Handshake,
    title: "Diambil langsung oleh pemilik",
    description:
      "Pemilik datang ke Meja Layanan Lantai 1 dengan identitas asli dan menyebutkan ciri barang untuk verifikasi.",
  },
  {
    icon: PackageX,
    title: "Tidak ada layanan pengiriman",
    description:
      "Barang tidak dikirim ke rumah, kos, maupun antar unit. Pengambilan hanya dilakukan secara langsung di perpustakaan.",
  },
] as const;

const serviceHours = siteConfig.operatingHours
  .slice(0, 2)
  .map((entry) => `${entry.day}, ${entry.hours}`)
  .join(" · ");

export function ServiceInfo() {
  return (
    <section
      id="informasi"
      className="scroll-mt-20 border-b border-border/70 bg-card py-14 sm:py-18"
    >
      <Container>
        <SectionHeading
          eyebrow="Informasi layanan"
          title="Layanan untuk Perpustakaan Pusat UGM"
          description="Kami hanya menangani barang yang ditemukan di lingkungan perpustakaan. Pengambilan dilakukan langsung oleh pemilik, tanpa pengiriman."
        />

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {points.map((point) => (
            <div
              key={point.title}
              className="rounded-xl border border-border bg-background p-5 sm:p-6"
            >
              <span className="grid size-10 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                <point.icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-4 font-heading text-base font-semibold">
                {point.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {point.description}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-col gap-3 rounded-xl border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              <span className="font-medium text-foreground">Jam layanan:</span>{" "}
              {serviceHours}
            </span>
          </p>
          <Link
            href={`mailto:${siteConfig.email}`}
            className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary-strong transition-colors hover:text-[#8e1c53] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Hubungi layanan
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </Container>
    </section>
  );
}
