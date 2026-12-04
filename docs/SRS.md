# Software Requirements Specification

**Cireng Cangkeling v2.4 | 29 November 2026 | UI/UX disetujui pengguna; baseline implementasi kelompok, belum UAT owner atau verifikasi runtime.**

## 1. Kontrak umum

R01–R13 merujuk PRD.md. Next.js/Supabase yang ada dipertahankan jika kompatibel. Database adalah sumber kebenaran produksi; localStorage hanya preferensi/draft non-sensitif atau demo terisolasi. Semua mutasi wajib menunggu hasil server, idempotent bila dapat diulang, audit actor dari auth, timestamp server, error terstruktur. Uang IDR decimal/integer sesuai skala yang disepakati; kuantitas decimal sesuai satuan; timezone Asia/Jakarta untuk laporan, timestamp tersimpan dengan zona.

## 2. Permission (R01)

| Aksi                                      | Owner          | Kasir default | Kasir dengan izin      |
|-------------------------------------------|----------------|---------------|------------------------|
| Produk publik/internal tersedia           | Ya             | Baca          | Baca                   |
| Master produk, harga, resep, supplier     | Kelola         | Tidak         | Tidak                  |
| POS dan shift sendiri                     | Ya, mode owner | Ya            | Ya                     |
| Semua transaksi/shift                     | Ya             | Tidak         | Tidak                  |
| Stok masuk                                | Ya             | Tidak         | Jika stock_receive     |
| Produksi aktual                           | Ya             | Tidak         | Jika production_record |
| Koreksi stok, biaya, impor, laporan, akun | Ya             | Tidak         | Tidak                  |

Permission hanya owner yang memberi/mencabut; default false; kasir tidak boleh melihat biaya sensitif saat input stok. Stok masuk oleh kasir mencatat kuantitas/rujukan penerimaan; owner melengkapi biaya/pembayaran bila belum tersedia. Jangan izinkan penerimaan ganda. RLS, RPC dan route guard harus konsisten, akun nonaktif ditolak. SECURITY DEFINER: auth.uid eksplisit, search_path aman, grants minimum, tidak mempercayai p_user_id/current_user sebagai caller. Public hanya view katalog dan profil usaha yang aman.

## 3. Functional requirements dan acceptance

| FR  | R   | Perilaku wajib dan uji penerimaan                                                                                                                                                                                   |
|-----|-----|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| F01 | R01 | Pilih Owner/Kasir sebelum kredensial; login valid dan role pilihan cocok → role aktual; salah/nonaktif → gagal; direct URL/RPC kasir ke owner ditolak                                                                                                                 |
| F02 | R02 | CRUD produk dengan SKU unik, harga nonnegatif, kategori/varian/satuan; arsip menjaga histori; uji SKU ganda                                                                                                         |
| F03 | R03 | Stok raw/finished, min threshold \<=, status habis jika 0; histori delta, before/after, actor, reason, source; uji filter                                                                                           |
| F04 | R04 | Penerimaan actual qty positif, harga historis, supplier opsional; stok+movement atomik; pembayaran terpisah bila belum lunas; uji retry                                                                             |
| F05 | R03 | Koreksi owner berdasarkan ID, delta dan alasan, lock row, reject hasil negatif; uji concurrent update                                                                                                               |
| F06 | R05 | Resep opsional dengan yield positif; hitung estimasi actual output/yield; actual material list editable; tanpa resep manual; validasi unit, qty, stok; raw out+finished in+history satu transaksi; uji rollback     |
| F07 | R06 | Checkout session aktif milik caller, produk aktif, harga DB, qty positif, diskon sah, stok cukup; cash paid\>=total, noncash sesuai total; invoice unik, payment+stock+audit atomik; uji retry dan harga manipulasi |
| F08 | R07 | Buka shift dengan kas awal \>=0; satu aktif global baseline; close expected=opening+cash sales−cash expenses−cash refunds; actual, selisih, alasan; force close owner diaudit; uji concurrent open                  |
| F09 | R08 | Upload beberapa XLSX/XLS/CSV (XLS target tergantung library teruji), deteksi format/kanal, mapping eksplisit, preview, error per baris; tidak menulis sebelum konfirmasi                                            |
| F10 | R08 | Commit atomik per batch, idempotency fingerprint dan canonical transaction identity; record diterima saja membentuk total; uji reupload/overlap/partial failure                                                     |
| F11 | R09 | Gabungkan transaksi POS, eksternal dan manual; filter periode/kanal/status, sort tanggal; aggregate terpisah dari detail; uji tidak double count                                                                    |
| F12 | R10 | Catat biaya/penerimaan, sumber pembayaran, kategori, tanggal; purchase dibayar sekali, produksi bukan cash out kedua; HPP opsional dengan cost snapshot dan coverage                                                |
| F13 | R11 | Dashboard dari data committed, filter periodik; ekspor XLSX dan PDF sesuai filter/total, label gross/net dan kelengkapan; uji parity                                                                                |
| F14 | R12 | Public katalog produk aktif, foto/harga, kanal order terverifikasi; profil usaha owner editable; tidak ada checkout internal                                                                                        |
| F15 | R13 | Audit mutasi penting, akses minimum, loading/error/empty/partial states; uji gagal jaringan tanpa false success                                                                                                     |

