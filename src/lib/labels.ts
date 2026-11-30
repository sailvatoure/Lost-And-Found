import type {
  ClaimStatus,
  FinderType,
  ItemCategory,
  ItemStatus,
  LibraryLocation,
  ReportStatus,
} from "@/types";

export const categoryLabels: Record<ItemCategory, string> = {
  elektronik: "Elektronik",
  dokumen: "Dokumen & Identitas",
  tas: "Tas & Ransel",
  buku: "Buku & Catatan",
  pakaian: "Pakaian",
  aksesori: "Aksesori",
  kunci: "Kunci",
  lainnya: "Lainnya",
};

export const categoryDescriptions: Record<ItemCategory, string> = {
  elektronik: "Laptop, ponsel, earphone, flashdisk",
  dokumen: "KTM, KTP, kartu perpustakaan, berkas",
  tas: "Ransel, tote bag, tas laptop",
  buku: "Buku pinjaman, modul, buku catatan",
  pakaian: "Jaket, almamater, syal",
  aksesori: "Dompet, jam tangan, kacamata",
  kunci: "Kunci motor, kunci mobil, gantungan kunci",
  lainnya: "Botol minum, payung, dan lainnya",
};

export const itemStatusLabels: Record<ItemStatus, string> = {
  available: "Tersedia",
  ready_for_pickup: "Siap Diambil",
  picked_up: "Telah Diambil",
  archived: "Diarsipkan",
};

/** Extra public-facing hints shown next to the status badge. */
export const itemStatusDescriptions: Record<ItemStatus, string> = {
  available: "Barang masih disimpan di meja layanan dan dapat diklaim.",
  ready_for_pickup: "Klaim telah disetujui. Pemilik dapat mengambil barang di meja layanan.",
  picked_up: "Barang sudah diserahkan kepada pemiliknya.",
  archived: "Barang telah diarsipkan dan tidak lagi ditampilkan di katalog.",
};

export const reportStatusLabels: Record<ReportStatus, string> = {
  pending: "Menunggu Verifikasi",
  approved: "Disetujui",
  rejected: "Ditolak",
};

export const claimStatusLabels: Record<ClaimStatus, string> = {
  pending: "Menunggu Peninjauan",
  approved: "Disetujui",
  rejected: "Ditolak",
};

export const finderTypeLabels: Record<FinderType, string> = {
  mahasiswa: "Mahasiswa",
  dosen: "Dosen",
  "tenaga-kependidikan": "Tenaga Kependidikan",
  umum: "Masyarakat Umum",
};

export type StatusTone = "success" | "warning" | "info" | "neutral" | "destructive";

/**
 * A single tone map shared by item, report, and claim badges.
 * Statuses are intentionally distinct across domains, so one map is enough.
 */
export const statusTones: Record<
  ItemStatus | ReportStatus | ClaimStatus,
  StatusTone
> = {
  available: "success",
  ready_for_pickup: "warning",
  picked_up: "info",
  archived: "neutral",
  pending: "warning",
  approved: "success",
  rejected: "destructive",
};

export const locationLabels: Record<LibraryLocation, string> = {
  "Lobby Utama": "Lobby Utama",
  "Ruang Baca Lantai 1": "Ruang Baca Lantai 1",
  "Ruang Baca Lantai 2": "Ruang Baca Lantai 2",
  "Ruang Referensi & Koleksi Khusus": "Ruang Referensi & Koleksi Khusus",
  "Ruang Diskusi": "Ruang Diskusi",
  "Area Kantin": "Area Kantin",
  "Area Parkir": "Area Parkir",
  Toilet: "Toilet",
  Lainnya: "Lainnya",
};
