# Lost & Found — Perpustakaan Pusat UGM

Antarmuka layanan penemuan dan klaim barang hilang untuk Perpustakaan Pusat
Universitas Gadjah Mada.

Situs publik (beranda, katalog, detail barang) serta login/logout portal admin
sudah berfungsi. Katalog dan detail barang membaca `public.items` langsung dari
Supabase melalui peran `anon` (hanya tujuh kolom publik, tanpa service role).
Portal admin memakai Supabase Auth dan memeriksa `profiles.role = 'admin'` di
server. Alur lapor, lacak, dan klaim, serta penyimpanan data layanan lainnya,
masih berupa kerangka mock yang menunggu adapter Supabase — tidak ada tombol
palsu atau data yang disamarkan sebagai produksi.

## Stack

| Bagian     | Teknologi                                              |
| ---------- | ------------------------------------------------------ |
| Framework  | Next.js 16 (App Router, Turbopack, Cache Components)   |
| Bahasa     | TypeScript (strict)                                    |
| Styling    | Tailwind CSS v4 + design token CSS                     |
| Komponen   | shadcn/ui (Radix), Lucide Icons                        |
| Font       | Inter (body) & Plus Jakarta Sans (heading)             |
| Data       | Katalog Supabase (anon, RLS); layanan lain mock        |

## Menjalankan proyek

```bash
npm install
npm run dev        # http://localhost:3000
```

Perintah lain:

```bash
npm run build           # production build
npm run start           # jalankan hasil build
npm run lint            # ESLint
npm run typecheck       # tsc --noEmit
npm run check:supabase  # cek koneksi database (anon, menghormati RLS)
```

> Catatan Windows: jika `node` belum ada di `PATH`, tambahkan
> `C:\Program Files\nodejs` terlebih dahulu.

## Koneksi Supabase (Fase 11A)

