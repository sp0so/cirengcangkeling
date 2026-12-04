# Product Requirements Document

**Cireng Cangkeling v2.4 | 29 November 2026 | UI/UX disetujui pengguna; baseline implementasi kelompok, belum UAT owner atau verifikasi runtime.**

## 1. Visi dan masalah

Satu sistem web UMKM untuk memantau stok, mencatat operasi dan menyatukan laporan penjualan tanpa rekap Excel berulang. Owner sudah memakai Sales Master; jangan memaksa migrasi atau input ganda. Dasar: laporan analisis halaman 1–3, PRD lama dan keputusan kelompok. Bahasa UI Indonesia, desktop/tablet/mobile.

## 2. Pengguna dan outcome

Owner ingin tahu stok rendah, harga beli, penjualan, pemasukan/pengeluaran dan laporan periodik. Kasir ingin transaksi cepat, riwayat sendiri, shift; izin stok masuk/produksi opsional. Pelanggan publik melihat menu, harga dan kanal pesan; bukan role akun. Tujuan usability: tugas rutin tanpa instruksi permanen, satu input menghasilkan catatan terkait, minim klik efektif. Target uji usulan: 5 tugas utama selesai tanpa bantuan oleh owner/kasir dalam uji prototipe; ukur waktu, error dan klik terhadap baseline, bukan angka keberhasilan yang diklaim.

## 3. Scope dan prioritas

| ID  | Prioritas | Kebutuhan / acceptance produk                                                                                     |
|-----|-----------|-------------------------------------------------------------------------------------------------------------------|
| R01 | P0        | Login, dua role, permission terbatas default off; akses tidak sah ditolak                                         |
| R02 | P0        | Produk/varian/foto/harga/status, deskripsi opsional pada detail, tidak pada kartu publik; arsip tanpa hilang histori                           |
| R03 | P0        | Bahan baku dan produk jadi, satuan, stok minimum, harga beli dan histori; stok rendah terlihat                    |
| R04 | P0        | Pembelian diterima, stok dan harga tercatat sekali, pembayaran dicatat jika dibayar; supplier opsional            |
| R05 | P1        | Produksi hybrid: resep estimasi opsional, actual usage wajib diketahui, output aktual; atomic                     |
| R06 | P1        | POS fleksibel, pembayaran tunai/QRIS/transfer dicatat, struk, stok berkurang sekali                               |
| R07 | P1        | Shift buka/tutup, kas aktual vs ekspektasi; owner mode jika tidak ada shift aktif (baseline lama, validasi owner) |
| R08 | P0        | Impor multi-file Excel/CSV ShopeeFood, Shopee, GoFood, GrabFood; mapping, preview, validasi, dedup, histori          |
| R09 | P0        | Master penjualan internal/eksternal, urut tanggal, filter kanal/periode, manual alternatif tanpa duplikasi        |
| R10 | P0        | Keuangan ringkasan, pendapatan/penerimaan, pengeluaran, HPP opsional dan estimasi jika cukup data                 |
| R11 | P0        | Dashboard ringkas dan pusat laporan penjualan, persediaan, pembelian, produksi, keuangan; ekspor XLSX/PDF         |
| R12 | P1        | Profil usaha, katalog publik siap makan/frozen, cara pesan eksternal dan kontak                                   |
| R13 | P0        | Audit trail, integritas data, error jelas, aksesibilitas dan responsivitas                                        |

P0 = inti/risiko data; P1 = pendukung yang tetap direncanakan, bukan dihapus. P2 = PDF import/OCR, integrasi API jika kelak dibutuhkan. Tidak termasuk checkout pelanggan internal, payment gateway, full accounting, integrasi API marketplace realtime, migrasi paksa Sales Master.

## 4. User journeys

