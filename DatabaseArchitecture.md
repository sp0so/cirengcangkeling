# Database Architecture — Cireng Cangkeling (`DatabaseArchitecture.md`)

**Versi 2.4 | Baseline Skema PostgreSQL / Supabase**  
**Status:** Acuan Arsitektur Database (Baseline Migrasi `001`–`006` + Usulan Perubahan Aditif v2.4)

**Dokumen Terkait:**
- Kebutuhan Produk: [`PRD-MainSistem.md`](./PRD-MainSistem.md)
- Spesifikasi Perangkat Lunak: [`SRS-MainSistem.md`](./SRS-MainSistem.md)
- Spesifikasi Desain UI/UX: [`design.md`](./design.md)
- Sumber Migrasi Saat Ini: [`database/supabase/migrations/`](./database/supabase/migrations)

---

## 1. Prinsip Arsitektur & Kontrak Data

1. **Single Source of Truth:** PostgreSQL (Supabase) adalah satu-satunya sumber kebenaran produksi. `localStorage` hanya digunakan untuk preferensi UI atau draft non-sensitif.
2. **Integritas Finansial & Kuantitas:**
   - Nilai uang (IDR) menggunakan tipe `NUMERIC(12,2)` atau `NUMERIC(14,2)` — **bukan** `FLOAT` — agar bebas galat pembulatan.
   - Kuantitas bahan baku mendukung desimal (`NUMERIC(12,3)` untuk `kg`/`liter`/`gram`), sedangkan stok produk jadi menggunakan integer (`INT`) atau sesuai satuan produk.
   - Metrik yang tidak tersedia dari sumber impor eksternal wajib disimpan sebagai `NULL`, **bukan** `0` (`NULL != 0`).
3. **Zona Waktu Pelaporan (`Asia/Jakarta`):**
   - Semua kolom waktu transaksi/event disimpan sebagai `TIMESTAMPTZ` (UTC-aware).
   - Seluruh filter rentang tanggal bisnis dan agregasi laporan dikonversi ke zona waktu `Asia/Jakarta` dengan batas inklusif-eksklusif `[start, next_day_end)`.
4. **Otorisasi & Audit:**
   - Identitas aktor pada setiap mutasi selalu diambil dari `auth.uid()`, **tidak pernah** mempercayai parameter `p_user_id` atau `current_user` secara mentah dari client.
   - Setiap fungsi `SECURITY DEFINER` wajib menyertakan `SET search_path = public`, validasi `auth.uid()` eksplisit, dan `GRANT` minimum.
5. **Non-Destructive Evolution:**
   - Perubahan untuk memenuhi revisi v2.4 dilakukan secara **aditif** (menambah kolom, indeks, view, atau tabel baru).
   - **Dilarang** menghapus/mengubah enum historis (`marketplace_platform`, `movement_type`, dll.) secara destruktif tanpa verifikasi skema aktif di database produksi.

---

## 2. Status Baseline vs Target Revisi v2.4

| Lapisan | Sumber | Cakupan |
|---|---|---|
| **Baseline Eksisting (`001`–`006`)** | [`001_initial_schema.sql`](./database/supabase/migrations/001_initial_schema.sql) – [`006_remediation_fixes.sql`](./database/supabase/migrations/006_remediation_fixes.sql) | 29 tabel inti, 9 enum, sequence invoice & batch produksi, 3 RPC atomik, trigger sinkronisasi kas & adjustment, RLS dasar Owner/Kasir. |
| **Target Aditif v2.4 (Usulan `007+`)** | [`SRS-MainSistem.md`](./SRS-MainSistem.md) §6 & §11 | Permission granular per kasir (`stock_receive`, `production_record`), public-safe views (`P01`–`P03`), status pembayaran pengadaan (`F04`), provenance & dedup kanonik impor multi-file (`F09`–`F10`), serta cost snapshot HPP terjual (`F12`). |

> [!IMPORTANT]
> Dokumen ini memetakan arsitektur target berdasarkan file migrasi lokal (`001`–`006`) dan kontrak v2.4. Sebelum menjalankan DDL baru di lingkungan target, tim backend wajib memverifikasi skema aktual yang terpasang di Supabase (`information_schema` & riwayat migrasi).

---

## 3. Entity Relationship Diagram (ERD)

