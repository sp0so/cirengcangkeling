# Panduan Sistem — Cireng Cangkeling (`SYSTEM-GUIDE.md`)

Dokumen ini menjelaskan arsitektur, struktur folder, fungsi setiap file, teknologi yang digunakan, serta daftar API dan RPC pada sistem informasi manajemen **Cireng Cangkeling**.

---

## 1. Teknologi yang Digunakan

| Lapisan | Teknologi | Versi / Keterangan |
|---|---|---|
| **Framework Frontend & API** | Next.js (App Router, Webpack) | `^16.4.6` |
| **UI Library** | React & React DOM | `19.3.0` |
| **Bahasa Pemrograman** | TypeScript | `^5` (path alias `@/*` dan `@backend/*`) |
| **Styling & Animasi** | Tailwind CSS v4, Motion (`motion/react`), GSAP, Lenis | UI responsif, transisi halaman, smooth scroll |
| **Database & Auth & Storage** | PostgreSQL (Supabase), `@supabase/supabase-js`, `@supabase/ssr` | Auth berbasis cookie SSR, RLS, RPC atomik, Storage |
| **Pengujian & Linting** | Vitest (`^3.1.4`), ESLint (`^9`), `tsc --noEmit` | Unit test logika & adapter |
| **CI/CD Database** | GitHub Actions + Supabase CLI (`supabase db push --remote --yes`) | Otomatisasi migrasi ke Supabase saat push ke `main` |

---

## 2. Arsitektur 3 Pilar Utama

```text
frontend/ (UI Next.js + Route Adapter)
   │  memanggil @backend/services/* dan /api/*
   ▼
backend/  (Layanan Domain, Auth Guard, Koneksi Supabase, Kontrak Tipe)
   │  memanggil Supabase Auth, PostgREST, RPC, dan Storage
   ▼
database/ (Skema PostgreSQL, RLS, Trigger, RPC Atomik, Seed)
```

---

## 3. Penjelasan per Direktori & File

### A. Root Workspace & Pendukung
| File / Folder | Fungsi |
|---|---|
| `package.json` | Konfigurasi npm workspace (`frontend`) dan skrip root (`dev`, `build`, `start`, `lint`, `typecheck`, `test`). |
| `tsconfig.json` | Konfigurasi TypeScript root dengan alias `@/*` dan `@backend/*`. |
| `next.config.ts` | Konfigurasi Next.js root. |
| `PRODUCT.md` / `design.md` | Dokumen spesifikasi produk dan desain UI/UX. |
| `.github/workflows/supabase-migrate.yml` | Workflow GitHub Actions yang menginstal Supabase CLI dan menjalankan `supabase link` + `supabase db push --remote --yes --workdir database` ketika ada perubahan migrasi di branch `main` (atau via `workflow_dispatch`). |

---

### B. `backend/` — Lapisan Logika, Keamanan & Koneksi Supabase

#### `backend/` (Root)
| File | Fungsi |
|---|---|
| `backend/types.ts` | Tipe domain inti (`User`, `BusinessProfile`, `PublicCatalogItem`, `Product`, `RawMaterial`, `Shift`, `Transaction`, `Expense`, dll.). |
| `backend/contracts.ts` | Interface kontrak service (`AuthAdapter`, `CashierAdapter`, `OwnerAdapter`, `PublicAdapter`) sebagai batas komunikasi frontend–backend. |