## 4. Import contract (F09–F11)

Adapter per format dan versi, bukan fallback posisi kolom. Simpan sumber file, hash, kanal dilaporkan, kanal canonical, periode, tipe laporan (order/item/aggregate), mapping version, uploader, status dan counts. Normalisasi ID order sebagai string (leading zero), tanggal locale/timezone eksplisit, gross, discount, fee, refund, net, status, currency, item/qty jika tersedia. Null berbeda dari 0. Jangan mengarang qty, produk, pelanggan atau biaya. Gunakan nilai net sumber jika definisinya jelas; rekonsiliasi dengan gross/fee/discount/refund, tandai konflik. CSV quoted newline/BOM/delimiter; Excel sheet/header/date serial; tolak format rusak, batasi ukuran/baris dan hindari formula injection ekspor. Jangan eksekusi formula/macro.

Preview valid, error, duplicate, conflict dan total accepted; mapping disimpan setelah validasi. ID canonical unik per kanal/account/order, line identity untuk item; file hash bukan satu-satunya dedup. Karantina overlap antar sumber sampai identitas transaksi terbukti. Aggregate manual per kanal/periode tidak boleh dijumlah dengan detail periode yang sama tanpa rekonsiliasi. Refund/cancel terpisah; canceled tidak omzet. Koreksi batch melalui reversal/revisi audited, bukan delete histori diam-diam. Tidak auto-deduct stok historis. Sales Master import jika sampel tersedia, jika tidak manual aggregate dengan coverage. Tidak ada API realtime.

## 5. Keuangan dan laporan

Omzet gross, net setelah potongan yang terdefinisi, penerimaan kas aktual dan settlement adalah metrik berbeda. HPP produksi = biaya bahan aktual + kemasan + biaya produksi yang dialokasikan jika tersedia; per unit = total/output aktual. HPP terjual membutuhkan valuation/cost snapshot penjualan, bukan seluruh produksi periode. Laba estimasi = revenue yang konsisten − HPP terjual − biaya operasional yang belum dihitung; fee jangan dikurangi dua kali. Jika coverage kurang, tampilkan belum cukup data; jangan gunakan nol palsu. Filter tanggal transaksi vs settlement diberi label. Laporan inventory tidak menjumlah kg dan pcs menjadi satu kuantitas.

## 6. Data dan migrasi

Reuse profiles, business_profiles, product_categories, products, raw_materials, suppliers, purchases/details, recipes/details, productions/details, cashier_sessions, sales_transactions/details, inventory_movements, expenses, marketplace_import_batches/sales/details, audit_logs; migration 005 menambah sales_channels, product_mappings, sales_import_errors, other_incomes, payments, stock_adjustments/details, raw_material_categories. Usulan additive: permission per user, canonical channel/report type, batch hash/status/counts, import row provenance, nullable missing metrics, cost snapshots, payment status. Validasi schema aktif sebelum DDL; jangan mengganti enum lama secara destruktif. FK, unique, check, index dan RLS diuji; backup/rollback.

## 7. Non-functional dan test gate

WCAG 2.2 AA target, keyboard/focus/label, reduced motion, mobile 320px tanpa overflow global. Target awal usulan LCP \<=2.5s, INP \<=200ms, CLS \<=0.1 pada p75 jika data lapangan tersedia; ukur bukan klaim. Pagination/filter server untuk data besar, jangan memuat semua transaksi untuk laporan. HTTPS, least privilege, secrets server-only, log tanpa PII berlebih, file upload terbatas, backup/restore diuji. Uji unit parser/kalkulasi, integration RPC/RLS dua akun dan anon, concurrency/rollback/idempotency, E2E role/viewport, export parity, lint/typecheck/build. Tidak ada pengujian destruktif produksi. Open issues: sampel, overlap antar sumber, HPP valuation, shift policy, schema aktif, batas file dan retention disepakati sebelum rilis.

