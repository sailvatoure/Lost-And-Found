/**
 * Central place for product-level copy and navigation.
 * Keeping this out of components makes rebranding and future i18n easier.
 */

export const siteConfig = {
  name: "Lost & Found",
  organization: "Perpustakaan Pusat UGM",
  shortName: "Lost & Found UGM",
  description:
    "Platform resmi kehilangan dan penemuan barang Perpustakaan Pusat Universitas Gadjah Mada. Laporkan barang temuan, cari barang Anda, dan ajukan klaim kepemilikan secara digital.",
  url: "https://lostfound.lib.ugm.ac.id",
  locale: "id-ID",
  /** Kept static so Cache Components can prerender the footer. */
  copyrightYear: 2026,
  address: "Jl. Bulaksumur No. 1, Bulaksumur, Sleman, D.I. Yogyakarta 55281",
  serviceDesk: "Meja Layanan Lantai 1",
  email: "layanan@lib.ugm.ac.id",
  phone: "(0274) 513163",
  operatingHours: [
    { day: "Senin – Jumat", hours: "08.00 – 20.00 WIB" },
    { day: "Sabtu", hours: "08.00 – 16.00 WIB" },
    { day: "Minggu & hari libur", hours: "Tutup" },
  ],
} as const;

export const publicNav = [
  { label: "Beranda", href: "/" },
  { label: "Katalog Barang", href: "/catalog" },
  { label: "Cara Kerja", href: "/#cara-kerja" },
] as const;

export const footerNav = [
  { label: "Beranda", href: "/" },
  { label: "Katalog barang temuan", href: "/catalog" },
  { label: "Cara kerja", href: "/#cara-kerja" },
  { label: "Laporkan barang temuan", href: "/report" },
  { label: "Lacak laporan", href: "/track" },
  { label: "Admin login", href: "/admin/login" },
] as const;

export const adminNav = [
  {
    label: "Dashboard",
    href: "/admin/dashboard",
    description: "Ringkasan operasional layanan",
    icon: "dashboard",
  },
  {
    label: "Laporan Barang",
    href: "/admin/reports",
    description: "Verifikasi laporan masuk",
    icon: "reports",
  },
  {
    label: "Pengajuan Klaim",
    href: "/admin/claims",
    description: "Tinjau bukti kepemilikan",
    icon: "claims",
  },
  {
    label: "Data Barang",
    href: "/admin/items",
    description: "Kelola barang temuan",
    icon: "items",
  },
  {
    label: "Riwayat Aktivitas",
    href: "/admin/activity",
    description: "Jejak peninjauan petugas",
    icon: "activity",
  },
] as const;

export type AdminNavIcon = (typeof adminNav)[number]["icon"];