Salin `.env.example` menjadi `.env.local`, lalu isi:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
```

Dua variabel `NEXT_PUBLIC_*` aman untuk browser. `SUPABASE_SECRET_KEY` hanya
dibaca oleh modul server dan tidak boleh diberi awalan `NEXT_PUBLIC_`.

- Klien browser: `src/lib/supabase/client.ts`
- Klien server per-request: `src/lib/supabase/server.ts`
- Klien privileged server-only: `src/lib/supabase/admin.ts`
- Refresh sesi/cookie: `src/proxy.ts`
- Cek koneksi: `GET /api/health/supabase` atau `npm run check:supabase`
- Diagnostik Storage: `npm run check:storage`

Bucket Storage yang dipakai (Fase 10A): `item-images` (publik, hanya foto
barang yang disetujui), `report-images` (privat), dan `claim-evidence` (privat).
Detail validasi, metadata, dan jalur baca ada di
[`docs/storage.md`](docs/storage.md).

Detail arsitektur dan langkah verifikasi ada di
[`docs/supabase-connection.md`](docs/supabase-connection.md). Katalog publik
membaca tujuh kolom yang diizinkan untuk `anon`; kolom privat dan data
laporan/klaim tetap ditolak RLS (`42501`).

## Autentikasi admin (Fase 9B)

Portal admin memakai Supabase Auth (email + kata sandi) dan tidak menyediakan
pendaftaran publik.

- Login: `src/app/admin/login/page.tsx` + `loginAction` di `src/actions/auth.ts`
- Logout: `logoutAction` (memanggil `supabase.auth.signOut()`)
- Pemeriksaan peran di server: `src/lib/auth/admin-session.ts`
- Penjaga rute: `src/proxy.ts` + layout `(panel)` + setiap halaman admin
- Setiap Server Action admin memanggil ulang `getAdminProfile()`

Sesi diverifikasi dengan `auth.getUser()` lalu dibaca dari
`public.profiles.role`. Hanya `role = 'admin'` yang boleh masuk; akun valid
non-admin langsung di-sign-out. Peran tidak pernah dikirim dari browser dan
tidak dapat diubah lewat UI.

Akun admin pertama dibuat lewat Supabase Dashboard/Admin API, lalu dipromosikan
dari SQL Editor. Detail alur, SQL promosi, dan hasil pengujian ada di
[`docs/admin-auth.md`](docs/admin-auth.md).

## Rute

### Publik

| Rute            | Status Fase 1 | Keterangan                                        |
| --------------- | ------------- | ------------------------------------------------- |
| `/`             | Berfungsi     | Beranda: hero, alur, kategori, barang terbaru      |
| `/catalog`      | Berfungsi     | Pencarian, filter kategori, paginasi               |
| `/catalog/[id]` | Berfungsi     | Detail barang, kode barang, lokasi penitipan       |
| `/report`       | Kerangka      | Formulir laporan temuan (Fase 2)                   |
| `/claim/[id]`   | Kerangka      | Formulir klaim kepemilikan (Fase 2)                |
| `/track`        | Kerangka      | Pelacakan status laporan/klaim (Fase 2)            |

### Admin

| Rute               | Status      | Keterangan                                        |
| ------------------ | ----------- | ------------------------------------------------- |
| `/admin/login`     | Berfungsi   | Login Supabase Auth; hanya `profiles.role = admin` yang diterima |
| `/admin/dashboard` | Terproteksi | Ringkasan angka dari layanan mock                 |
| `/admin/reports`   | Terproteksi | Daftar laporan masuk                              |
| `/admin/claims`    | Terproteksi | Daftar klaim kepemilikan                          |
| `/admin/items`     | Terproteksi | Daftar barang temuan                              |
| `/admin/activity`  | Terproteksi | Riwayat aktivitas                                 |

Semua halaman admin selain login diarahkan ke `/admin/login` bila tidak ada
sesi admin yang sah. Data yang ditampilkan masih berasal dari layanan mock;
otorisasi dan sesi sudah nyata.

## Struktur direktori

```text
src/
├─ app/
│  ├─ (public)/              # Layout publik: header + footer
│  │  ├─ page.tsx            # Beranda
│  │  ├─ catalog/            # Katalog + detail
│  │  ├─ report/             # Kerangka formulir laporan
│  │  ├─ claim/[id]/         # Kerangka formulir klaim
│  │  └─ track/              # Kerangka pelacakan
│  ├─ admin/
│  │  ├─ login/              # Login admin (Supabase Auth)
│  │  └─ (panel)/            # Shell admin: sidebar + topbar (terproteksi)
│  ├─ error.tsx              # Error boundary global
│  ├─ not-found.tsx          # 404 global
│  ├─ globals.css            # Design token + Tailwind
│  ├─ layout.tsx             # Root layout, font, metadata
│  ├─ robots.ts / sitemap.ts
├─ components/
│  ├─ ui/                    # Primitif shadcn/ui
│  ├─ layout/                # Header, footer, navigasi, shell admin
│  ├─ shared/                # Komponen lintas halaman
│  ├─ home/                  # Section khusus beranda
│  └─ admin/                 # Komponen khusus portal admin
├─ config/                   # Site config & metadata
├─ data/mock/                # Data mock terpusat
├─ actions/                  # Server Action: auth, mutasi admin
├─ hooks/                    # Hook reusable
├─ lib/                      # Format, label, paginasi, URL, cn
│  ├─ auth/                  # Verifikasi sesi + peran admin (server)
│  └─ supabase/              # Klien, config, error, refresh cookie
├─ proxy.ts                  # Refresh sesi & penjaga rute /admin
├─ services/
│  ├─ contracts/             # Interface ItemService, ReportService, ClaimService
│  ├─ mock/                  # Implementasi in-memory
│  └─ index.ts               # Registry layanan
└─ types/                    # Model data bertipe
```

## Sistem desain

Token didefinisikan di `src/app/globals.css` dan dipakai lewat utilitas
Tailwind (mis. `bg-background`, `text-muted-foreground`, `border-border`).

### Warna

| Token                | Nilai     | Pemakaian                          |
| -------------------- | --------- | ---------------------------------- |
| `--background`       | `#fffbee` | Latar halaman                      |
| `--card`             | `#ffffff` | Permukaan kartu                    |
| `--primary`          | `#ff9cd2` | Aksen utama (selalu dengan teks gelap) |
| `--primary-strong`   | `#b4266b` | Teks/tautan pink yang terbaca      |
| `--secondary`        | `#d9ecff` | Sorotan sekunder, badge            |
| `--foreground`       | `#252525` | Teks utama                         |
| `--muted-foreground` | `#737373` | Teks sekunder                      |
| `--border`           | `#e5e5e5` | Garis pemisah                      |

Warna status (`success`, `warning`, `info`, `destructive`) juga tersedia
sebagai token semantik.

### Tipografi & bentuk

- `font-heading` → Plus Jakarta Sans untuk judul.
- `font-sans` → Inter untuk teks isi.
- Skala radius konsisten dari `--radius` (`rounded-lg`, `rounded-xl`, dst.).
- Bayangan halus dan satu pola kartu: `rounded-xl border bg-card`.

### Komponen reusable