### 3.1 Domain Auth, Master Data, Pengadaan & Produksi

```mermaid
erDiagram
    profiles ||--o{ purchases : "created_by"
    profiles ||--o{ productions : "created_by"
    profiles ||--o{ stock_adjustments : "created_by"
    profiles ||--o{ audit_logs : "user_id"

    product_categories ||--o{ products : "category_id"
    products ||--o| recipes : "product_id"
    products ||--o{ productions : "product_id"

    raw_material_categories ||--o{ raw_materials : "category_id"
    suppliers ||--o{ purchases : "supplier_id"

    purchases ||--|{ purchase_details : "purchase_id"
    raw_materials ||--o{ purchase_details : "raw_material_id"

    recipes ||--|{ recipe_details : "recipe_id"
    raw_materials ||--o{ recipe_details : "raw_material_id"

    productions ||--|{ production_details : "production_id"
    raw_materials ||--o{ production_details : "raw_material_id"

    stock_adjustments ||--|{ stock_adjustment_details : "adjustment_id"
```

### 3.2 Domain POS, Shift, Impor Marketplace & Keuangan

```mermaid
erDiagram
    profiles ||--o{ cashier_sessions : "user_id"
    cashier_sessions ||--o{ sales_transactions : "cashier_session_id"
    cashier_sessions ||--o{ expenses : "cashier_session_id"
    cashier_sessions ||--o{ other_incomes : "cashier_session_id"

    sales_transactions ||--|{ sales_transaction_details : "transaction_id"
    sales_transactions ||--|{ payments : "transaction_id"
    products ||--o{ sales_transaction_details : "product_id"

    sales_channels ||--o{ product_mappings : "channel_id"
    products ||--o{ product_mappings : "internal_product_id"

    marketplace_import_batches ||--o{ marketplace_sales : "import_batch_id"
    marketplace_import_batches ||--o{ sales_import_errors : "batch_id"
    marketplace_sales ||--|{ marketplace_sales_details : "marketplace_sale_id"
    products ||--o{ marketplace_sales_details : "matched_product_id"
```

---

## 4. Katalog Tabel & Invarian per Domain

### 4.1 Auth, Profil Usaha & Hak Akses (R01, R12)

| Tabel | Kunci Utama & Unik | Kolom Kunci & Invarian |
|---|---|---|
| `profiles` | `id` (UUID PK), `email` (UNIQUE) | `role` (`owner` \| `kasir`), `is_active` (BOOLEAN, akun nonaktif ditolak di RLS & RPC). *Usulan v2.4:* `can_receive_stock` (`stock_receive`), `can_record_production` (`production_record`) default `FALSE`. |
| `business_profiles` | `id` (UUID PK) | `name`, `tagline`, `address`, `phone`, `email`, `logo_url`, `currency` (`IDR`), `description`. *Usulan v2.4 (konten dinamis `P01`/`P03`):* `hero_title`, `hero_subtitle`, `hero_image_url`, `operational_hours`, `whatsapp_number`, `gofood_url`, `grabfood_url`, `shopeefood_url`, `shopee_url`. |

### 4.2 Katalog Produk, Bahan Baku & Supplier (R02, R03, R12)

| Tabel | Kunci Utama & Unik | Kolom Kunci & Invarian |
|---|---|---|
| `product_categories` | `id`, `name` (UNIQUE), `slug` (UNIQUE) | Mengelompokkan produk publik (`Siap Makan`, `Frozen`) dan internal (`is_active = TRUE`). |
| `products` | `id`, `code` (SKU UNIQUE) | `selling_price >= 0`, `estimated_hpp >= 0`, `stock >= 0`, `min_stock >= 0`, `unit`, `image_url`, `description` (detail saja), `is_active`. *Usulan v2.4:* `is_featured` (`BOOLEAN DEFAULT FALSE`), `featured_order` (`INT DEFAULT 0`) untuk bagian Produk Pilihan di `P01`. Arsip (`is_active = FALSE`) mempertahankan seluruh histori transaksi & produksi. |
| `raw_material_categories` | `id`, `code` (UNIQUE), `name` (UNIQUE) | Kategori bahan baku (tepung, bumbu, kemasan, dll.). |
| `raw_materials` | `id`, `code` (UNIQUE) | `category_id`, `unit` (`kg`, `gram`, `liter`, `pcs`), `stock NUMERIC(12,3) >= 0`, `min_stock >= 0`, `cost_per_unit >= 0`. Status rendah jika `stock <= min_stock`, habis jika `stock = 0`. |
| `suppliers` | `id`, `code` (UNIQUE) | `name`, `contact_person`, `phone`, `email`, `address`, `is_active`. Opsional saat pencatatan pembelian. |

