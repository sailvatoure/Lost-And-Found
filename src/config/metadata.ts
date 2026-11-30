import type { Metadata, Viewport } from "next";

import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: `${siteConfig.name} — ${siteConfig.organization}`,
    template: `%s · ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.shortName,
  keywords: [
    "lost and found",
    "barang hilang",
    "perpustakaan UGM",
    "barang temuan",
    "klaim kepemilikan",
  ],
  authors: [{ name: siteConfig.organization }],
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: siteConfig.shortName,
    title: `${siteConfig.name} — ${siteConfig.organization}`,
    description: siteConfig.description,
    url: siteConfig.url,
  },
  twitter: {
    card: "summary_large_image",
    title: `${siteConfig.name} — ${siteConfig.organization}`,
    description: siteConfig.description,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: "#fffbee",
  colorScheme: "light",
};
