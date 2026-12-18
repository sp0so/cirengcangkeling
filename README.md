# Cireng Cangkeling — Sistem Informasi Manajemen & POS (v2.4)

Aplikasi web **Sistem Informasi Manajemen (MIS) & Point of Sale (POS)** terintegrasi untuk operasional harian UMKM kuliner **Cireng Cangkeling** (varian **Siap Makan** dan **Frozen**). Sistem ini menyatukan katalog publik, kasir POS, manajemen shift, persediaan bahan baku & produksi, pencatatan keuangan, impor laporan marketplace multi-format, serta pelaporan operasional dalam satu platform.

---

## 1. Teknologi yang Digunakan

| Lapisan | Teknologi | Keterangan |
|---|---|---|
| **Framework & Routing** | Next.js 16 (App Router, Webpack) | SSR, Middleware proteksi rute, dan API Route Handlers |
| **Antarmuka (UI)** | React 19, TypeScript, Tailwind CSS v4 | Komponen modular, responsif, dan *type-safe* |
| **Animasi & Interaksi** | Motion (`motion/react`), GSAP, Lenis | Transisi halaman, *scroll reveal*, dan *smooth scroll* (halaman publik) |
| **Database, Auth & Storage** | Supabase (PostgreSQL, Auth, RLS, Storage) | Autentikasi sesi cookie SSR, Row Level Security, dan transaksi atomik |
| **Pemrosesan Dokumen** | `xlsx` (SheetJS), `unpdf` | Parsing laporan `.xlsx`/`.xls`/`.csv`/`.pdf` dan ekspor laporan `.xlsx` |
| **Pengujian & Kualitas** | Vitest, ESLint 9, TypeScript (`tsc --noEmit`) | Unit test logika bisnis, validasi tipe, dan linting |

---

## 2. Arsitektur & Struktur Direktori

```text
cireng-cangkeling/
├── frontend/                   # Aplikasi Next.js 16 (UI, Route Pages, API Routes)
│   ├── app/
│   │   ├── (public)/           # Halaman publik: Beranda (/), Menu (/menu), Cara Pesan (/cara-pesan)
│   │   ├── (auth)/             # Halaman login staf (/login)
│   │   ├── (owner)/            # Portal Owner (/dashboard, /data-master/produk, /operasional/persediaan, dll.)
│   │   ├── (kasir)/            # Portal Kasir (/kasir/pos, /kasir/riwayat, /kasir/shift)
│   │   ├── (sandbox)/          # Pratinjau UI terisolasi untuk pengembangan lokal
│   │   ├── api/                # Next.js API Route Handlers (/api/health, /api/staff, /api/marketplace/*)
│   │   ├── components/         # Komponen UI reusable, shells, motion, dan feedback states
│   │   ├── features/           # Komponen spesifik fitur (kartu produk, dialog saluran pesan, panel login)
│   │   └── lib/                # Kalkulasi, formatter, parser, cetak struk termal, state sesi, & unit tests
│   ├── public/images/          # Aset gambar produk & logo usaha
│   ├── .env.example            # Template variabel lingkungan (tanpa nilai rahasia)
│   └── proxy.ts                # Entry middleware Next.js yang meneruskan ke updateSession()
├── backend/                    # Lapisan layanan domain, validasi server, dan klien Supabase
│   ├── core/                   # Auth guard (requireAuth), error taxonomy, helper tanggal, parser laporan
│   ├── services/               # Service domain (publicService, authService, cashierService, ownerService, dll.)
│   ├── supabase/               # Klien browser/server/admin & middleware otorisasi rute
│   ├── contracts.ts            # Kontrak antarmuka layanan
│   └── types.ts                # Definisi tipe domain inti
├── database/                   # Skema PostgreSQL, trigger, RLS, RPC atomik, dan migrasi Supabase
│   └── supabase/migrations/    # Skrip migrasi inkremental & seed default non-sensitif
├── docs/                       # Dokumentasi spesifikasi (PRD.md, SRS.md, BACKEND-HANDOFF.md, SYSTEM-GUIDE.md)
├── package.json                # Konfigurasi npm workspace
└── tsconfig.json               # Konfigurasi TypeScript root & path alias (@/*, @backend/*)
```

---

## 3. Peran Pengguna & Kontrol Akses

Sistem menerapkan kontrol akses berbasis peran yang diverifikasi di sisi server dan database (Row Level Security):

1. **Pengunjung Publik (Tanpa Login)**
   - Mengakses Beranda, Menu Produk, dan Cara Pesan.
   - Melihat produk aktif, kategori, harga jual, status ketersediaan (`Tersedia`, `Stok Terbatas`, `Habis`), info outlet, serta tautan saluran pemesanan resmi (ShopeeFood, Shopee, GoFood, GrabFood, WhatsApp).
   - Tidak dapat mengakses data biaya produksi/HPP, jumlah stok mentah, transaksi internal, atau halaman staf.

