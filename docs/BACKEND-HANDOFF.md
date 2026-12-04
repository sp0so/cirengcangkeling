# Cireng Cangkeling v2.4 — Backend Integration Handoff

Dokumen ini merangkum kontrak integrasi *frontend–backend*, pemetaan adapter, kapabilitas database/RPC yang telah terkonfirmasi ada vs yang masih berstatus **`BACKEND REQUIRED`**, serta kriteria penerimaan integrasi akhir.

---

## 1. Status Kapabilitas Backend Saat Ini

### A. Terkonfirmasi Tersedia di Skema & Migrasi Database
Berdasarkan `database/supabase/migrations/*` (`001`–`006`):
- **Tabel inti:** `profiles`, `business_profiles`, `product_categories`, `products`, `raw_materials`, `suppliers`, `purchases`, `purchase_details`, `recipes`, `recipe_details`, `productions`, `production_details`, `cashier_sessions`, `sales_transactions`, `sales_transaction_details`, `inventory_movements`, `expenses`, `marketplace_import_batches`, `marketplace_sales`, `marketplace_sales_details`, `audit_logs`.
- **RPC existing:**
  - `process_pos_checkout` (`006_remediation_fixes.sql`): Mendukung *idempotency key*, pemotongan stok produk, dan pembuatan struk (`sales_transactions` + `sales_transaction_details`).
  - `execute_production_batch` (`006_remediation_fixes.sql`): Mendukung eksekusi batch produksi **khusus produk yang sudah memiliki `recipes`**.
  - `close_cashier_shift` (`006_remediation_fixes.sql`): Mendukung penutupan normal & *force close* oleh Owner dengan penguncian baris (`FOR UPDATE`).
- **Proteksi Rute Server:** `frontend/app/lib/supabase/middleware.ts` & `frontend/proxy.ts`.

### B. Membutuhkan Implementasi Backend (`BACKEND REQUIRED`)
1. **Akses Publik Anon (`P01`–`P03`):** Instance Supabase aktif saat ini mengembalikan `404` pada `/rest/v1/business_profiles`; perlu kebijakan `SELECT` aman-`anon` atau *public view* untuk produk aktif dan profil usaha tanpa kolom sensitif (`estimated_hpp`, `cost_per_unit`).
2. **Keamanan Rute `O02`:** Penambahan `/data-master/produk` ke `OWNER_ONLY_PREFIXES` di `frontend/app/lib/supabase/middleware.ts` (saat ini hanya dijaga di sisi klien oleh `StaffShell.tsx`).
3. **Harga Otoritatif POS (`K01`):** `process_pos_checkout` saat ini masih membaca `unit_price` dari payload JSON `p_items`. Backend wajib me-resolve `selling_price` langsung dari tabel `products` di database.
4. **Penerimaan Pembelian Atomik (`O03`):** Belum ada RPC/endpoint atomik dengan `idempotencyKey` untuk menambah stok bahan baku/produk siap jual + mencatat `inventory_movements` + opsi pengeluaran kas (`expenses`).
5. **Produksi Tanpa Resep (`O03`):** `execute_production_batch` menolak produk yang belum memiliki entri di tabel `recipes`. Backend perlu mendukung array bahan baku manual saat `recipes` tidak ada.
6. **Penyesuaian Stok Atomik (`O03`):** Belum ada RPC penyesuaian stok (`adjustStock`) dengan penguncian baris, penolakan stok minus (`< 0`), dan pencatatan alasan wajib ke `inventory_movements`.
7. **Impor Marketplace & Ekspor Excel (`O08`, `O06`):** Belum ada endpoint parser `.xlsx`/`.xls`, endpoint pratinjau/commit multi-file idempoten lintas batch, maupun endpoint ekspor `.xlsx` terformat.
8. **Manajemen Akun & Izin Kasir (`O07`):** Belum ada endpoint server khusus Owner (`service_role`) untuk membuat akun kasir baru tanpa memutus sesi Owner, serta belum ada kolom/kebijakan RLS untuk izin granular `stock_receive` dan `production_record` (default `false`).

---

## 2. Lokasi Kontrak & Adapter Frontend