#### `backend/core/` — Utilitas Server-Side
| File | Fungsi |
|---|---|
| `backend/core/auth.ts` | `requireAuth(requiredPermission?)` & `hasPermission()` — memverifikasi sesi Supabase dari `auth.uid()`, membaca `profiles`, menolak akun nonaktif, dan memeriksa izin (`owner`, `kasir`, `stock_receive`, `production_record`). |
| `backend/core/errors.ts` | `AppError`, `mapSupabaseError()`, dan `errorResponse()` — memetakan error PostgreSQL/Supabase menjadi taksonomi error HTTP standar (`VALIDATION`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `INSUFFICIENT_STOCK`, `DUPLICATE`, `IMPORT_INVALID`, `UNAVAILABLE`) tanpa membocorkan detail internal DB. |
| `backend/core/date.ts` | `toJakartaRange()` — mengonversi tanggal bisnis `YYYY-MM-DD` menjadi rentang waktu ISO inklusif-eksklusif `[start, nextDayEnd)` berzona waktu `Asia/Jakarta` (`+07:00`). |
| `backend/core/index.ts` | Barrel export untuk `auth`, `date`, dan `errors`. |

#### `backend/supabase/` — Klien & Middleware Supabase
| File | Fungsi |
|---|---|
| `backend/supabase/client.ts` | Membuat browser Supabase client (`createBrowserClient`) untuk komponen klien / service browser. |
| `backend/supabase/server.ts` | Membuat server Supabase client (`createServerClient`) berbasis `cookies()` Next.js untuk Route Handler & Server Component. |
| `backend/supabase/admin.ts` | Membuat admin Supabase client menggunakan `SUPABASE_SERVICE_ROLE_KEY` (khusus server-side untuk operasi hak tinggi seperti membuat user Auth). |
| `backend/supabase/middleware.ts` | `updateSession()` — menyegarkan sesi Auth pada setiap request dan menegakkan proteksi rute server-side (mengarahkan user belum login ke `/login` dan memblokir kasir dari rute Owner). |
| `backend/supabase/index.ts` | Barrel export klien Supabase. |

#### `backend/services/` — Layanan Domain & Adapter Data
| File | Fungsi |
|---|---|
| `backend/services/publicService.ts` | Mengambil katalog publik dari view `v_public_catalog` dan profil usaha publik dari `v_public_business_profile` (mendukung mode fixture lokal saat `NEXT_PUBLIC_LOCAL_DATA_MODE=true` di development). |
| `backend/services/authService.ts` | Autentikasi login (`loginWithRole`), membaca sesi aktif (`getCurrentSession`) beserta flag `can_receive_stock` & `can_record_production`, serta `logout`. |
| `backend/services/cashierService.ts` | Layanan operasional kasir & POS: daftar produk kasir, buka/tutup shift (`close_cashier_shift`), checkout transaksi (`process_pos_checkout`), dan riwayat transaksi/shift. |
| `backend/services/ownerService.ts` | Layanan khusus Owner: ringkasan dashboard, CRUD produk/kategori/bahan baku, penerimaan pembelian (`record_purchase_receipt`), eksekusi produksi (`execute_production_batch`), penyesuaian stok (`stock_adjustments`), ringkasan keuangan & pengeluaran, pratinjau impor CSV marketplace, profil usaha, serta manajemen akun & izin kasir (`/api/staff`). |
| `backend/services/supabaseService.ts` | Helper pengecekan koneksi Supabase (`getClientSafe`, `checkSupabaseConnection`). |
| `backend/services/posService.ts` | Service POS legacy/pendukung untuk manajemen sesi kasir dan checkout RPC. |
| `backend/services/inventoryService.ts` | Service inventaris legacy/pendukung untuk produk, kategori, dan bahan baku. |
| `backend/services/productionService.ts` | Service produksi legacy/pendukung untuk resep dan riwayat batch produksi. |
| `backend/services/financeService.ts` | Service keuangan legacy/pendukung untuk catatan pengeluaran dan ringkasan finansial. |
| `backend/services/marketplaceService.ts` | Parser & service impor batch marketplace legacy/pendukung. |
| `backend/services/index.ts` | Barrel export seluruh service di `backend/services/`. |

---

### C. `frontend/` — Antarmuka Pengguna & Adaptor HTTP Next.js

