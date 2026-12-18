# Laporan Audit Sistem — Cireng Cangkeling

Dokumen ini berisi hasil pemeriksaan menyeluruh terhadap sistem **Cireng Cangkeling** untuk menemukan potensi kesalahan input dari pengguna maupun duplikasi/kode tidak terpakai (*redudansi*) di dalam program. Setiap temuan dilengkapi penjelasan sederhana (non-teknis) agar mudah dipahami oleh pemilik usaha maupun tim teknis.

**Ringkasan Sistem & Asumsi Beban Kerja:**  
Cireng Cangkeling adalah sistem kasir (POS), pengelolaan stok, produksi, keuangan, dan katalog publik untuk 1 toko dengan 1–3 staf yang aktif secara bersamaan (Pemilik Usaha/Owner dan Kasir), serta pengunjung publik yang melihat menu.

---

## Ringkasan Tingkat Prioritas

- **Wajib Diperbaiki (*Must Fix*):** Masalah yang bisa menyebabkan salah hitung uang, salah tanggal pencatatan, data ganda, atau input kosong lolos ke sistem.
- **Sebaiknya Diperbaiki (*Should Fix*):** Kode lama yang menumpuk, bagian program yang ditulis berulang-ulang, dan validasi akun yang kurang rapi.
- **Tambahan (*Nice to Have*):** Perbaikan kecil agar pesan error lebih informatif bagi pengguna.

---

## 1. Wajib Diperbaiki (*Must Fix*)

### 1. Tutup Paksa Shift Menerima Kas Kosong atau Negatif
- **Lokasi:** `frontend/app/(owner)/penjualan/page.tsx` (baris 93–124)
- **Fungsi Fitur:** Modal bagi Owner untuk menutup paksa shift kasir yang masih terbuka.
- **Penjelasan Non-Teknis:**  
  Bayangkan saat Owner menutup paksa shift kasir, Owner tidak sengaja menghapus angka di kolom *"Kas Fisik Aktual"* sehingga kolomnya kosong, lalu menekan tombol simpan. Sistem menganggap kolom kosong itu bernilai **Rp 0**. Akibatnya, laporan shift langsung mencatat seolah-olah uang di laci kasir hilang semua (minus besar), padahal Owner hanya lupa mengisi angka.
- **Masalah Teknis:**  
  Kode hanya memeriksa `forceReason.trim()`, lalu langsung mengirim `Number(forceActualCash)` ke `closeShift`. Di JavaScript, `Number("")` bernilai `0`.
- **Solusi:**  
  Tambahkan pemeriksaan sebelum menyimpan: tolak jika kolom kas fisik kosong (`forceActualCash.trim() === ''`), bukan angka valid, atau bernilai kurang dari `0` (samakan dengan validasi di halaman shift kasir).
- **Dampak Jika Diabaikan:** Ketidaksengajaan menekan simpan saat kolom kosong akan merusak catatan selisih kas di audit shift.

---

### 2. Buka Shift Menerima Kas Kosong & Kasir POS Mengabaikan Input Tidak Valid
- **Lokasi:** `frontend/app/(kasir)/kasir/shift/page.tsx` (baris 81) & `frontend/app/(kasir)/kasir/pos/page.tsx` (baris 115)
- **Fungsi Fitur:** Pengisian modal kas awal saat buka shift dan pengisian uang tunai yang diterima di kasir POS.
- **Penjelasan Non-Teknis:**  
  Saat kasir membuka shift dan tidak sengaja mengosongkan kolom *"Modal Kas Awal"*, sistem tetap mengizinkan shift dibuka dengan modal **Rp 0** padahal seharusnya kasir wajib memasukkan angka modal yang benar. Selain itu, di layar POS, jika kasir mengetik karakter aneh atau mengosongkan uang diterima, sistem diam-diam menganggap uang diterima sebagai **Rp 0**.