### 4.3 Pengadaan, Resep, Produksi & Mutasi Stok (R03, R04, R05)

| Tabel | Kunci Utama & Unik | Kolom Kunci & Invarian |
|---|---|---|
| `purchases` & `purchase_details` | `purchases.invoice_number` (UNIQUE) | `supplier_id` (nullable), `purchase_date`, `total_amount >= 0`. Detail: `quantity > 0`, `unit_price >= 0`, `subtotal >= 0`. *Usulan v2.4:* `payment_status` (`paid` \| `partial` \| `unpaid`) & `paid_amount` agar penerimaan barang tidak otomatis dianggap kas keluar penuh jika belum lunas (F04). |
| `recipes` & `recipe_details` | `recipes.product_id` (UNIQUE) | Resep bersifat **opsional** (`yield_quantity > 0`). Digunakan hanya untuk menghitung estimasi kebutuhan bahan (`qty_resep * actual_output / yield_quantity`). |
| `productions` & `production_details` | `productions.batch_number` (UNIQUE) | `planned_quantity > 0`, `actual_quantity >= 0`, `status` (`completed` \| `draft` \| `cancelled`), `calculated_cost`, `cost_per_unit`. Detail mencatat `estimated_quantity` vs `actual_quantity >= 0` yang benar-benar dikonsumsi. |
| `stock_adjustments` & `stock_adjustment_details` | `adjustment_code` (UNIQUE) | Koreksi fisik/opname oleh Owner (`opname`, `damaged`, `expired`, `loss`, `internal_use`). Menyimpan `system_stock`, `physical_stock`, `difference`, `reason`. |
| `inventory_movements` | `id` | **Ledger tunggal** perubahan stok: `item_type` (`raw_material` \| `finished_good`), `item_id`, `movement_type` (`purchase`, `production_in`, `production_out`, `sales`, `adjustment`), `quantity_change`, `previous_stock`, `current_stock`, `reference_id`, `reference_type`, `reason`, `created_by`, `created_at`. |

### 4.4 POS, Shift Kasir & Pembayaran (R06, R07)

| Tabel | Kunci Utama & Unik | Kolom Kunci & Invarian |
|---|---|---|
| `cashier_sessions` | `session_code` (UNIQUE), partial unique index `WHERE status = 'active'` | Menjamin **hanya satu shift aktif secara global** pada satu waktu (`unique_single_active_cashier_session`). Mencatat `mode` (`kasir` \| `owner_kasir`), `opening_cash >= 0`, `total_cash_sales`, `total_non_cash_sales`, `total_cash_expenses`, `total_cash_refunds`, `expected_cash`, `actual_cash`, `cash_difference`, `force_close_reason`. |
| `sales_transactions` | `invoice_number` (UNIQUE), `idempotency_key` (UNIQUE WHERE NOT NULL) | Terhubung ke `cashier_session_id` aktif milik caller. Mencatat `subtotal`, `discount`, `total_amount`, `payment_method` (`tunai` \| `qris` \| `transfer`), `amount_paid`, `change_amount`, `status`. |
| `sales_transaction_details` | `id` | Snapshot item terjual (`product_name`, `quantity > 0`, `unit_price >= 0`, `subtotal >= 0`) agar perubahan harga master tidak mengubah histori. *Usulan v2.4:* `unit_hpp_snapshot`, `hpp_coverage_status`. |
| `payments` | `id` | Detail pembayaran per transaksi (`transaction_id`, `payment_method`, `amount > 0`, `reference_number`, `status`). |

### 4.5 Impor Marketplace & Kanal Penjualan (R08, R09)

