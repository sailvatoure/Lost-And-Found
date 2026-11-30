import Link from "next/link";
import { Clock, Mail, MapPin, Phone } from "lucide-react";

import { BrandMark } from "@/components/layout/brand-mark";
import { Container } from "@/components/layout/container";
import { footerNav, siteConfig } from "@/config/site";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border bg-card">
      <Container className="py-12">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4">
            <BrandMark />
            <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
              Layanan digital kehilangan dan penemuan barang resmi
              {" "}
              {siteConfig.organization}.
            </p>
            <p className="rounded-lg border border-border bg-background px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              Layanan ini hanya menangani barang yang ditemukan di{" "}
              {siteConfig.organization}. Pengambilan dilakukan langsung di{" "}
              {siteConfig.serviceDesk}; tidak tersedia layanan pengiriman.
            </p>
          </div>

          <div>
            <h2 className="font-heading text-sm font-semibold">Navigasi</h2>
            <ul className="mt-3 space-y-2">
              {footerNav.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="font-heading text-sm font-semibold">Kontak Layanan</h2>
            <ul className="mt-3 space-y-3 text-sm text-muted-foreground">
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span className="leading-relaxed">{siteConfig.address}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Mail className="mt-0.5 size-4 shrink-0" aria-hidden />
                <a
                  href={`mailto:${siteConfig.email}`}
                  className="rounded-sm transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {siteConfig.email}
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <Phone className="mt-0.5 size-4 shrink-0" aria-hidden />
                <a
                  href={`tel:${siteConfig.phone.replaceAll(/[^+\d]/g, "")}`}
                  className="rounded-sm transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {siteConfig.phone}
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="flex items-center gap-2 font-heading text-sm font-semibold">
              <Clock className="size-4" aria-hidden />
              Jam Layanan
            </h2>
            <dl className="mt-3 space-y-2 text-sm">
              {siteConfig.operatingHours.map((entry) => (
                <div
                  key={entry.day}
                  className="flex items-baseline justify-between gap-4 border-b border-border/60 pb-2 last:border-0"
                >
                  <dt className="text-muted-foreground">{entry.day}</dt>
                  <dd className="text-right text-xs font-medium">{entry.hours}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {siteConfig.copyrightYear} {siteConfig.organization}. Hak cipta
            dilindungi.
          </p>
          <p>Layanan ini bukan saluran darurat atau kehilangan dokumen resmi.</p>
        </div>
      </Container>
    </footer>
  );
}