- **Masalah Teknis:**  
  Di `shift/page.tsx`, `Number("")` menghasilkan `0` sehingga lolos cek `parsedOpeningCash < 0`. Di `pos/page.tsx`, `Number(cashReceived) || 0` mengubah nilai `NaN` atau kosong menjadi `0`, dan input belum memiliki batas minimum atau validasi angka eksplisit saat checkout.
- **Solusi:**  
  Tolak submit buka shift jika `openingCash.trim() === ''`, dan pastikan saat bayar tunai di POS nilai `cashReceived` tidak kosong serta merupakan angka valid (`>= totalAmount`).
- **Dampak Jika Diabaikan:** Kasir bisa keliru membuka shift dengan modal Rp 0 dan mengganggu perhitungan uang laci di akhir shift.

---

### 3. Form Pembelian & Produksi Tidak Memeriksa Angka & Bahan Ganda Sebelum Dikirim
- **Lokasi:** `frontend/app/(owner)/operasional/persediaan/page.tsx` (baris 213–286)
- **Fungsi Fitur:** Modal *"Catat Pembelian"* dan *"Catat Batch Produksi"*.
- **Penjelasan Non-Teknis:**  
  Jika pengguna mengetik jumlah pembelian `0` atau harga negatif, atau di form produksi pengguna tidak sengaja memasukkan dua baris bahan baku yang sama (misalnya *Tepung Tapioka* dipilih dua kali), layar tidak langsung memberi peringatan yang jelas. Data tetap dikirim ke pusat data lalu ditolak dengan pesan error teknis.
- **Masalah Teknis:**  
  `handleSubmitPurchase` tidak mengecek `Number(purQty) > 0` atau `purUnitCost >= 0`. `handleSubmitProduction` tidak mengecek `Number(prodActualOutput) > 0`, `actualQuantity > 0`, `rawMaterialId` kosong, atau duplikasi `rawMaterialId` dalam daftar `prodMaterials`.
- **Solusi:**  
  Lakukan validasi di sisi form sebelum tombol menjadi status loading: pastikan jumlah > 0, harga satuan tidak negatif, dan setiap bahan baku pada produksi hanya dipilih satu kali dengan takaran > 0.
- **Dampak Jika Diabaikan:** Pengguna bingung melihat pesan error dari database alih-alih petunjuk perbaikan yang jelas di form.

---

### 4. Tanggal Sistem Menggunakan Waktu Dunia (UTC), Bukan Waktu Indonesia Barat (WIB)
- **Lokasi:** `backend/services/cashierService.ts` (baris 215), `backend/services/ownerService.ts` (baris 907), `frontend/app/(owner)/keuangan/page.tsx` (baris 23–49), `frontend/app/(owner)/laporan/page.tsx` (baris 33–41)
- **Fungsi Fitur:** Penentuan tanggal default filter *"Hari Ini"*, tanggal pengeluaran, serta kode shift/pengeluaran (`SHF-YYYYMMDD`, `EXP-YYYYMMDD`).
- **Penjelasan Non-Teknis:**  
  Waktu dunia (UTC) lebih lambat 7 jam dari WIB (`Asia/Jakarta`). Jika toko buka atau mencatat pengeluaran antara pukul **00.00 sampai 06.59 WIB** (pagi hari), sistem mengira hari ini masih tanggal kemarin! Akibatnya, catatan transaksi atau filter laporan *"Hari Ini"* meleset satu hari ke belakang.
- **Masalah Teknis:**  
  Penggunaan `new Date().toISOString().slice(0, 10)` selalu mengonversi waktu lokal ke UTC sebelum memotong tanggal `YYYY-MM-DD`.
- **Solusi:**  
  Buat satu fungsi pembantu terpusat `getJakartaDateString()` menggunakan `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' })` dan gunakan di seluruh aplikasi.
- **Dampak Jika Diabaikan:** Catatan shift pagi, pengeluaran subuh, dan filter laporan harian akan masuk ke tanggal yang salah.

---