| Tabel | Kunci Utama & Unik | Kolom Kunci & Invarian |
|---|---|---|
| `sales_channels` | `code` (UNIQUE) | Kanal offline, food delivery (`gofood`, `grabfood`, `shopeefood`), dan e-commerce (`shopee`). |
| `product_mappings` | `(platform, external_product_name)` (UNIQUE) | Memetakan nama/SKU produk eksternal ke `internal_product_id` beserta `multiplier > 0`. |
| `marketplace_import_batches` | `id` | Mencatat `platform`, `file_name`, `file_size`, `period_start`, `period_end`, `total_orders`, `total_gross_sales`, `total_discounts`, `total_platform_fees`, `total_net_revenue`, `status`, `uploaded_by`. *Usulan v2.4:* `file_hash`, `canonical_channel`, `report_type` (`order` \| `item` \| `aggregate`), `mapping_version`, `valid_count`, `invalid_count`, `duplicate_count`, `conflict_count`, `reversed_by_batch_id`. |
| `marketplace_sales` & `marketplace_sales_details` | `(platform, platform_order_id)` (UNIQUE) | Menyimpan transaksi eksternal & raw payload (`JSONB`). **Tidak pernah mengurangi stok produk jadi secara otomatis** untuk data historis. *Usulan v2.4:* `canonical_identity`, `refund_amount`, `is_aggregate`, dan kolom metrik moneter dibuat nullable jika sumber tidak menyediakan nilai tersebut. |
| `sales_import_errors` | `id` | Mencatat baris gagal saat preview/impor (`batch_id`, `row_number`, `external_order_id`, `error_type`, `raw_payload`, `error_message`, `resolved`). |

### 4.6 Keuangan & Audit Trail (R10, R13)

| Tabel | Kunci Utama & Unik | Kolom Kunci & Invarian |
|---|---|---|
| `expenses` | `expense_code` (UNIQUE) | Pengeluaran operasional/gaji/utilitas/bahan baku (`amount > 0`, `payment_method` `cash` \| `transfer`, `cashier_session_id` opsional). Pengeluaran tunai pada shift aktif otomatis menyinkronkan `cashier_sessions.total_cash_expenses`. |
| `other_incomes` | `income_code` (UNIQUE) | Penerimaan non-POS (`katering`, `event`, `bunga_bank`, `penjualan_limbah`, `sponsorship`, `lainnya`). |
| `audit_logs` | `id` | Jejak audit append-only: `user_id`, `action`, `entity_name`, `entity_id`, `old_values` (`JSONB`), `new_values` (`JSONB`), `ip_address`, `created_at`. |

---

## 5. Arsitektur Keamanan & Row Level Security (RLS)

Seluruh tabel mengaktifkan RLS. Pemisahan akses mengikuti matriks pada [`SRS-MainSistem.md`](./SRS-MainSistem.md) §2:

| Subjek | Hak Akses Database |
|---|---|
| **`anon` (Publik `P01`–`P03`)** | **Ditolak** mengakses tabel operasional/biaya secara langsung. Hanya diizinkan membaca **Public-Safe Views** (`public_catalog_products`, `public_business_profile`) yang mengekspos nama, foto, kategori, harga jual, dan status stok (`available` / `low` / `out`) tanpa `estimated_hpp`, `cost_per_unit`, atau PII. |
| **`kasir` (Default)** | Baca katalog produk & kategori; buat/kelola **hanya** `cashier_sessions`, `sales_transactions`, `sales_transaction_details`, `payments`, serta `expenses` tunai pada shift aktif miliknya sendiri. Tidak dapat membaca tabel biaya, HPP, supplier, impor, atau laporan keuangan. |
| **`kasir` (Dengan Izin Khusus)** | - Jika `can_receive_stock = TRUE`: diizinkan mencatat penerimaan stok melalui RPC khusus tanpa melihat `unit_price`/`cost_per_unit`.<br>- Jika `can_record_production = TRUE`: diizinkan mencatat batch produksi aktual melalui RPC tanpa melihat kalkulasi biaya/HPP. |
| **`owner`** | Akses penuh lintas seluruh modul (`is_owner()` memeriksa `role = 'owner' AND is_active = TRUE` berdasarkan `auth.uid()`). Hanya Owner yang dapat mengubah `profiles.role`, `is_active`, serta izin granular kasir, dan melakukan `force_close` shift atau `stock_adjustments`. |

---

## 6. Logika Bisnis Atomik (RPC & Trigger)