- **Kontrak DTO & Tipe Error:** `frontend/app/lib/contracts/index.ts`
- **Antarmuka Adapter:** `frontend/app/lib/adapters/contracts.ts`
- **Implementasi Adapter:**
  - `frontend/app/lib/adapters/publicAdapter.ts` (`getPublicProducts`, `getPublicBusinessProfile`)
  - `frontend/app/lib/adapters/authAdapter.ts` (`loginWithRole`, `getCurrentSession`, `logout`)
  - `frontend/app/lib/adapters/ownerAdapter.ts` (`getDashboardOverview`, `listProducts`, `saveProduct`, `archiveProduct`, `listRawMaterials`, `listStockMovements`, `receivePurchase`, `executeProduction`, `adjustStock`, `getFinanceSummary`, `createExpense`, `listMarketplaceBatches`, `previewMarketplaceImport`, `commitMarketplaceImport`, `getSettingsProfile`, `saveBusinessProfile`, `listStaffAccounts`, `createCashierAccount`, `updateCashierPermissions`)
  - `frontend/app/lib/adapters/cashierAdapter.ts` (`listPosProducts`, `getActiveShift`, `listShiftHistory`, `openShift`, `closeShift`, `checkout`, `listTransactions`)
- **Parser CSV Murni (Klien):** `frontend/app/lib/csvParser.ts` (`parseReportCSV`)

---

## 3. Rincian Kontrak Request, Response & Validasi per Domain

### A. Katalog & Profil Publik (`P01`, `P02`, `P03`)
- **`getPublicProducts()` → `PublicProduct[]`**
  - Proyeksi minimum yang diizinkan untuk `anon`: `id`, `name`, `category`, `price` (`selling_price`), `imageUrl`, `stockStatus` (`available | low | out` diturunkan dari `stock` dan `min_stock`), `description`.
  - **Dilarang terekspos ke `anon`:** `estimated_hpp`, `cost_per_unit`, data supplier, transaksi, atau mutasi stok.
- **`getPublicBusinessProfile()` → `PublicBusinessProfile`**
  - Mengembalikan `name`, `slogan`, `address`, `hours`, `whatsappUrl`, `whatsappDisplay`, `isPlaceholderData`, `channels` (`ShopeeFood | Shopee | GoFood | GrabFood`).

### B. Autentikasi & Proteksi Rute (`S01`, `StaffShell`, Middleware)
- **`loginWithRole(roleSelected: 'owner' | 'kasir', email, password)` → `UserSession`**
  - Backend/PostgREST harus memverifikasi bahwa akun ada di `profiles`, `is_active === true`, dan `profiles.role === roleSelected`.
- **Middleware (`frontend/app/lib/supabase/middleware.ts`):**
  - Tambahkan `'/data-master/produk'` ke `OWNER_ONLY_PREFIXES` agar kasir mendapat pengalihan server ke `/kasir/pos`.
  - Pastikan semua entitas `stock_receive` dan `production_record` di RLS juga memvalidasi flag granular dari `profiles`.

### C. POS & Shift Kasir (`K01`–`K03`, `O04`)
- **Checkout (`CheckoutInput` → `TransactionDTO`):**
  - Request: `{ sessionId, items: [{ productId, quantity }], paymentMethod: 'tunai' | 'qris' | 'transfer', amountPaid, discount?, idempotencyKey }`.
  - Validasi Backend Wajib:
    1. Ambil `selling_price` dan `stock` produk aktif langsung dari DB (`FOR UPDATE`).
    2. Pastikan `sessionId` berstatus `'active'`.
    3. Tolak jika stok kurang (`INSUFFICIENT_STOCK`) atau `paymentMethod === 'tunai'` dengan `amountPaid < totalAmount` (`VALIDATION`).
    4. Jamin idempotensi menggunakan `idempotencyKey`.

### D. Persediaan & Produksi (`O03`)
- **Pembelian (`PurchaseInput` → `{ movementId }`):**
  - Request: `{ itemType: 'raw_material' | 'finished_good', itemId, quantity, unitCost: number | null, supplierName?, purchaseDate, paymentStatus: 'paid' | 'unpaid', paymentMethod?: 'cash' | 'transfer', idempotencyKey }`.
  - Saat `paymentStatus === 'paid'` dan `unitCost > 0`, buat catatan pengeluaran pada `expenses` secara atomik dalam transaksi DB yang sama.
- **Produksi Hybrid (`ProductionInput` → `{ productionId, batchNumber }`):**
  - Request: `{ productId, actualOutput, materials: [{ rawMaterialId, actualQuantity }], notes?, idempotencyKey }`.
  - Jika `recipes` tidak tersedia untuk `productId`, gunakan array `materials` manual untuk mengurangi stok bahan baku, menambah `products.stock` sejumlah `actualOutput`, dan mencatat keduanya pada `inventory_movements`.
- **Penyesuaian Stok (`StockAdjustmentInput` → `{ movementId }`):**
  - Request: `{ itemType, itemId, delta, reason, idempotencyKey }`.
  - Tolak operasi jika `currentStock + delta < 0` atau `reason` kosong.