### 5. Pengaman Anti-Klik-Ganda Pengeluaran Tidak Diteruskan Saat Simpan
- **Lokasi:** `backend/services/ownerService.ts` (baris 893–930)
- **Fungsi Fitur:** Pencatatan pengeluaran operasional baru (`createExpense`).
- **Penjelasan Non-Teknis:**  
  Saat internet sedang lambat dan pengguna menekan tombol simpan pengeluaran dua kali (atau mengulang proses), sistem seharusnya mengenali bahwa itu adalah data yang sama sehingga tidak tercatat dua kali. Saat ini, tanda pengenal anti-ganda tersebut dibuat di layar, tetapi tidak pernah dipakai saat menyimpan ke penyimpanan data. Selain itu, kode pengeluaran memakai angka waktu acak yang berisiko bentrok jika dua catatan dibuat berdekatan.
- **Masalah Teknis:**  
  `ExpenseInput` menerima `idempotencyKey`, namun `ownerService.createExpense` tidak menyimpannya maupun mengecek duplikatnya, dan `expenseCode` memakai `Math.floor(Date.now() % 10000)`.
- **Solusi:**  
  Gunakan akhiran kode yang benar-benar unik (misalnya potongan `crypto.randomUUID()`) dan simpan/cek kunci anti-duplikasi agar pengulangan permintaan tidak menggandakan pengeluaran.
- **Dampak Jika Diabaikan:** Klik berulang saat koneksi lambat dapat membuat biaya pengeluaran tercatat ganda di laporan keuangan.

---

### 6. Form Produk Membiarkan Satuan Kosong & Stok Minimum Negatif Disimpan Diam-Diam
- **Lokasi:** `backend/services/ownerService.ts` (baris 230–284) & `frontend/app/(owner)/data-master/produk/page.tsx` (baris 235–265)
- **Fungsi Fitur:** Tambah atau ubah data produk di menu *Manajemen Produk*.
- **Penjelasan Non-Teknis:**  
  Jika Owner mengetik stok minimum `-5` karena salah pencet, sistem tidak menegur melainkan diam-diam mengubahnya menjadi `0`. Selain itu, pemeriksaan kelengkapan form produk hanya berjalan di mode pratinjau/simulasi, sedangkan di mode nyata langsung dilempar ke layanan belakang tanpa pengecekan satuan yang kosong.
- **Masalah Teknis:**  
  `saveProduct` melakukan `Math.max(0, Math.round(input.minStock))` dan fallback `input.unit.trim() || 'porsi'` tanpa melempar error validasi. Di `produk/page.tsx`, blok validasi input hanya berada di dalam cabang `if (isDevPreview)`.
- **Solusi:**  
  Jalankan validasi nama, SKU, satuan, harga (`>= 0`), dan stok minimum (`>= 0`) untuk semua mode, serta tolak nilai negatif di `saveProduct`.
- **Dampak Jika Diabaikan:** Kesalahan ketik angka negatif tidak disadari pengguna karena tersimpan sebagai angka `0`.

---

## 2. Sebaiknya Diperbaiki (*Should Fix*)

### 7. Enam File Layanan Lama Masih Menumpuk Meski Tidak Dipakai
- **Lokasi:** `backend/services/posService.ts`, `inventoryService.ts`, `productionService.ts`, `financeService.ts`, `marketplaceService.ts`, `supabaseService.ts`, dan `backend/services/index.ts`
- **Penjelasan Non-Teknis:**  
  Di dalam folder program terdapat 6 file "mesin lama" yang sudah digantikan oleh file baru. Meskipun tidak dipakai lagi oleh halaman mana pun, keberadaannya membuat pengembang baru bisa salah mengedit file jika suatu saat ada perbaikan fitur.
- **Masalah Teknis:**  
  Pencarian di seluruh `frontend/app/` menunjukkan tidak ada satu pun halaman yang mengimpor ke-6 file tersebut (hanya 1 file tes `posAndFinance.test.ts` yang memanggil `marketplaceService.parseReportCSV`, yang isinya sekadar meneruskan ke `marketplaceParser.ts`).
