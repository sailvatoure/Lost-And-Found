import type { FoundItemReport } from "@/types";

/**
 * Seed reports represent the admin review queue. `approved` entries already
 * point to the catalogue item that was created from them.
 */
export const mockReports: FoundItemReport[] = [
  {
    id: "report_005",
    trackingCode: "RPT-2026-0091",
    itemName: "Tumbler putih 500 ml",
    description:
      "Tumbler stainless warna putih dengan tutup transparan, ditemukan di meja lantai 1 dekat jendela.",
    privateDescription:
      "Ada stiker kecil bergambar daun di bagian dasar dan goresan halus pada tutup.",
    category: "lainnya",
    locationFound: "Ruang Baca Lantai 1",
    dateFound: "2026-11-13",
    finderName: "Aulia Rahmadani",
    finderContact: "aulia.rahma@mail.ugm.ac.id",
    finderType: "mahasiswa",
    photoUrl: null,
    status: "pending",
    reviewNote: null,
    reviewedBy: null,
    reviewedAt: null,
    itemId: null,
    createdAt: "2026-11-13T08:40:00+07:00",
    updatedAt: "2026-11-13T08:40:00+07:00",
  },
  {
    id: "report_004",
    trackingCode: "RPT-2026-0090",
    itemName: "Kotak pensil kain",
    description:
      "Kotak pensil kain motif garis, ditemukan di lantai bawah meja baca lantai 2. Berisi beberapa alat tulis.",
    privateDescription:
      "Resleting berwarna biru dan terdapat tulisan nama depan dengan spidol di bagian dalam.",
    category: "lainnya",
    locationFound: "Ruang Baca Lantai 2",
    dateFound: "2026-11-12",
    finderName: "Bagas Prakoso",
    finderContact: "0812-3456-7890",
    finderType: "mahasiswa",
    photoUrl: null,
    status: "pending",
    reviewNote: null,
    reviewedBy: null,
    reviewedAt: null,
    itemId: null,
    createdAt: "2026-11-12T15:10:00+07:00",
    updatedAt: "2026-11-12T15:10:00+07:00",
  },
  {
    id: "report_003",
    trackingCode: "RPT-2026-0089",
    itemName: "Earphone TWS putih",
    description:
      "Earphone nirkabel dengan casing putih ditemukan di meja baca dekat stopkontak lantai 2.",
    privateDescription:
      "Casing memiliki bekas goresan di sudut kanan dan nama perangkat terlihat saat Bluetooth dinyalakan.",
    category: "elektronik",
    locationFound: "Ruang Baca Lantai 2",
    dateFound: "2026-11-01",
    finderName: "Dimas Aryo",
    finderContact: "dimas.aryo@mail.ugm.ac.id",
    finderType: "mahasiswa",
    photoUrl: null,
    status: "approved",
    reviewNote:
      "Barang telah diverifikasi dan diterbitkan di katalog. Terima kasih atas laporannya.",
    reviewedBy: "Admin Layanan",
    reviewedAt: "2026-11-01T17:30:00+07:00",
    itemId: "item_012",
    createdAt: "2026-11-01T16:55:00+07:00",
    updatedAt: "2026-11-01T17:30:00+07:00",
  },
  {
    id: "report_002",
    trackingCode: "RPT-2026-0088",
    itemName: "Barang hitam",
    description: "Ada barang hitam tertinggal di lantai.",
    privateDescription:
      "Pelapor tidak dapat menyebutkan ciri khusus karena barang tidak diperiksa lebih lanjut.",
    category: "lainnya",
    locationFound: "Ruang Baca Lantai 2",
    dateFound: "2026-10-28",
    finderName: "Rian Saputra",
    finderContact: "0856-1122-3344",
    finderType: "umum",
    photoUrl: null,
    status: "rejected",
    reviewNote:
      "Deskripsi terlalu umum dan lokasi tidak spesifik. Silakan ajukan laporan baru dengan detail barang serta lokasi penemuan yang lebih jelas.",
    reviewedBy: "Admin Layanan",
    reviewedAt: "2026-10-29T09:15:00+07:00",
    itemId: null,
    createdAt: "2026-10-28T16:20:00+07:00",
    updatedAt: "2026-10-29T09:15:00+07:00",
  },
  {
    id: "report_001",
    trackingCode: "RPT-2026-0087",
    itemName: "Jaket almamater UGM",
    description:
      "Jaket almamater biru muda dengan emblem UGM, ditemukan di kursi ruang diskusi lantai 2.",
    privateDescription:
      "Ada nama bordir di bagian dalam kerah dan satu kancing lengan kanan yang lepas.",
    category: "pakaian",
    locationFound: "Ruang Diskusi",
    dateFound: "2026-11-03",
    finderName: "Sinta Wulandari",
    finderContact: "sinta.w@mail.ugm.ac.id",
    finderType: "tenaga-kependidikan",
    photoUrl: null,
    status: "approved",
    reviewNote: "Laporan lengkap dan barang sudah disimpan di meja layanan.",
    reviewedBy: "Admin Layanan",
    reviewedAt: "2026-11-03T13:00:00+07:00",
    itemId: "item_010",
    createdAt: "2026-11-03T11:20:00+07:00",
    updatedAt: "2026-11-03T13:00:00+07:00",
  },
];