1. **POS Checkout (`public.process_pos_checkout`):**
   - Mengecek `idempotency_key` terlebih dahulu; jika sudah ada, mengembalikan hasil transaksi sebelumnya tanpa mutasi ganda (`idempotent_replay: true`).
   - Mengunci baris `cashier_sessions` (`FOR UPDATE`) dan memverifikasi `status = 'active'` serta kepemilikan `auth.uid()`.
   - Menghasilkan nomor invoice bebas tabrakan dari `sales_invoice_seq` dengan format `INV-YYYYMMDD-XXXX` (`Asia/Jakarta`).
   - Mengunci setiap baris `products` (`FOR UPDATE`), memvalidasi stok mencukupi, mencatat `sales_transactions`, `sales_transaction_details`, `payments`, mengurangi `products.stock`, dan menulis `inventory_movements` dalam satu transaksi atomik.
2. **Eksekusi Produksi (`public.execute_production_batch`):**
   - Mengunci baris bahan baku dan produk jadi terkait.
   - Menggunakan pemakaian bahan aktual (dengan estimasi resep opsional sebagai referensi awal UI, bukan pengurang stok).
   - Memvalidasi seluruh stok bahan baku mencukupi; jika salah satu kurang, seluruh transaksi di-rollback.
   - Menulis `productions`, `production_details`, mengurangi `raw_materials.stock` (`production_out`), menambah `products.stock` (`production_in`), dan mencatat `inventory_movements`.
3. **Tutup Shift (`public.close_cashier_shift`):**
   - Menghitung `expected_cash = opening_cash + total_cash_sales - total_cash_expenses - total_cash_refunds`.
   - Pembayaran non-tunai (`qris`, `transfer`) dicatat pada `total_non_cash_sales` dan tidak memengaruhi kas fisik.
   - Mencatat `actual_cash`, `cash_difference`, serta `force_close_reason` jika ditutup paksa oleh Owner.
4. **Sinkronisasi Trigger:**
   - `trg_sync_cashier_session_cash_expenses`: otomatis memperbarui `total_cash_expenses` saat `expenses` tunai di-insert/update/delete.
   - `trg_stock_adjustment_detail_movement`: otomatis memperbarui stok fisik dan menulis `inventory_movements` saat `stock_adjustment_details` dibuat.

---

## 7. Rencana Migrasi Aditif v2.4 (Usulan `007_v24_revisions.sql`)

Perubahan berikut dirancang **aditif** agar kompatibel dengan migrasi `001`–`006`:

1. **Granular Cashier Permissions (`profiles`):**
   - Tambah `can_receive_stock BOOLEAN NOT NULL DEFAULT FALSE` dan `can_record_production BOOLEAN NOT NULL DEFAULT FALSE`.
2. **Konten Publik Dinamis (`business_profiles` & `products`):**
   - Pada `business_profiles`: tambah `hero_title TEXT`, `hero_subtitle TEXT`, `hero_image_url TEXT`, `operational_hours TEXT`, `whatsapp_number VARCHAR(30)`, `gofood_url TEXT`, `grabfood_url TEXT`, `shopeefood_url TEXT`, `shopee_url TEXT`. Seluruh teks, kontak, jam buka, dan tautan kanal pesan di `P01`/`P03` diambil dari baris ini dan dikelola melalui `O07`.
   - Pada `products`: tambah `is_featured BOOLEAN NOT NULL DEFAULT FALSE` dan `featured_order INT NOT NULL DEFAULT 0` agar daftar **Produk Pilihan** di `P01` dinamis dari database.
3. **Public-Safe Views (`P01`–`P03`):**
   - Buat view `public.v_public_catalog` (`SELECT` produk `is_active = TRUE` beserta nama/slug kategori dari `product_categories` yang aktif, `selling_price`, `unit`, `image_url`, `is_featured`, `featured_order`, serta kolom turunan `stock_status`: `'out'` jika `stock = 0`, `'low'` jika `stock <= min_stock`, `'available'` jika `stock > min_stock`; **tanpa** `estimated_hpp` maupun nominal stok mentah jika tidak diperlukan publik).
   - Buat view `public.v_public_business_profile` (`name`, `tagline`, `description`, `address`, `phone`, `email`, `logo_url`, `hero_title`, `hero_subtitle`, `hero_image_url`, `operational_hours`, `whatsapp_number`, `gofood_url`, `grabfood_url`, `shopeefood_url`, `shopee_url`).
   - Berikan `GRANT SELECT` pada kedua view ke `anon` dan `authenticated`.