2. **Owner (`owner`)**
   - Akses penuh ke seluruh modul operasional, master data, keuangan, laporan, impor marketplace, profil usaha, dan manajemen akun/izin kasir.
   - Dapat mengakses POS internal **hanya jika tidak ada akun kasir yang sedang aktif menjalankan shift** (jika ada kasir aktif bertugas, akses Owner ke `/kasir/*` dikunci otomatis demi integritas kas shift).

3. **Kasir (`kasir`)**
   - Mengakses POS (`/kasir/pos`), riwayat transaksi pribadi (`/kasir/riwayat`), dan pengelolaan shift pribadi (`/kasir/shift`).
   - Memiliki izin tambahan opsional (**Terima Stok** dan **Catat Produksi**) yang **nonaktif secara bawaan** dan hanya dapat diaktifkan/dinonaktifkan oleh Owner.
   - Tidak dapat mengakses halaman Owner maupun melihat data biaya/HPP sensitif.

---

## 4. Daftar Layar & Rute Aplikasi

| Area | Kode | Layar | Rute |
|---|---|---|---|
| **Publik** | `P01` | Beranda | `/` |
| **Publik** | `P02` | Menu Produk | `/menu` |
| **Publik** | `P03` | Cara Pesan | `/cara-pesan` |
| **Autentikasi** | `S01` | Login Staf | `/login` |
| **Owner** | `O01` | Dashboard Owner | `/dashboard` |
| **Owner** | `O02` | Manajemen Produk & Resep | `/data-master/produk` |
| **Owner** | `O03` | Persediaan (Bahan Baku, Pembelian, Produksi, Opname) | `/operasional/persediaan` |
| **Owner** | `O04` | Penjualan Terkonsolidasi & Monitor Shift | `/penjualan` |
| **Owner** | `O05` | Manajemen Keuangan & Pengeluaran | `/keuangan` |
| **Owner** | `O06` | Laporan Operasional & Keuangan | `/laporan` |
| **Owner** | `O07` | Pengaturan Usaha & Akun Kasir | `/pengaturan` |
| **Owner** | `O08` | Impor Laporan Marketplace | `/marketplace/import` |
| **Kasir** | `K01` | Kasir / POS | `/kasir/pos` |
| **Kasir** | `K02` | Riwayat Transaksi Kasir | `/kasir/riwayat` |
| **Kasir** | `K03` | Shift Saya | `/kasir/shift` |

---

## 5. Rincian Fitur Utama

### A. Katalog Publik & Saluran Resmi
- Menampilkan varian **Siap Makan** dan **Frozen** secara *read-only* dari tampilan publik yang aman.
- Pencarian nama varian, filter tab kategori, detail produk, dan dialog saluran pemesanan resmi.
- Pengunjung dapat langsung menghubungi WhatsApp resmi atau membuka tautan marketplace yang telah dikonfigurasi Owner.

### B. Kasir POS, Struk Termal & Manajemen Shift
- **Buka/Tutup Shift:** Kasir memasukkan modal kas awal saat membuka shift, memantau penjualan tunai berjalan, lalu memasukkan kas fisik aktual saat menutup shift untuk menghitung selisih kas otomatis. Owner dapat melakukan *force close* shift bila diperlukan.
- **POS Checkout:** Pencarian produk cepat, filter kategori, kontrol keranjang dengan validasi batas stok (mencegah penambahan melebihi stok tersedia), dukungan metode pembayaran **Tunai** (dengan hitung kembalian otomatis), **QRIS**, dan **Transfer**.
- **Anti-Duplikasi & Atomik:** Setiap checkout dilindungi kunci transaksi unik agar pengiriman berulang tidak menggandakan penjualan atau pemotongan stok.
- **Cetak Struk Termal 58mm:** Fitur **Cetak Struk Termal** mencetak struk khusus ukuran kertas termal 58mm secara terisolasi (nomor invoice, waktu, kasir, rincian item, subtotal, diskon, total, bayar, dan kembalian) dari halaman POS maupun Riwayat Transaksi.

### C. Manajemen Produk, Resep & Persediaan
- **Produk & Resep Standar:** Tambah/edit produk, unggah foto ke penyimpanan publik, atur batas stok minimum, tandai produk pilihan beranda, dan kelola komposisi resep bahan baku opsional. Penghapusan produk otomatis mengarsipkan produk jika sudah memiliki riwayat transaksi/produksi agar jejak audit tetap utuh.
- **Pembelian / Penerimaan Stok:** Mendukung penerimaan **Bahan Baku** (atomik beserta pembaruan harga pokok & pencatatan pengeluaran otomatis bila lunas) dan **Produk Siap Jual**.
- **Produksi Hybrid:** Mendukung produksi batch dengan resep standar (komposisi terisi otomatis sesuai output) maupun input pemakaian bahan baku manual, dengan validasi stok bahan mencukupi sebelum mengurangi bahan dan menambah stok produk jadi.
- **Penyesuaian Stok (Stock Opname):** Penyesuaian stok bahan baku/produk jadi dengan proyeksi saldo dan penolakan otomatis jika hasil saldo bernilai negatif.