## Addendum v2.4 — persyaratan presentasi

R13: terapkan token Design.md v2.4, kaca selektif dengan fallback opak, kontras AA pada latar aktual, fokus keyboard dan reduced motion. Tabel, input, nominal dan kontrol POS tetap opak. Uji performa blur pada perangkat representatif; kurangi efek jika mengganggu. Mockup desktop saja tidak menghapus uji responsive. F01 dan seluruh kontrak fungsional tetap berlaku; tidak ada perubahan schema atau permission akibat revisi visual.


## 8. Traceability dan kontrak layar

| Frame | FR | Akses |
|---|---|---|
| P01/P02/P03 | F14 | Anonim, data publik aman |
| O01 | F03,F13 | Owner |
| O02 | F02,F06 | Owner |
| O03 | F03,F04,F05,F06 | Owner; aksi terbatas kasir jika izin |
| O04 | F07,F08,F11 | Owner |
| O05 | F12 | Owner |
| O06 | F13 | Owner |
| O08 | F09,F10,F11 | Owner |
| O07 | F01,F14,F15 | Owner |
| K01 | F07,F08 | Kasir atau owner mode |
| K02 | F07 | Transaksi sendiri |
| K03 | F08 | Shift sendiri |
| S01 | F01 | Belum autentikasi |
| S02 | F15 | Referensi desain, bukan route aplikasi |

## 9. Use case dan aturan transisi

### UC01 — Autentikasi (F01)
Prasyarat akun aktif. Pilih role dahulu; username/password aktif setelah pilihan. Server memverifikasi kredensial dan role aktual; role dari UI bukan otorisasi. Bila tidak cocok, jangan membuka sesi aplikasi yang berhak akses; bersihkan sesi yang baru terbentuk bila perlu. Owner diarahkan O01, kasir K01. Error generik untuk kredensial, rate limit, logout menghapus sesi. Reset password hanya jika mekanisme auth tersedia. Uji role mismatch, direct route, RPC, revoked permission, expired session dan anon.

### UC02 — Master dan stok (F02–F05)
Owner tambah/edit produk, kategori, satuan, harga, foto dan status. SKU unik bila digunakan. Resep tidak wajib dan tidak tampil sebagai kolom daftar produk. Arsip tidak menghapus referensi. Penerimaan: pilih bahan/item, actual qty, unit, harga historis jika diketahui, supplier opsional, tanggal, pembayaran. Simpan stok dan movement dalam transaksi; pembayaran dicatat sekali sesuai realisasi. Kasir berizin hanya qty/rujukan, tanpa biaya. Koreksi stok owner membutuhkan alasan, nilai sebelum/sesudah, actor dan source. Reject negative balance; lock row untuk operasi bersamaan. Uji penerimaan ulang, rollback dan unit mismatch.

### UC03 — Produksi (F06)
Pilih produk dan output aktual positif. Jika resep tersedia, estimasi bahan = qty resep × output aktual / yield resep; pengguna mengonfirmasi/mengubah actual usage. Tanpa resep, masukkan daftar bahan aktual manual. Tidak ada pengurangan stok dari estimasi yang belum dikonfirmasi. Validasi semua unit dan stok dalam transaksi yang sama; raw out, finished in, movement dan batch commit atomik. HPP opsional tidak menghalangi produksi; cost snapshot hanya bila data cukup. Uji resep kosong, bahan kurang, output nol, concurrent production dan rollback.

### UC04 — POS dan shift (F07–F08)
Shift: closed → open → closed; baseline satu aktif global, belum konfirmasi owner. Kas awal nonnegatif. Checkout hanya shift aktif milik caller; server mengambil harga dan stok aktual, validasi qty/diskon/metode pembayaran. Tunai: bayar >= total, kembalian = bayar − total; QRIS/transfer hanya pencatatan pembayaran terverifikasi oleh kasir, bukan gateway. Checkout atomik mencatat invoice, item snapshot, pembayaran, stok keluar dan audit. Idempotency key sama dengan payload sama mengembalikan hasil sebelumnya; payload berbeda konflik. Cart tidak hilang sebelum commit. Struk dari transaksi committed. Close: expected = opening + cash sales − cash expenses − cash refunds (hanya yang benar-benar berasal dari kas shift); actual, difference dan alasan. Noncash tidak masuk kas fisik. Owner force close diaudit. Uji double click, concurrent checkout, harga berubah, stok kurang, shift tutup saat checkout, dan retry setelah timeout.