4. **Pengadaan Atomik & Status Pembayaran (`purchases` + RPC `record_purchase_receipt`):**
   - Tambah `payment_status VARCHAR(20) NOT NULL DEFAULT 'paid'` (`paid`, `partial`, `unpaid`), `paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0`, dan `idempotency_key VARCHAR(128)` (unique index `WHERE idempotency_key IS NOT NULL`) agar pembelian kredit/belum lunas tidak tercatat sebagai kas keluar penuh (R04/F04) dan retry tidak menggandakan stok.
   - Buat RPC `public.record_purchase_receipt` (`SECURITY DEFINER`) yang mengunci baris `raw_materials` (`FOR UPDATE`), memperbarui `stock` & `cost_per_unit` (atau mengosongkan input biaya bila dipanggil kasir dengan `can_receive_stock = TRUE`), menulis `purchases`, `purchase_details`, `inventory_movements`, dan mencatat `expenses` hanya sebesar `paid_amount > 0`.
5. **Perbaikan Keamanan & Integritas RLS (`005` Remediation):**
   - **Fix `stock_adjustments` & `stock_adjustment_details`:** Hapus policy permisif `005` (`TO authenticated`) dan batasi `SELECT`/`INSERT`/`ALL` **hanya untuk `is_owner()`** (F05). Perbarui trigger `handle_stock_adjustment_movement()` agar mengunci baris target (`FOR UPDATE`) dan menolak hasil negatif (`RAISE EXCEPTION`) alih-alih `GREATEST(0, ...)`.
   - **Fix `payments`:** Hapus policy permisif `005` (`"Authenticated users can view payments"` & `"Authenticated users can insert payments"`) agar policy ketat di `006` (hanya pembuat transaksi atau Owner) berlaku efektif.
6. **Provenance & Dedup Impor Multi-File (`marketplace_import_batches`, `marketplace_sales`):**
   - Pada `marketplace_import_batches`: tambah `file_hash VARCHAR(64)`, `canonical_channel VARCHAR(50)`, `report_type VARCHAR(20) DEFAULT 'order'`, `mapping_version VARCHAR(30)`, `valid_count INT DEFAULT 0`, `invalid_count INT DEFAULT 0`, `duplicate_count INT DEFAULT 0`, `conflict_count INT DEFAULT 0`, `reversed_by_batch_id UUID REFERENCES public.marketplace_import_batches(id)`.
   - Pada `marketplace_sales`: tambah `canonical_identity VARCHAR(200)`, `refund_amount NUMERIC(14,2)`, `is_aggregate BOOLEAN NOT NULL DEFAULT FALSE`, dan relaksasi `NOT NULL` pada metrik moneter opsional agar nilai hilang tersimpan sebagai `NULL`.
7. **HPP Terjual Snapshot (`sales_transaction_details`):**
   - Tambah `unit_hpp_snapshot NUMERIC(12,2)` (nullable) dan `hpp_coverage_status VARCHAR(20) DEFAULT 'unknown'` (`covered` \| `partial` \| `unknown`) untuk mendukung laporan estimasi laba (F12/R10) tanpa mengarang angka nol.

---

## 8. Strategi Indexing & Gate Verifikasi

### 8.1 Indexing Utama
- **Filter Periode (`Asia/Jakarta`):** Pertahankan indeks pada `sales_transactions(transaction_date)`, `purchases(purchase_date)`, `expenses(expense_date)`, `other_incomes(income_date)`, `marketplace_sales(order_date)`, dan `inventory_movements(item_id, item_type, created_at DESC)`.
- **Deduplikasi & Idempotency:** `idx_sales_transactions_idempotency_key`, `unique_platform_order`, `unique_single_active_cashier_session`, serta indeks usulan pada `purchases(idempotency_key)`, `marketplace_import_batches(file_hash)`, dan `marketplace_sales(canonical_identity)`.