- **Solusi:**  
  Arahkan tes `posAndFinance.test.ts` langsung ke `@backend/core/marketplaceParser`, lalu hapus ke-6 file lama beserta `backend/services/index.ts`.
- **Dampak Jika Diabaikan:** Membingungkan perawatan kode jangka panjang (*code bloat*).

---

### 8. File Perantara `csvParser.ts` yang Tidak Perlu
- **Lokasi:** `frontend/app/lib/csvParser.ts` (baris 1–21)
- **Penjelasan Non-Teknis:**  
  File ini hanya berfungsi sebagai "penerus pesan" ke file parser utama di folder `backend/core/`, tanpa memiliki logika sendiri, dan tidak dipakai oleh halaman aplikasi mana pun.
- **Masalah Teknis:**  
  Hanya berisi re-export dari `@backend/core/marketplaceParser` dan `@backend/core/pdfReportParser`, serta hanya diimpor oleh satu file tes.
- **Solusi:**  
  Impor langsung dari `@backend/core/marketplaceParser` di file tes, lalu hapus `csvParser.ts`.
- **Dampak Jika Diabaikan:** Menambah file perantara tanpa manfaat.

---

### 9. Fungsi Pembantu Tanggal & Kode Unik Ditulis Berulang di 5 Tempat
- **Lokasi:** `frontend/app/(kasir)/kasir/pos/page.tsx` (baris 34–38), `frontend/app/(owner)/operasional/persediaan/page.tsx` (baris 32–36), `backend/services/ownerService.ts` (baris 56–61), `frontend/app/(owner)/keuangan/page.tsx` (baris 21–31), `frontend/app/(owner)/laporan/page.tsx` (baris 33–42)
- **Penjelasan Non-Teknis:**  
  Cara membuat kode unik transaksi dan cara menghitung rentang tanggal (*Hari Ini*, *7 Hari Terakhir*, *Bulan Ini*) disalin tempel di lima file berbeda. Jika ada perbaikan aturan tanggal, tim harus mengubahnya satu per satu di lima tempat.
- **Masalah Teknis:**  
  Duplikasi `createIdempotencyKey` dan logika `buildDateRange` / `toLocalIsoDate`.
- **Solusi:**  
  Satukan menjadi satu fungsi bersama di `frontend/app/lib/formatters.ts` (atau `backend/core/date.ts`) dan pakai ulang di semua halaman.