### E. Impor Marketplace & Ekspor Laporan (`O08`, `O06`)
- **Pratinjau (`previewMarketplaceImport(files: File[], platform)` → `ImportPreviewResult`):**
  - Mendukung `.xlsx`, `.xls`, dan `.csv` (multi-file). Mengembalikan ringkasan baris dengan klasifikasi status: `'valid' | 'duplicate' | 'conflict' | 'invalid'` dan `acceptedNetTotal`.
- **Commit (`commitMarketplaceImport(previewId, idempotencyKey)` → `{ batchId }`):**
  - Menolak duplikat `platformOrderId` yang sudah ada pada platform & tanggal terkait (`DUPLICATE` / `CONFLICT`), dan mencatat batch atomik ke `marketplace_import_batches` + `marketplace_sales`.
- **Ekspor (`exportReport(tab, filter, 'xlsx' | 'pdf')`):**
  - Saat ini tombol `Export PDF` menggunakan CSS cetak `@media print` (`.print-report-content`). Diperlukan endpoint backend penghasil file `.xlsx` untuk tombol `Export Excel`.

### F. Manajemen Pengguna & Izin Kasir (`O07`)
- **`createCashierAccount({ fullName, email, password })` → `UserSession`:**
  - Endpoint server khusus Owner (`service_role`) yang membuat user Supabase Auth + baris `profiles` dengan `role = 'kasir'`, `stock_receive = false`, `production_record = false`.
- **`updateCashierPermissions(userId, { stockReceive, productionRecord }, isActive)` → `UserSession`:**
  - Hanya mengizinkan pembaruan pada akun dengan `role = 'kasir'` oleh pemanggil ber-peran `owner`.

---

## 4. Data Awal Terkini (Sinkron dengan Figma v2.4 & Ketetapan Pemilik Proyek)

> **Catatan Keamanan:** Kata sandi pengembangan lokal tidak dicantumkan di dokumen ini. Kredensial pengembangan hanya disimpan secara lokal di `frontend/.env.development.local` (terkecuali dari Git).

### A. Definisi Akun Awal & Pemetaan Peran
| Nama Lengkap | Peran Tampilan | Peran Sistem | Email | Status | Tujuan Default | Izin Granular |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Astriana** | Pemilik Usaha | `owner` | `owner@cirengcangkeling.com` | `active` | `/dashboard` | Akses penuh |
| **Yuni** | Karyawan | `kasir` | `kasir@cirengcangkeling.com` | `active` | `/kasir/pos` | `stock_receive: false`, `production_record: false` |

- **Kebutuhan Provisioning Akun:** Backend harus memprovision kedua akun tersebut di Supabase Auth (`auth.users`) beserta baris terkait pada `public.profiles` agar autentikasi normal di `/login` dan proteksi `middleware.ts` berjalan end-to-end.

### B. Profil Usaha & Saluran Pemesanan Awal (Referensi Figma)
- **Nama Usaha:** `Cireng Cangkeling`
- **Tagline / Slogan:** `Yang Kamu Ingin, Kita Adain!`
- **Deskripsi:** `Usaha kuliner Indonesia yang menghadirkan cireng siap makan hangat dan varian frozen higienis untuk camilan setiap saat.`
- **Alamat Outlet (Status: Placeholder Belum Terverifikasi):** `Jalan Parangtritis 55188 Panggungharjo Special Region of Yogyakarta`
- **Kontak WhatsApp (Status: Placeholder pada P03 / Belum Terverifikasi di O07):** `0857 - 0138 - 8614`
- **Jam Operasional:** `Senin–Minggu, 09.00–21.00 WIB` (`P01`/`P02`) — *catatan inkonsistensi ringan Figma: frame `P03` menampilkan `Senin–Minggu, 11.00–21.00 WIB.` dan `O07` menampilkan placeholder*
- **Saluran Pemesanan Eksternal:** `ShopeeFood`, `Shopee`, `GoFood`, `GrabFood` (seluruh tautan berstatus `Belum Terverifikasi` / `null` hingga diisi Owner setelah integrasi).