### UC05 — Impor (F09–F11)
O08: pilih/deteksi satu dari empat platform; multi-file; upload → parse → mapping bila diperlukan → preview → konfirmasi → commit → histori. Preview tidak membuat penjualan final. Baris valid, duplikat, konflik, invalid dipisah. Commit subset valid yang telah dikonfirmasi secara atomik; jika transaksi DB gagal, tidak ada perubahan subset tersebut. Hasil sebagian berarti baris invalid/duplikat dikecualikan, bukan transaksi DB setengah jadi. Revalidate preview dan dedup saat commit. Riwayat mencatat file, sumber, waktu, status, counts, actor dan alasan. Koreksi melalui reversal/revisi. Data historis tidak mengurangi stok. Konsolidasi tanggal, platform, gross, fee, discount, refund, net; null bukan nol. Jangan menyamakan GoFood dengan GrabFood. Uji XLSX/CSV, XLS jika adapter teruji, header berbeda, quoted CSV, leading zero, date serial, malformed file, duplikasi file/row, order vs item dan agregat overlap. PDF import bukan gate MVP.

### UC06 — Keuangan dan laporan (F12–F13)
Owner mencatat penerimaan/pengeluaran dengan kategori, tanggal, nominal, sumber dan referensi. Pembayaran pembelian tidak dicatat dua kali; produksi bukan kas keluar baru. Revenue dan settlement berbeda. Laporan memakai timezone Asia/Jakarta, rentang tanggal inklusif secara bisnis (query [start, next-day-end)), filter sumber/status, sort stabil. HPP unit dan laba estimasi hanya jika coverage cukup; biaya platform tidak dikurangi dua kali. Ekspor Excel/PDF memakai query/filter yang sama dengan layar, bukan data dummy. Uji rekonsiliasi total, periode kosong, partial coverage, refund, pembatalan, pagination dan ekspor.

### UC07 — Katalog dan profil (F14)
Public read-only, produk aktif, foto, nama, kategori, harga dan status; kartu tanpa deskripsi panjang. P01/P02 CTA Pesan membuka pilihan ShopeeFood, Shopee, GoFood, GrabFood; P03 link toko dan WhatsApp terverifikasi. Tidak ada cart/customer auth/payment internal. Profil usaha editable owner; data placeholder tidak dipublikasikan sebagai fakta. Link eksternal aman, URL divalidasi. Uji produk arsip, gambar gagal, link belum tersedia dan pencarian kosong.

## 10. Kontrak integrasi logis (usulan, bukan endpoint aktual)
Kontrak logis untuk disepakati kedua engineer, bukan endpoint atau schema yang telah diverifikasi. Audit service/RPC Supabase yang ada; tidak wajib membuat REST API baru. Nama operasi di bawah adalah label konseptual. Isi mapping aktual, signature, tipe generated, status/error dan versi sebelum coding integrasi.

| Operasi logis | FR | Input minimum | Output / aturan |
|---|---|---|---|
| session/profile | F01 | kredensial melalui Auth | user, role, active, permissions; tanpa secret |
| product list/detail/save | F02/F14 | filter/page atau SKU, nama, harga, kategori | id, harga, status, stok; public safe subset |
| inventory list/history | F03 | item/type/date/page | qty, unit, threshold, delta, before/after, reason |
| receive/adjust | F04/F05 | item, qty/delta, reason/reference, idempotency | movement id, committed qty; biaya owner only |
| production preview/commit | F06 | product, output, actual materials, optional recipe | estimate/committed batch, movements; reject insufficient |
| checkout | F07 | session, product IDs, qty, payment, idempotency | invoice, authoritative total, payment, receipt |
| shift open/close | F08 | opening/actual cash, reason | session, expected, actual, difference |
| import preview | F09 | files, source, mapping | batch preview, row statuses, totals, conflicts; no writes |
| import commit/history | F10 | validated preview reference, idempotency | accepted/rejected/duplicate counts, committed totals |
| sales/report/export | F11/F13 | period, channel, status, pagination | rows, aggregate, coverage, export same filter |
| finance | F12 | amount, category, source, date | committed record, gross/net/cash/HPP coverage |
| profile/permissions | F01/F14 | allowed fields, permission changes | public-safe profile or authorized user record |