Owner: dashboard → stok rendah → catat pembelian → konfirmasi → stok/harga/riwayat terbarui. Produksi: pilih produk → estimasi jika resep → actual usage dan output → simpan. Kasir: login → POS → buka shift bila perlu → pilih produk → bayar → struk → transaksi berikutnya; tutup shift. Owner laporan: download laporan platform → unggah bersama → mapping jika perlu → review valid/duplikat/error → simpan → laporan gabungan → ekspor. Pelanggan: lihat menu → pilih kanal eksternal.

## 5. Indikator keberhasilan

Tidak ada stok negatif, reimport tidak menambah omzet, laporan filter dan ekspor konsisten, data belum tersedia tidak dipalsukan, izin ditolak di DB/API, transaksi gagal tidak mengubah stok, UI menampilkan status simpan nyata. Uji owner dengan data representatif sebelum penerimaan.

## 6. Roadmap dan risiko

Fondasi keamanan/persistence → produk/persediaan → konsolidasi dan laporan → POS/shift/produksi → keuangan opsional dan katalog → usability. Urutan teknis boleh disesuaikan dependency. Risiko format laporan, overlap antar sumber, data biaya, schema aktif, adopsi POS; lihat AUDIT.md. Semua keputusan kelompok perlu validasi owner, terutama fitur pendukung. Jangan menghapus fitur lama sebelum pengganti tervalidasi.

## 7. Arah pengalaman v2.4

Modern Brand-Centric + Premium Purple Gradient + Visible Glassmorphism + Minimalist Usability; logo asli, #A04D9B dominan, #FAEA10 aksen, #FEFEFE dasar. Publik ekspresif, owner profesional, kasir fokus transaksi. Efek visual tidak menambah langkah atau fitur. 15 halaman P/O/K/S01 dan S02 design system desktop 1440px; aplikasi tetap responsive. R01–R13 dan prioritas tidak berubah.


## 8. Baseline final dan batas produk

Sumber: PRD/SRS/Design v2.3 (arsip 28 November), laporan analisis awal, keputusan kelompok dan ekspor Stitch final 29 November (`stitch_cireng_cangkeling_web_application.zip`, 15 HTML + S02). Figma hasil impor telah disetujui pengguna; file Figma live tidak diperiksa langsung. Desain bukan bukti fitur sudah berjalan. Data alamat, jam, harga, transaksi dan foto mockup adalah ilustrasi sampai owner memverifikasi. Versi ini menggantikan v2.3; ID R01–R13 tetap stabil.

### 8.1 Navigasi dan pemetaan kebutuhan

| Frame | Halaman | Requirement | Outcome |
|---|---|---|---|
| P01 | Beranda | R12 | Mengenal produk dan memilih kanal pesan |
| P02 | Menu Produk | R02,R12 | Menemukan produk berdasarkan kategori/pencarian |
| P03 | Cara Pesan | R12 | Mengakses empat kanal eksternal dan kontak |
| O01 | Dashboard | R03,R11 | Mengetahui kondisi usaha dan stok kritis |
| O02 | Produk | R02,R05 | Mengelola produk dan resep opsional |
| O03 | Persediaan | R03,R04,R05 | Memantau stok, pengadaan, produksi, koreksi |
| O04 | Penjualan | R06,R07,R09 | Memantau transaksi dan kasir/shift |
| O05 | Keuangan | R10 | Memahami arus kas dan estimasi biaya/laba |
| O06 | Laporan | R11 | Rekap lintas domain dan ekspor |
| O08 | Impor Laporan | R08,R09 | Menggabungkan laporan platform tanpa input ganda |
| O07 | Pengaturan | R01,R12 | Mengelola profil, akun dan izin |
| K01 | Kasir/POS | R06,R07 | Menyelesaikan transaksi cepat |
| K02 | Riwayat Transaksi | R06 | Menemukan transaksi sendiri dan struk |
| K03 | Shift Saya | R07 | Membuka/menutup shift dan melihat selisih |
| S01 | Login | R01 | Memilih role dan autentikasi |
| S02 | Design System | R13 | Konsistensi komponen dan state |