#### Konfigurasi & Middleware `frontend/`
| File | Fungsi |
|---|---|
| `frontend/proxy.ts` | Entry middleware Next.js 16 yang meneruskan request ke `updateSession()` di `@backend/supabase/middleware`. |
| `frontend/tsconfig.json` | Konfigurasi TypeScript frontend dengan alias `@/*` (`./*`) dan `@backend/*` (`../backend/*`). |
| `frontend/vitest.config.ts` | Konfigurasi Vitest (`environment: 'node'`) dengan alias `@` dan `@backend`. |
| `frontend/next.config.ts` | Konfigurasi build Next.js (`reactStrictMode: true`). |

#### `frontend/app/api/` — HTTP API Route Handlers (Next.js Server)
| File | Fungsi |
|---|---|
| `frontend/app/api/health/route.ts` | Endpoint `GET /api/health` untuk memeriksa kesiapan environment dan koneksi ke `v_public_business_profile`. |
| `frontend/app/api/staff/route.ts` | Endpoint `POST /api/staff` (khusus Owner) untuk membuat akun kasir baru di Supabase Auth + `public.profiles`. |
| `frontend/app/api/staff/[id]/route.ts` | Endpoint `PATCH /api/staff/[id]` (khusus Owner) untuk memperbarui status aktif serta izin `can_receive_stock` & `can_record_production` kasir. |

#### `frontend/app/` — Halaman (Route Groups)
| Route Group / File | Layar & Fungsi |
|---|---|
| `app/layout.tsx`, `globals.css`, `error.tsx`, `loading.tsx` | Root layout, font (`Plus Jakarta Sans`, `Source Code Pro`), global CSS Tailwind v4, error boundary, dan loading state. |
| `app/(public)/` (`page.tsx`, `menu/page.tsx`, `cara-pesan/page.tsx`, `layout.tsx`) | Halaman publik (`P01` Beranda, `P02` Menu Produk, `P03` Cara Pesan) yang membaca data aman publik via `publicService`. |
| `app/(auth)/login/page.tsx` | Halaman login staf (`S01`) dengan pemilihan peran (`owner` / `kasir`) melalui `authService`. |
| `app/(kasir)/kasir/` (`pos/page.tsx`, `riwayat/page.tsx`, `shift/page.tsx`, `layout.tsx`) & `app/kasir/page.tsx` | Area Kasir (`K01` POS Checkout, `K02` Riwayat Transaksi, `K03` Kelola Shift). |
| `app/(owner)/` (`dashboard/`, `data-master/produk/`, `operasional/persediaan/`, `penjualan/`, `keuangan/`, `laporan/`, `marketplace/import/`, `pengaturan/`, `layout.tsx`) | Area Owner (`O01`–`O08`) untuk dashboard, master produk, pengadaan/produksi/opname, monitor penjualan, keuangan, laporan, impor marketplace, serta pengaturan profil & akun kasir. |
| `app/(sandbox)/dev/sandbox/page.dev.tsx` | Halaman sandbox terisolasi untuk pratinjau komponen UI saat pengembangan. |

#### `frontend/app/components/` & `frontend/app/features/`
| Direktori | Fungsi |
|---|---|
| `components/ui/` | Komponen dasar reusable (`Button`, `Badge`, `Card`, `Dialog`, `Dropdown`, `Input`, `Table`, `Tabs`, `Toast`). |
| `components/shells/` | Layout shell untuk area publik (`PublicShell.tsx`) dan area staf (`StaffShell.tsx`). |
| `components/feedback/` | Komponen status UI (`BrandLoader.tsx`, `Skeleton.tsx`, `StateView.tsx`). |
| `components/motion/` | Primitif animasi (`MotionPrimitives.tsx`, `PublicSmoothScroll.tsx`, `ScrollReveal.tsx`, `SplitTextReveal.tsx`). |
| `components/Icons.tsx` & `components/sandbox/SandboxClient.tsx` | Koleksi ikon SVG kustom dan client wrapper sandbox. |
| `features/auth/LoginInfoPanel.tsx` | Panel informasi login pada halaman autentikasi. |
| `features/public/` | Komponen khusus publik: `ProductCard.tsx` dan `OrderChannelDialog.tsx` (modal kanal pesan). |

