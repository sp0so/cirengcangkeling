# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Owner (`owner`)**: Pemilik usaha yang memantau stok kritis, pengadaan bahan baku, produksi, harga jual, laporan keuangan, konsolidasi impor marketplace, dan manajemen akun/izin kasir. Dapat mengoperasikan POS dalam mode owner bila kebijakan shift mengizinkan.
- **Cashier (`kasir`)**: Staf kasir yang mengoperasikan POS (`K01`), melihat riwayat transaksi sendiri (`K02`), dan membuka/menutup shift kas (`K03`). Izin tambahan `stock_receive` dan `production_record` bersifat *default off* dan tidak mengekspos data biaya sensitif.
- **Public Visitor**: Pengunjung anonim (bukan role database) yang melihat beranda (`P01`), katalog produk aktif (`P02`), dan kanal pemesanan eksternal (`P03`).

## Product Purpose

Satu sistem web UMKM untuk memantau stok, mencatat operasional harian (pengadaan, produksi, POS/shift), dan menyatukan laporan penjualan lintas kanal tanpa rekap Excel berulang maupun memaksa migrasi dari Sales Master.

## Positioning

Sistem manajemen UMKM kuliner terintegrasi untuk Cireng Cangkeling (`Siap Makan` dan `Frozen`) dengan kalkulasi stok & produksi atomik, terminal POS cepat, serta impor laporan multi-file dari ShopeeFood, Shopee, GoFood, dan GrabFood tanpa integrasi API marketplace berbayar.

## Operating Context

- **Environments**: Area kasir/toko, dapur produksi, back-office Owner, serta akses web publik.
- **Devices**: Desktop (`1440px`), tablet (`768px`–`1024px`), dan mobile (`320px`+).
- **Documents & Files**: Struk transaksi, catatan kas fisik, serta ekspor laporan `.xlsx`/`.xls`/`.csv` dari ShopeeFood, Shopee, GoFood, dan GrabFood (impor PDF/OCR berstatus `P2`).
- **Rituals**: Buka/tutup shift kasir dengan rekonsiliasi selisih kas, batch produksi aktual (dengan atau tanpa resep), pemantauan stok minimum, serta impor & ekspor laporan periodik.

## Capabilities and Constraints

- **Core Capabilities**:
  - Katalog publik read-only dengan link pemesanan eksternal terverifikasi (tanpa checkout internal atau akun pelanggan).
  - Manajemen produk, bahan baku, peringatan stok minimum/habis, pengadaan, koreksi stok beralasan, dan produksi hybrid atomik.
  - Terminal Kasir POS (Tunai/QRIS/Transfer) dengan idempotensi checkout dan rekonsiliasi shift.
  - Impor multi-file Excel/CSV dengan preview, deteksi duplikat/konflik, dan konsolidasi penjualan tanpa penghitungan ganda.
  - Ringkasan keuangan, pencatatan pemasukan/pengeluaran, HPP opsional dengan label coverage, serta ekspor laporan XLSX dan PDF.
  - Audit trail dan kontrol akses berbasis role serta izin granular di server.
- **Technical Constraints**:
  - Aplikasi web dibangun dengan Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, dan Supabase.
  - Pelaporan menggunakan zona waktu `Asia/Jakarta` dan nominal Rupiah presisi (`tabular-nums`).
  - Integrasi marketplace dilakukan melalui unggah & parsing file tervalidasi, bukan API realtime.

## Brand Commitments

- **Brand Name**: Cireng Cangkeling
- **Visual Direction**: Modern Brand-Centric Premium Soft Glass UI (`#A04D9B` brand purple, `#FAEA10` primary action yellow, `#FEFEFE` base white, Plus Jakarta Sans & Source Code Pro).
- **Tone & Voice**: Bahasa Indonesia yang hangat dan menggugah selera pada halaman publik; ringkas, jelas, dan operasional pada modul Owner dan Kasir.

## Authoritative Documentation

- `docs/PRD.md`: Product Requirements Document v2.4 (`R01`–`R13`).
- `docs/SRS.md`: Software Requirements Specification v2.4 (`F01`–`F15`, kontrak & test matrix `T01`–`T12`).
- `docs/Design.md`: Spesifikasi UI/UX & Consolidated Design System `S02` v2.4.

## Product Principles

1. **Operational Speed & Simplicity**: Alur kasir dan operasi harian ringkas tanpa langkah tambahan yang menghambat transaksi.
2. **Accurate Stock & Cost Transparency**: Semua perubahan stok, produksi, dan pembayaran menunggu konfirmasi server secara atomik tanpa klaim sukses palsu.
3. **Consolidation Without Friction**: Impor multi-file yang aman dari duplikasi dan overlap antar sumber.
4. **Data Integrity & Accountability**: Otorisasi dan validasi ditegakkan di server/RLS beserta audit log.
5. **Accessible & Responsive Design**: Target WCAG 2.2 AA, keyboard navigation, `prefers-reduced-motion`, serta tampilan rapi di mobile hingga desktop.
