# Cireng Cangkeling — Sistem Informasi Manajemen & POS (v2.4)

Aplikasi web manajemen operasional, kasir POS, konsolidasi penjualan marketplace, dan katalog publik untuk UMKM **Cireng Cangkeling**, dibangun dengan **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, dan **Supabase**.

---

## Dokumen Spesifikasi Otoritatif (v2.4)

- [docs/PRD.md](docs/PRD.md) — Product Requirements Document (`R01`–`R13`, ruang lingkup, keputusan terbuka)
- [docs/SRS.md](docs/SRS.md) — Software Requirements Specification (`F01`–`F15`, kontrak integrasi, permission, keamanan & test matrix `T01`–`T12`)
- [docs/Design.md](docs/Design.md) — UI/UX Design Specification & token Design System `S02`

---

## Identitas Visual & Design System (`S02`)

Mengikuti arah desain **Modern Brand-Centric Premium Soft Glass UI**:
- **Primary Brand Purple**: `#A04D9B` (`deep-purple`: `#7D3578`, `dark-purple`: `#572154`, `very-light-purple`: `#F6ECF5`)
- **Primary Action Yellow**: `#FAEA10` (teks kontras tinggi `#241022`)
- **Base Surface**: `#FEFEFE` (`surface-container-low`: `#FAF5FA`, `on-surface`: `#231821`)
- **Tipografi**: **Plus Jakarta Sans** untuk display/heading/body/label, dan **Source Code Pro** (`tabular-nums`) untuk kode transaksi, timestamp, dan angka finansial
- **Motion & Interaksi**: Token durasi S02 (`150ms` state-change, `250ms` surface-enter, `180ms` surface-exit), GSAP (`ScrollTrigger` + `SplitText`), Motion, dan Lenis Smooth Scroll (khusus halaman publik) dengan kepatuhan penuh `prefers-reduced-motion`

---

## Arsitektur Layar Target (15 Layar + S02)

| Kelompok | Kode | Layar | Rute Target |
|---|---|---|---|
| **Publik** | `P01` | Beranda | `/` |
| **Publik** | `P02` | Menu Produk | `/menu` |
| **Publik** | `P03` | Cara Pesan | `/cara-pesan` |
| **Auth** | `S01` | Login | `/login` |
| **Owner** | `O01` | Dashboard | `/dashboard` |
| **Owner** | `O02` | Produk | `/produk` |
| **Owner** | `O03` | Persediaan | `/persediaan` |
| **Owner** | `O04` | Penjualan | `/penjualan` |
| **Owner** | `O05` | Keuangan | `/keuangan` |
| **Owner** | `O06` | Laporan | `/laporan` |
| **Owner** | `O08` | Impor Laporan (ShopeeFood, Shopee, GoFood, GrabFood) | `/impor-laporan` |
| **Owner** | `O07` | Pengaturan | `/pengaturan` |
| **Kasir** | `K01` | Kasir / POS | `/kasir/pos` |
| **Kasir** | `K02` | Riwayat Transaksi | `/kasir/riwayat` |
| **Kasir** | `K03` | Shift Saya | `/kasir/shift` |
| **Referensi** | `S02` | Consolidated Design System | *(bukan route aplikasi)* |

---

## Peran & Otorisasi

- **Pengunjung Publik**: Anonim (tanpa login), membaca katalog produk aktif & info pemesanan eksternal.
- **Owner (`owner`)**: Akses penuh ke manajemen produk, persediaan, produksi, penjualan, keuangan, laporan, impor marketplace, dan pengaturan pengguna.
- **Kasir (`kasir`)**: Akses ke POS, riwayat transaksi sendiri, dan buka/tutup shift sendiri. Izin opsional `stock_receive` dan `production_record` bersifat *default off* dan hanya dikelola Owner melalui server.
- Role diverifikasi di server melalui Supabase Auth & RLS; tidak ada pengalihan peran sisi klien.

---

## Menjalankan Proyek

Prasyarat: Node.js 18+ dan variabel lingkungan pada `frontend/.env.local` (lihat [frontend/.env.example](frontend/.env.example)).

```bash
# Mode pengembangan (workspace frontend)
npm run dev

# Verifikasi kualitas
npm run typecheck
npm run lint
npm run test
npm run build
```

Akses aplikasi lokal di [http://localhost:3000](http://localhost:3000).