#### `frontend/app/lib/` — Utilitas, State, Kontrak & Tes Frontend
| File / Folder | Fungsi |
|---|---|
| `lib/state/SessionContext.tsx` | React Context penyedia sesi user aktif (`user`, `isLoading`, `refreshSession`, `logout`). |
| `lib/types.ts` | Re-export tipe dari `@backend/types`. |
| `lib/contracts/` | `index.ts` (DTO & kontrak UI–Backend) dan `initialFigmaProfile.ts` (fallback profil awal). |
| `lib/calculations.ts` & `lib/formatters.ts` | Kalkulasi subtotal/kembalian/HPP/shift dan pemformatan angka/Rupiah/tanggal. |
| `lib/csvParser.ts` | Parser CSV klien untuk pratinjau impor laporan marketplace. |
| `lib/motion.ts` | Konfigurasi varian animasi Motion. |
| `lib/devSandbox.ts` & `lib/useIsolatedSandboxPreview.ts` | Utilitas mode sandbox pengembangan. |
| `lib/fixtures/` | `devFixtures.ts` dan `localLoginCredentials.ts` untuk data dummy development lokal. |
| `lib/__tests__/` | Unit test Vitest (`backendHelpers.test.ts`, `publicService.test.ts`, `posAndFinance.test.ts`, `designSystemFoundation.test.ts`, `loginInfo.test.ts`, `sandbox.test.ts`). |

---

### D. `database/` — Skema PostgreSQL & Migrasi Supabase

| File | Fungsi |
|---|---|
| `20261204000001_initial_schema.sql` | 21 tabel inti, 9 enum, dan indeks dasar (profil, produk, bahan baku, supplier, pembelian, resep, produksi, shift, POS, ledger stok, pengeluaran, marketplace, audit log). |
| `20261204000002_business_logic_triggers.sql` | Trigger `updated_at` dan versi awal RPC `process_pos_checkout`, `execute_production_batch`, `close_cashier_shift`. |
| `20261204000003_rls_policies.sql` | Aktivasi RLS dan policy dasar Owner vs Kasir serta helper `is_owner()` & `is_cashier()`. |
| `20261204000004_seed_data.sql` | Data awal minimum (`business_profiles` default serta profil `owner@cirengcangkeling.com` dan `kasir@cirengcangkeling.com`). |
| `20261204000005_expanded_features_schema.sql` | Tambahan tabel v2 (`raw_material_categories`, `sales_channels`, `product_mappings`, `sales_import_errors`, `other_incomes`, `payments`, `stock_adjustments`, `stock_adjustment_details`) dan trigger penyesuaian stok. |
| `20261204000006_remediation_fixes.sql` | Sequence `sales_invoice_seq` & `production_batch_seq`, `idempotency_key` POS, trigger sinkronisasi kas keluar shift, dan penguatan RLS. |
| `20261204000007_v24_revisions.sql` | Revisi v2.4: izin granular kasir (`can_receive_stock`, `can_record_production`), kolom profil & produk unggulan dinamis, view publik (`v_public_catalog`, `v_public_business_profile`), status pembayaran pembelian + RPC `record_purchase_receipt`, snapshot HPP terjual, provenance impor marketplace, dan perbaikan keamanan idempotency & anti-minus stok. |
| `20261204000008_storage_buckets.sql` | Pembuatan bucket Storage `public-assets` (baca publik, tulis Owner) dan `private-proofs` (baca Owner, unggah Owner/Kasir pada foldernya) beserta RLS `storage.objects`. |
| `database/supabase/schema.sql` | Gabungan skema konsolidasi (`001`–`008` tanpa seed). |
| `database/supabase/seed.sql` | Salinan skrip seed awal (`004`). |

---

## 4. Dokumentasi API & RPC

### 4.1 HTTP REST API (`frontend/app/api/`)