### C. Katalog Produk Awal & Pemetaan Foto (Referensi Utama: `P02` + `O02` + `K01`)
| Urutan | SKU Awal | Nama Produk | Kategori | Harga Jual | Label Figma (`P02`) | File Foto Lokal (`frontend/public/images/`) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `CRG-001` | `Cireng Rujak Original` | `Siap Makan` | `Rp 15.000` | `Tersedia` | `cireng-rujak-original.jpg` |
| 2 | `CRG-002` | `Cireng Isi Keju Lumer` | `Siap Makan` | `Rp 18.000` | `Tersedia` | `cireng-isi-keju-lumer.jpg` |
| 3 | `CRG-003` | `Cireng Isi Ayam Suwir Pedas` | `Siap Makan` | `Rp 18.000` | `Tersedia` | `cireng-isi-ayam-suwir-pedas.jpg` |
| 4 | `FRZ-001` | `Cireng Rujak Frozen (15 pcs)` | `Frozen` | `Rp 22.000` | `Tersedia` | `cireng-rujak-frozen.jpg` |
| 5 | `FRZ-002` | `Cireng Ayam Suwir Frozen (10 pcs)` | `Frozen` | `Rp 28.000` | `Tersedia` | `cireng-paket-frozen.jpg` *(aset foto lokal terdekat; foto spesifik Figma P02 belum diekspor)* |
| 6 | `FRZ-003` | `Cireng Keju Lumer Frozen (10 pcs)` | `Frozen` | `Rp 28.000` | `Stok Terbatas` | `cireng-keju-lumer-frozen.jpg` |

- **Inkonsistensi Figma yang Tercatat:** Frame `P01` (Beranda card ke-3) menampilkan `Paket Cireng Frozen (10 pcs)` (`Rp 25.000`), sedangkan referensi utama `P02` (`249:5127`), `O02` (`249:5581`), dan `K01` (`249:6500`) menggunakan `Cireng Rujak Frozen (15 pcs)` (`Rp 22.000`). Frontend menyelaraskan ke referensi utama `P02`/`O02`/`K01`.

### D. Kebutuhan CRUD Produk & Penyimpanan Foto di Masa Depan
- **Transisi Data:** Seluruh katalog awal pengembangan ditempatkan secara terpusat di `frontend/app/lib/fixtures/devFixtures.ts` (khusus dev) dan tidak pernah dipakai sebagai fallback saat API produksi gagal. Setelah backend siap, tabel `products` & `product_categories` menjadi satu-satunya sumber otoritatif.
- **Manajemen Produk Owner (`O02`):** UI sudah mendukung tambah, edit, kategori, harga, batas minimum stok, serta toggle aktif/arsip melalui `ownerAdapter.saveProduct()` & `archiveProduct()`.
- **Unggah & Ganti Foto Produk:** Saat ini modal produk di `O02` memilih dari preset lokal `/images/*.jpg`. Backend perlu menyediakan mekanisme unggah/simpan gambar terotentikasi (mis. bucket Supabase Storage publik-baca `product-images` dengan kebijakan tulis khusus `is_owner()`) dan mengembalikan `image_url` publik agar form `O02` dapat beralih ke unggah file nyata.

---

## 5. Format Error & Ekspektasi Validasi

Seluruh error API/RPC diharapkan memetakan kondisi secara deterministik ke kode pada `ApiErrorCode` (`VALIDATION`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `INSUFFICIENT_STOCK`, `DUPLICATE`, `IMPORT_INVALID`, `UNAVAILABLE`) dengan pesan berbahasa Indonesia yang aman ditampilkan ke UI (*non-stack-trace*). Adapter *frontend* tidak melakukan *fallback* diam-diam ke data dummy saat permintaan produksi gagal.

---

## 6. Kriteria Penerimaan Integrasi (*Definition of Done* Backend–Frontend)

Integrasi baru dapat dinyatakan **`FULLY INTEGRATED`** apabila seluruh poin berikut lolos uji nyata terhadap lingkungan backend/Supabase:
1. Pengunjung `anon` dapat memuat `/`, `/menu`, dan `/cara-pesan` dari database tanpa error 401/404 dan tanpa paparan kolom HPP/biaya.
2. Login `Owner` dan `Kasir` melalui `/login` menegakkan pencocokan peran akun secara ketat; `/data-master/produk` terproteksi di level server `middleware.ts`.
3. Transaksi POS `/kasir/pos` menghitung harga dari DB di sisi server, tahan *double-submit* dengan `idempotencyKey`, memotong stok atomik, serta terrekonsiliasi akurat di `/kasir/shift`.
4. Modul `/operasional/persediaan` dapat mengeksekusi pembelian (`receivePurchase`), produksi tanpa resep (`executeProduction`), dan penyesuaian stok anti-minus (`adjustStock`) secara persisten.
5. Modul `/marketplace/import` mampu mem-parsing `.xlsx`/`.xls`/`.csv`, mendeteksi duplikat lintas batch, meng-commit data penjualan ke `/penjualan` & `/keuangan`, serta mengekspor `.xlsx` dari `/laporan`.
6. Owner dapat membuat akun kasir baru serta mengubah izin `stock_receive` & `production_record` di `/pengaturan` secara persisten tanpa mengganggu sesi login Owner.