Pelanggan adalah pengunjung anonim, bukan role database. Owner memiliki delapan menu sesuai urutan tabel; kasir tiga. Profil kasir melalui menu akun. Pengadaan dan produksi merupakan aksi kontekstual O03; bukan halaman utama tambahan. O08 berdiri sendiri, tidak diduplikasi dalam O04. O04 berorientasi transaksi, O06 rekap periodik, O08 intake dan konsolidasi. Dialog, tab, dan state tidak menambah jumlah frame utama.

## 9. Kriteria penerimaan per epic

| ID | Skenario bisnis yang harus berhasil |
|---|---|
| R01 | Role pilihan cocok dengan akun; kasir tidak dapat membaca biaya atau mengubah izin; owner dapat menonaktifkan akun. |
| R02 | Produk aktif tampil pada katalog; perubahan harga tidak mengubah transaksi historis; arsip tidak menghapus histori. |
| R03 | Owner menemukan stok rendah, satuan dan riwayat; stok habis dibedakan dari stok rendah; koreksi beralasan. |
| R04 | Penerimaan barang memperbarui stok sekali; pembayaran belum lunas tidak dianggap kas keluar penuh. |
| R05 | Produksi dengan atau tanpa resep dapat mencatat bahan aktual dan output; gagal bila stok kurang. |
| R06 | Kasir menyelesaikan pembayaran dan memperoleh struk; retry tidak menciptakan transaksi kedua; POS bukan kewajiban migrasi Sales Master. |
| R07 | Kas awal, penerimaan tunai, kas akhir aktual dan selisih dapat ditelusuri. |
| R08 | Owner mengunggah beberapa laporan dari ShopeeFood, Shopee, GoFood, GrabFood; preview dan mapping mendahului commit; duplikat tidak menambah total. |
| R09 | Penjualan internal/eksternal/manual dapat difilter kronologis tanpa menjumlahkan detail dan agregat yang tumpang tindih. |
| R10 | Pendapatan, penerimaan, pengeluaran dan HPP dibedakan; data kurang diberi label; tanpa grafik proporsi pengeluaran. |
| R11 | Dashboard empat KPI; laporan penjualan/pengadaan/persediaan/produksi/keuangan dan ekspor sesuai filter. |
| R12 | Pengunjung dapat melihat foto, nama, harga, kategori dan status; tombol Pesan membuka pilihan kanal; tidak ada checkout internal. |
| R13 | Semua tugas dapat dijalankan keyboard, responsive, loading/error nyata, audit dan otorisasi server. |

## 10. Rilis, dependensi dan keputusan terbuka

Tahap 1: kontrak data, autentikasi/RLS, migrasi additive dan fixture. Tahap 2: master, persediaan, pengadaan dan katalog. Tahap 3: impor dan laporan gabungan (prioritas masalah bisnis). Tahap 4: produksi, POS/shift, keuangan. Tahap 5: integrasi, motion, aksesibilitas, UAT dan rilis. Frontend/backend dapat paralel setelah kontrak disepakati; tidak ada deployment otomatis.

| Keputusan belum tervalidasi | Penanggung jawab / gate |
|---|---|
| Sampel laporan tiap platform, format Excel lama, definisi gross/net/refund | Owner + backend sebelum adapter produksi |
| Rekonsiliasi Sales Master dan stok penjualan eksternal | Owner + tim sebelum mengklaim cakupan penuh |
| Satu shift aktif global (baseline lama) | Owner sebelum rollout POS |
| Metode valuation, biaya produksi dan coverage HPP | Owner + backend sebelum estimasi laba |
| Kontak, alamat, jam, link toko dan foto resmi | Owner sebelum publikasi |
| Schema Supabase aktif, volume, retention dan batas upload | Backend sebelum migrasi/rilis |

Plan B impor: input agregat manual per kanal/periode dengan coverage eksplisit dan blok overlap detail. PDF import/OCR tetap P2, berbeda dari ekspor PDF yang termasuk R11. Tidak ada fitur pembayaran online, akun pelanggan, atau API marketplace langsung.