| Method & Endpoint | Akses | Kegunaan & Alur |
|---|---|---|
| `GET /api/health` | Publik | Mengecek ketersediaan variabel environment Supabase dan melakukan query ringan ke `v_public_business_profile`. Mengembalikan `200 { ok: true, supabase: "connected" }` atau `503`. |
| `POST /api/staff` | Owner (`requireAuth('owner')`) | Membuat akun kasir baru secara aman dari server menggunakan `createAdminClient()` (`supabase.auth.admin.createUser` dengan `email_confirm: true` + upsert ke `public.profiles`) tanpa memutus sesi login Owner. |
| `PATCH /api/staff/[id]` | Owner (`requireAuth('owner')`) | Memperbarui `is_active`, `can_receive_stock`, dan `can_record_production` pada akun ber-role `kasir`. Menolak Owner menonaktifkan dirinya sendiri. |

### 4.2 Supabase RPC (`SECURITY DEFINER` Stored Procedures)

| Nama RPC | Akses | Kegunaan |
|---|---|---|
| `process_pos_checkout` | Owner / Kasir pemilik shift aktif | Mencatat transaksi POS secara atomik: validasi otorisasi & sesi aktif (`FOR UPDATE`), cek `idempotency_key`, generate nomor invoice `INV-YYYYMMDD-XXXX` (`Asia/Jakarta`), kunci stok produk, simpan `sales_transactions`, `sales_transaction_details` (beserta `unit_hpp_snapshot`), `payments`, kurangi stok, catat `inventory_movements`, dan perbarui total kas shift. |
| `record_purchase_receipt` | Owner / Kasir berizin `can_receive_stock` | Mencatat penerimaan pembelian bahan baku secara atomik dengan `idempotency_key`, mengunci baris `raw_materials` (`FOR UPDATE`), menambah stok, memperbarui `cost_per_unit` (khusus Owner), dan mencatat `expenses` hanya sebesar `paid_amount > 0`. Jika dipanggil kasir, nominal biaya disembunyikan/diabaikan. |
| `execute_production_batch` | Owner / Kasir berizin `can_record_production` | Mencatat produksi batch `BATCH-YYYYMMDD-XXX` dengan resep opsional maupun input bahan manual, mengunci bahan baku & produk (`FOR UPDATE`), memvalidasi stok bahan mencukupi, mengurangi stok bahan (`production_out`), menambah stok produk (`production_in`), dan menghitung HPP (disembunyikan dari respons jika pemanggil bukan Owner). |
| `close_cashier_shift` | Owner / Kasir pemilik shift | Menutup shift kasir secara atomik (`FOR UPDATE`), menghitung `expected_cash = opening_cash + total_cash_sales - total_cash_expenses - total_cash_refunds`, selisih kas (`cash_difference`), mendukung `force_close` khusus Owner, dan menulis jejak ke `audit_logs`. |

### 4.3 Public-Safe Views & Storage Buckets

| Resource | Akses | Kegunaan |
|---|---|---|
| `v_public_catalog` | `anon`, `authenticated` (`SELECT`) | Menyajikan daftar produk aktif beserta kategori, harga jual, foto, urutan unggulan (`is_featured`, `featured_order`), dan `stock_status` (`available` / `low` / `out`) tanpa mengekspos `estimated_hpp` maupun stok mentah. |
| `v_public_business_profile` | `anon`, `authenticated` (`SELECT`) | Menyajikan profil usaha, jam buka, WhatsApp, dan tautan kanal pesan (`GoFood`, `GrabFood`, `ShopeeFood`, `Shopee`) untuk halaman publik. |
| Bucket `public-assets` | Baca: `anon`, `authenticated`; Tulis: Owner | Menyimpan gambar produk, logo usaha, dan gambar hero. |
| Bucket `private-proofs` | Baca: Owner; Unggah: Owner & Kasir (`<uid>/...`) | Menyimpan bukti pengeluaran, pemasukan, dan file arsip impor. |