Common rules: IDs opaque strings, money IDR exact numeric representation agreed with DB, qty decimal with unit, timestamp ISO with timezone, reporting Asia/Jakarta. Missing metrics null, not zero. Pagination stable with deterministic sort. Actor from auth, not request user ID. Error taxonomy proposal: VALIDATION, UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, CONFLICT, INSUFFICIENT_STOCK, DUPLICATE, IMPORT_INVALID, UNAVAILABLE. Map actual Supabase errors without exposing internals. Mutations return committed state only; idempotency scoped to actor/operation and payload. Import preview/commit revalidate and reject stale conflicts. No sensitive cost data to cashier/public. Agree transport and actual field names, nullability, error mapping, fixture and test for every operation. Both engineers approve contract changes before merge.

## 11. Spesifikasi database dan migrasi (usulan)

SRS section 6 and AUDIT are baseline, not proof of deployed schema. Backend owns verification. Reuse existing migrations 001–006 and tables where compatible; inspect actual schema, constraints, indexes, grants, RLS, functions and migration history before DDL.

| Domain | Target invariants |
|---|---|
| profiles/business_profiles | two roles, active account, owner-only permission grants; public safe projection |
| products/raw_materials/categories/suppliers | unique SKU where applicable, nonnegative price/stock, units, archive retains history |
| purchases/details/inventory_movements | actual received qty, historical cost, atomic movement, actor and source, no duplicate receipt |
| recipes/details/productions/details | optional recipe, positive output, actual material use, atomic stock updates |
| cashier_sessions/sales_transactions/details/payments | caller-owned shift, unique invoice, authoritative prices, idempotency, atomic payment/stock |
| marketplace_import_batches/sales/details/errors | file hash plus canonical identity, provenance, mapping version, nullable missing metrics, accepted totals, no historic stock mutation |
| expenses/other_incomes/audit_logs | no double count, source references, actor, timestamp, append/audited correction |

Names are baseline candidates; verify exact names from migrations. Proposed additive changes: per-user permissions, canonical channel/report type, import provenance/status/counts, payment status, cost snapshots. Do not drop/relabel historical channels. Use FK/check/unique/index and transaction locks as appropriate; SECURITY DEFINER explicit auth.uid, safe search_path, minimal grants. Migration plan must include before/after schema diff, data backfill validation, backup/restore, rollback or forward repair, test DB rehearsal, explicit approval before applying. Open: deployed schema, shift policy, cost valuation, source overlap, retention. No executable SQL provided because current DB is unverified.

## 12. Acceptance test matrix

| Test | FR | Expected |
|---|---|---|
| T01 | F01 | Role mismatch, anon dan kasir akses owner ditolak server/RLS |
| T02 | F02 | SKU duplikat ditolak; arsip menjaga histori |
| T03 | F03–F05 | Stok tidak negatif, delta benar, retry tidak menggandakan movement |
| T04 | F06 | Produksi tanpa resep berhasil dengan bahan aktual; rollback jika kurang |
| T05 | F07 | Checkout idempotent, harga server, struk committed |
| T06 | F08 | Concurrent open hanya satu sukses; kas akhir konsisten |
| T07 | F09–F10 | Preview tidak commit; reimport tidak menambah omzet; invalid terlapor |
| T08 | F11 | Agregat/detail overlap tidak dihitung ganda |
| T09 | F12 | Pengeluaran tidak ganda; HPP tidak cukup diberi label |
| T10 | F13 | Total layar dan ekspor sama pada filter yang sama |
| T11 | F14 | Katalog aman, empat platform, tanpa checkout internal |
| T12 | F15 | Loading nyata, retry aman, keyboard/reduced motion, responsive 320–1440 |

Gate: lint, typecheck, build, unit, integration, RLS, concurrency, E2E dan UAT. Status pengujian aplikasi belum dilakukan dalam penyusunan dokumen ini. Sumber kontrak: SRS v2.3, API-CONTRACT dan DATABASE-SPEC v2.3, keputusan final serta ekspor Stitch. Verifikasi schema dan signature aktual sebelum implementasi; jangan menganggap nama operasi logis sebagai API yang tersedia.