### D. Impor Laporan Marketplace & Konsolidasi Penjualan
- Mendukung unggah multi-file (`.pdf`, `.xlsx`, `.xls`, `.csv`) untuk **ShopeeFood**, **Shopee**, **GoFood**, dan **GrabFood**.
- Deteksi platform otomatis, pemetaan kolom fleksibel, konversi format tanggal, pratinjau baris valid/duplikat/konflik/tidak valid sebelum disimpan, serta pencegahan duplikasi lintas batch.
- Data penjualan POS internal dan marketplace terintegrasi pada halaman **Penjualan** (`/penjualan`) dan **Laporan** (`/laporan`).

### E. Keuangan, Laporan & Pengaturan
- **Keuangan:** Ringkasan pendapatan bruto/bersih, arus kas masuk/keluar, serta pencatatan pengeluaran operasional dengan kategori dan sumber dana.
- **Laporan & Ekspor:** Laporan Penjualan, Pengadaan, Persediaan, Produksi, dan Keuangan dengan filter rentang tanggal, ekspor langsung ke **Excel (`.xlsx`)**, serta cetak **PDF**.
- **Pengaturan:** Pembaruan profil usaha publik (nama, slogan, alamat, jam operasional, WhatsApp, tautan 4 marketplace), pembuatan akun kasir baru dari server, serta pengaturan status aktif dan izin tambahan kasir.

---

## 6. Ringkasan API Internal

| Endpoint | Akses | Fungsi |
|---|---|---|
| `GET /api/health` | Publik | Memeriksa kesiapan konfigurasi dan keterhubungan layanan data publik |
| `POST /api/staff` | Owner | Membuat akun kasir baru secara aman tanpa memutus sesi Owner |
| `PATCH /api/staff/[id]` | Owner | Memperbarui status aktif serta izin tambahan akun kasir |
| `POST /api/marketplace/import/preview` | Owner | Mem-parsing dan memvalidasi file laporan marketplace sebelum disimpan |
| `POST /api/marketplace/import/commit` | Owner | Menyimpan transaksi marketplace tervalidasi ke database tanpa duplikasi |

---

## 7. Menjalankan Proyek Secara Lokal

### Prasyarat
- **Node.js** versi 18+ dan **npm**
- Proyek **Supabase** yang telah menjalankan skema migrasi di `database/supabase/migrations/`

### Langkah Instalasi

1. **Instal dependensi workspace:**
   ```bash
   npm install
   ```

2. **Siapkan variabel lingkungan:**
   Salin `frontend/.env.example` menjadi `frontend/.env.local`, lalu isi nilainya sesuai proyek Supabase Anda (jangan pernah mengunggah `.env.local` atau kunci rahasia ke Git):
   ```env
   NEXT_PUBLIC_SUPABASE_URL=<URL_PROYEK_SUPABASE_ANDA>
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY_PUBLIK_ANDA>
   SUPABASE_URL=<URL_PROYEK_SUPABASE_ANDA>
   SUPABASE_SERVICE_ROLE_KEY=<SERVICE_ROLE_KEY_PRIVAT_ANDA>
   NEXT_PUBLIC_LOCAL_DATA_MODE=false
   ```

3. **Jalankan server pengembangan:**
   ```bash
   npm run dev
   ```
   Buka aplikasi di `http://localhost:3000`.

---

## 8. Pengujian & Verifikasi Kualitas

Jalankan perintah berikut dari root workspace untuk memverifikasi tipe data, kualitas kode, unit test, dan build produksi:

```bash
# Pengecekan TypeScript (root & frontend)
npx tsc --noEmit
npm run typecheck

# Linting (ESLint)
npm run lint

# Unit & integration tests (Vitest)
npm run test

# Production build (Next.js)
npm run build
```

---

## 9. Catatan Keamanan

- Jangan pernah menyimpan *API key*, *service role key*, kata sandi akun staf, atau kredensial produksi di dalam kode sumber, README, maupun repositori Git.
- Seluruh operasi hak tinggi (pembuatan akun staf, checkout POS, penerimaan pembelian, eksekusi produksi, penutupan shift) diverifikasi di server/database menggunakan **Supabase Auth**, **RLS**, dan fungsi **`SECURITY DEFINER`**.