- **Dampak Jika Diabaikan:** Risiko aturan tanggal tidak seragam antar halaman (seperti masalah WIB vs UTC di temuan #4).

---

### 10. Tampilan Pratinjau Struk Diduplikasi di Dua Halaman (Dengan Detail Berbeda)
- **Lokasi:** `frontend/app/(kasir)/kasir/pos/page.tsx` (baris 564–592) & `frontend/app/(kasir)/kasir/riwayat/page.tsx` (baris 173–191)
- **Penjelasan Non-Teknis:**  
  Jendela pratinjau struk di halaman *Kasir POS* dan halaman *Riwayat Transaksi* ditulis dua kali secara terpisah. Akibatnya tampilannya mulai tidak seragam: pratinjau di *Riwayat Transaksi* tidak menampilkan rincian **Bayar** dan **Kembali** seperti di halaman *Kasir POS*.
- **Masalah Teknis:**  
  JSX dialog pratinjau struk di-copy-paste di dua halaman, sementara cetakan termal sudah dipusatkan di `thermalReceipt.ts`.
- **Solusi:**  
  Buat satu komponen bersama `<ReceiptPreviewDialog />` dan gunakan di halaman POS maupun Riwayat Transaksi.
- **Dampak Jika Diabaikan:** Perubahan format struk harus diedit berkali-kali dan rawan tidak konsisten.

---

### 11. Kode Penerjemah Data Transaksi Ditulis Ulang di Dua Layanan
- **Lokasi:** `backend/services/cashierService.ts` (baris 50–94) & `backend/services/ownerService.ts` (baris 642–682)
- **Penjelasan Non-Teknis:**  
  Aturan untuk mengubah data mentah penjualan kasir dari database menjadi data yang siap tampil di layar ditulis sama persis di layanan Kasir dan layanan Owner.
- **Masalah Teknis:**  
  `ownerService.listConsolidatedSales` menyalin ulang seluruh logika `mapTransactionRow` milik `cashierService.ts`.
- **Solusi:**  
  Ekspor `mapTransactionRow` dari `cashierService.ts` dan gunakan ulang di `ownerService.ts`.
- **Dampak Jika Diabaikan:** Jika ada kolom baru di transaksi penjualan, salah satu tampilan bisa tertinggal tidak diperbarui.

---

### 12. Pembuatan Akun Kasir Belum Memvalidasi Format Email Sebelum Dikirim ke Auth
- **Lokasi:** `frontend/app/api/staff/route.ts` (baris 15–24)
- **Penjelasan Non-Teknis:**  
  Saat Owner membuat akun kasir baru dan salah mengetik format email (misalnya tanpa tanda `@` atau domain tidak lengkap), sistem tidak langsung menegurnya dengan bahasa Indonesia yang jelas, melainkan langsung mengirim ke layanan autentikasi dan memunculkan pesan error bawaan berbahasa Inggris.
- **Masalah Teknis:**  
  `POST /api/staff` hanya mengecek `email` tidak kosong, tanpa validasi pola format email yang benar sebelum memanggil `admin.auth.admin.createUser`.
- **Solusi:**  
  Tambahkan pengecekan format email sederhana di `POST /api/staff/route.ts` dan `ownerService.createCashierAccount` agar langsung mengembalikan pesan validasi yang mudah dimengerti.
- **Dampak Jika Diabaikan:** Owner menerima pesan error teknis berbahasa Inggris saat salah ketik email kasir.

---

## 3. Tambahan (*Nice to Have*)

### 13. Kegagalan Memuat Resep di Form Produksi Disembunyikan Tanpa Pemberitahuan
- **Lokasi:** `frontend/app/(owner)/operasional/persediaan/page.tsx` (baris 175–177)
- **Penjelasan Non-Teknis:**  
  Saat Owner memilih produk yang memiliki resep di modal produksi, jika jaringan sempat tersendat saat mengambil daftar bahan resep, sistem langsung mengosongkan daftar menjadi 1 bahan bawaan tanpa memberi tahu bahwa resep gagal dimuat.
- **Masalah Teknis:**  
  Blok `catch` pada `loadRecipeForProduction` kosong tanpa notifikasi toast.
- **Solusi:**  
  Tampilkan notifikasi peringatan ringan (`showToast`) bila resep gagal dimuat agar pengguna tahu mereka perlu memeriksa ulang bahan baku.
- **Dampak Jika Diabaikan:** Pengguna bisa mengira resep produknya hilang padahal hanya gagal termuat sementara.

---

## Kesimpulan & Rekomendasi

- **Kesimpulan:** Alur utama sistem sudah berjalan baik, tetapi **wajib segera memperbaiki** celah validasi input angka kosong/negatif (`Number("") === 0`) pada form shift/pembelian/produksi/produk serta ketidaksinkronan zona waktu UTC vs WIB.
- **Potensi Pemangkasan Kode (*Lean*):** Sekitar **~450 baris kode** dapat dihapus dengan membersihkan 6 file layanan lama (`posService`, `inventoryService`, `productionService`, `financeService`, `marketplaceService`, `supabaseService`), `csvParser.ts`, serta menyatukan fungsi tanggal, kunci transaksi, pemetaan transaksi, dan modal pratinjau struk.
- **Catatan Pemeriksaan:** Audit ini dilakukan dengan membaca kode sumber secara menyeluruh; eksekusi langsung ke fungsi SQL di database Supabase (*stored procedure* checkout, produksi, pembelian, tutup shift) tidak dijalankan ulang dalam sesi audit ini.