### 8.2 Gate Verifikasi Sebelum Rilis
1. **Schema Audit:** Bandingkan definisi `001`–`006` dengan database Supabase aktual sebelum menjalankan migrasi `007+`.
2. **Uji RLS & Isolasi Role:** Uji query dari role `anon`, `kasir` (default), `kasir` (berizin parsial), dan `owner` — pastikan `anon` hanya bisa membaca `v_public_catalog` & `v_public_business_profile`, dan `kasir` tidak bisa membaca biaya/HPP, `stock_adjustments`, atau transaksi kasir lain.
3. **Uji Concurrency & Rollback:** Simulasikan dua checkout bersamaan pada stok tersisa 1 unit, dua open shift bersamaan, koreksi stok negatif, dan produksi dengan satu bahan kurang untuk memastikan rollback penuh.
4. **Uji Re-import & Parity:** Unggah file yang sama atau periode tumpang tindih dua kali; pastikan total omzet konsisten dan total layar sama dengan ekspor XLSX/PDF.

---

## 9. Arsitektur Media & Storage (Supabase Storage)

Karena foto produk, logo usaha, gambar hero, dan bukti transaksi bersifat dinamis, aset file disimpan di Supabase Storage (bukan hardcoded di `/public` untuk data operasional):

| Bucket | Akses Baca | Akses Tulis | Kegunaan |
|---|---|---|---|
| `public-assets` | Publik (`anon` & `authenticated`) | Owner only | Foto produk (`products.image_url`), logo usaha (`business_profiles.logo_url`), dan gambar hero (`business_profiles.hero_image_url`). |
| `private-proofs` | Owner only (Signed URL) | Owner (dan Kasir untuk bukti kas shift sendiri jika diizinkan) | Bukti pengeluaran (`expenses.proof_url`), bukti pemasukan (`other_incomes.proof_url`), dan arsip file impor (`O08`). |

---

## 10. Pemetaan Layar UI ke Sumber Data Database

| Layar | Sumber Data Utama (Read) | Mutasi / RPC Utama (Write) |
|---|---|---|
| `P01` Beranda | `v_public_business_profile`, `v_public_catalog` (`is_featured = TRUE`), `product_categories` | — (Read-only publik) |
| `P02` Menu Produk | `v_public_catalog`, `product_categories`, `v_public_business_profile` | — (Read-only publik) |
| `P03` Cara Pesan | `v_public_business_profile` | — (Read-only publik) |
| `S01` Login | Supabase Auth + `profiles` (verifikasi `role` & `is_active`) | Auth Session |
| `O01` Dashboard | Agregasi `sales_transactions`, `marketplace_sales`, `expenses`, `purchases`, `products`, `raw_materials` | — |
| `O02` Produk | `products`, `product_categories`, `recipes` (detail kontekstual) | CRUD `products`, `recipes`, `recipe_details` + upload `public-assets` |
| `O03` Persediaan | `raw_materials`, `raw_material_categories`, `products`, `inventory_movements`, `purchases`, `productions`, `suppliers` | `record_purchase_receipt`, `execute_production_batch`, `stock_adjustments` (Owner) |
| `O04` Penjualan | `sales_transactions`, `marketplace_sales`, `cashier_sessions`, `sales_channels` | Input manual terkontrol, `close_cashier_shift` (force close Owner) |
| `O05` Keuangan | `expenses`, `other_incomes`, `purchases`, `sales_transactions`, `marketplace_sales` | CRUD `expenses`, `other_incomes` |
| `O06` Laporan | Query terfilter (`Asia/Jakarta`) lintas `sales_transactions`, `marketplace_sales`, `purchases`, `inventory_movements`, `productions`, `expenses`, `other_incomes` | Ekspor XLSX/PDF dari query yang sama |
| `O08` Impor Laporan | `marketplace_import_batches`, `marketplace_sales`, `sales_import_errors`, `product_mappings` | Preview (no write) → Commit atomik batch + `product_mappings` |
| `O07` Pengaturan | `business_profiles`, `profiles` | Update `business_profiles`, kelola akun & izin Kasir (`can_receive_stock`, `can_record_production`), Auth password |
| `K01` Kasir/POS | `products` (`is_active = TRUE`), `product_categories`, `cashier_sessions` (`status = 'active'`) | `process_pos_checkout`, buka shift |
| `K02` Riwayat Transaksi | `sales_transactions` + `sales_transaction_details` (`user_id = auth.uid()`) | — (Cetak ulang struk) |
| `K03` Shift Saya | `cashier_sessions` (`user_id = auth.uid()`) | Buka shift, `close_cashier_shift` |