`Button`, `Input`, `Select`, `Textarea`, `Badge`, `Card`, `Dialog`,
`AlertDialog` (konfirmasi), `DropdownMenu`, `Sheet`, `Table`, `Skeleton`,
`Spinner`, serta komponen domain: `SearchBar`, `StatusBadge`, `EmptyState`,
`ErrorState`, `LoadingState`, `Pagination`, `PhaseNotice`, `ItemCard`.

Komponen aplikasi memakai `cn()` dari `@/lib/utils` (re-export paket `cn`);
primitif shadcn di `components/ui` mengimpor langsung dari paket `cn` dan
memakai Radix. Jangan mengubah impor tersebut saat menambah komponen baru.

## Model data

`src/types/` memuat kontrak domain:

- `FoundItem` — barang temuan: kode, kategori, lokasi, status, tanggal.
- `ItemReport` — laporan temuan dari pengguna.
- `Claim` — klaim kepemilikan beserta status verifikasi.
- `PaginatedResult<T>`, `ItemQuery`, `ItemStats`, dan tipe umum lain.

Label status dan format tanggal/relatif dipusatkan di `src/lib/labels.ts` dan
`src/lib/format.ts`, sehingga UI tidak menebak teks.

## Lapisan layanan

UI tidak pernah mengimpor data mock secara langsung. Semua akses data melewati
kontrak di `src/services/contracts/`:

```ts
interface ItemService {
  list(query?: ItemQuery): Promise<PaginatedResult<FoundItem>>;
  getById(id: ID): Promise<FoundItem | null>;
  getByCode(code: string): Promise<FoundItem | null>;
  getFeatured(limit?: number): Promise<FoundItem[]>;
  getStats(): Promise<ItemStats>;
  create(input: CreateItemInput): Promise<FoundItem>;
  updateStatus(id: ID, status: ItemStatus): Promise<FoundItem>;
}
```

`src/services/index.ts` adalah satu-satunya titik pemasangan implementasi:

```ts
const itemService: ItemService = new MockItemService();
const reportService: ReportService = new MockReportService(itemService);
const claimService: ClaimService = new MockClaimService(itemService);
```

Implementasi mock menyimpan state di memori, meniru latensi jaringan
(`MOCK_SERVICE_LATENCY`, default `120` ms), dan melakukan filter/paginasi
sungguhan.

### Pindah ke Supabase (Fase 2)

1. Buat `SupabaseItemService`, `SupabaseReportService`, `SupabaseClaimService`
   yang mengimplementasikan interface yang sama.
2. Ganti tiga baris di `src/services/index.ts` (atau pilih implementasi lewat
   environment variable).
3. Tidak ada halaman atau komponen yang perlu diubah.

Katalog publik dan detail barang sudah tersambung ke Supabase melalui
`src/services/supabase/public-catalog.ts` (baca saja, peran `anon`). Yang belum
tersambung: adapter layanan bisnis admin/laporan/klaim, unggah berkas dari
formulir mock, dan notifikasi. Skema, RLS, klien Supabase, serta autentikasi
admin sudah ada.

## Catatan implementasi

- **Cache Components** aktif. Data async dan `usePathname()` dibungkus
  `<Suspense>` dengan fallback statis agar shell bisa diprerender.
- **Tahun copyright** statis di `siteConfig.copyrightYear` agar aman saat
  prerender.
- **Navigasi aktif** dihitung di Client Component terpisah
  (`desktop-nav`, `mobile-nav`, `admin-nav-list`), dengan fallback tanpa hook.
- **Autentikasi admin aktif (Fase 9B).** Login/logout memakai Supabase Auth;
  `/admin/*` dijaga oleh `src/proxy.ts`, layout, dan setiap halaman. Peran
  dibaca dari `profiles.role` di server — lihat `docs/admin-auth.md`.
- **Tidak ada tombol dekoratif.** Aksi yang belum tersedia ditandai lewat
  `PhaseNotice` atau dinonaktifkan dengan penjelasan.

## Batasan saat ini

- Katalog dan detail barang sudah membaca data nyata dari Supabase. Formulir
  lapor, lacak, klaim, dan aksi admin masih memakai layanan mock; belum
  menyimpan ke Postgres.
- `description_public`, `photo_path`, dan `storage_location` belum diizinkan
  untuk `anon`, sehingga kartu/detail memakai placeholder kategori dan
  deskripsi yang dilindungi. Jangan menambah kolom itu ke query katalog tanpa
  grant yang disetujui.
- Unggah berkas baru tersedia di lapisan storage server; formulir mock belum
  dapat mengunggah karena belum ada baris pemilik di Postgres.
- Belum ada pengujian otomatis.
- Data mock hanya bertahan selama proses server hidup.
