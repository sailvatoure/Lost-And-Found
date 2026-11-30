import type { OwnershipClaim } from "@/types";

/**
 * Seed ownership claims used by the admin review queue and the tracking flow.
 */
export const mockClaims: OwnershipClaim[] = [
  {
    id: "claim_004",
    trackingCode: "CLM-2026-0034",
    itemId: "item_002",
    itemCode: "LF-2026-0141",
    itemName: "Laptop Lenovo ThinkPad hitam",
    claimantName: "Fajar Nugroho",
    studentId: "22/501234/PA/12345",
    faculty: "Fakultas Teknik",
    email: "fajar.nugroho@mail.ugm.ac.id",
    phone: "0812-9988-7766",
    proofDescription:
      "Laptop memiliki stiker kecil berbentuk lingkaran di punggung layar dan wallpaper bernuansa biru. Saya dapat menyebutkan nama perangkat serta PIN saat pengambilan.",
    supportingInfo:
      "Saya dapat menunjukkan email konfirmasi pembelian dan foto laptop saat digunakan.",
    status: "pending",
    reviewNote: null,
    reviewedBy: null,
    reviewedAt: null,
    createdAt: "2026-11-12T19:05:00+07:00",
    updatedAt: "2026-11-12T19:05:00+07:00",
  },
  {
    id: "claim_003",
    trackingCode: "CLM-2026-0033",
    itemId: "item_008",
    itemCode: "LF-2026-0135",
    itemName: "Kacamata minus frame hitam",
    claimantName: "Sekar Ayu Lestari",
    studentId: "23/512345/GE/22334",
    faculty: "Fakultas Ilmu Budaya",
    email: "sekar.ayu@mail.ugm.ac.id",
    phone: "0857-2233-4455",
    proofDescription:
      "Kacamata minus dengan frame hitam tipis, tersimpan dalam wadah kain abu-abu. Saya bisa menunjukkan resep optik dan foto pemakaian.",
    supportingInfo: null,
    status: "approved",
    reviewNote:
      "Ciri khusus sesuai dengan kacamata yang diserahkan. Barang disiapkan untuk pengambilan di meja layanan.",
    reviewedBy: "Admin Layanan",
    reviewedAt: "2026-11-12T10:20:00+07:00",
    createdAt: "2026-11-12T10:15:00+07:00",
    updatedAt: "2026-11-12T10:20:00+07:00",
  },
  {
    id: "claim_002",
    trackingCode: "CLM-2026-0032",
    itemId: "item_011",
    itemCode: "LF-2026-0132",
    itemName: "Dompet kain batik",
    claimantName: "Putri Maharani",
    studentId: "21/498765/SA/11223",
    faculty: "Fakultas Ekonomi dan Bisnis",
    email: "putri.maharani@mail.ugm.ac.id",
    phone: "0813-5566-7788",
    proofDescription:
      "Dompet kain batik dengan resleting, berisi kartu perpustakaan atas nama saya. Motif batik berwarna cokelat dan biru.",
    supportingInfo: "Kartu perpustakaan atas nama saya masih aktif.",
    status: "approved",
    reviewNote:
      "Identitas dan isi dompet sesuai dengan data pemilik. Barang telah diserahkan pada 10 November 2026.",
    reviewedBy: "Admin Layanan",
    reviewedAt: "2026-11-10T14:30:00+07:00",
    createdAt: "2026-11-09T16:45:00+07:00",
    updatedAt: "2026-11-10T14:30:00+07:00",
  },
  {
    id: "claim_001",
    trackingCode: "CLM-2026-0031",
    itemId: "item_003",
    itemCode: "LF-2026-0140",
    itemName: "Kartu Mahasiswa UGM",
    claimantName: "Andi Prasetya",
    studentId: "22/509876/PA/11987",
    faculty: "Fakultas Teknik",
    email: "andi.prasetya@mail.ugm.ac.id",
    phone: "0821-3344-5566",
    proofDescription:
      "Itu kartu saya, saya kehilangan kartu di perpustakaan minggu lalu. Tolong dikembalikan.",
    supportingInfo: null,
    status: "rejected",
    reviewNote:
      "Bukti kepemilikan belum memadai. Silakan datang ke meja layanan dengan membawa KTP atau dokumen identitas pendukung lainnya.",
    reviewedBy: "Admin Layanan",
    reviewedAt: "2026-11-11T09:40:00+07:00",
    createdAt: "2026-11-10T13:20:00+07:00",
    updatedAt: "2026-11-11T09:40:00+07:00",
  },
];
