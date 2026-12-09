# DESIGN.md — Arah Desain Visual SiPasok

> Dokumen ini berisi **arah identitas desain** (*brand & visual fields*) untuk frontend Next.js **SiPasok**. Dipakai bersama filter `antislop` + `antislop-ui` + `antislop-human` + `antislop-layoutmobile` dan `modern-web-guidance`.

---

## 1. Identitas & Kepribadian Produk
- **Nama Produk:** **SiPasok**
- **Subjudul:** *SPK & Prediksi Pemilihan Supplier Bahan Baku UMKM Makanan*
- **Karakter Visual:** **Hangat, terang, operasional, dan lugas** — terinspirasi dari buku catatan belanja dapur yang bersih dan rapi, bukan dashboard kripto/AI gelap.
- **Target Audiens:** Pemilik & staf UMKM makanan (laptop kasir & tablet) serta dosen penguji saat demo.
- **Tema Dasar:** **Light Mode** (permukaan kertas putih-hangat, kontras tinggi, teks tegas).

---

## 2. Palet Warna (Terkontrol: 2 Netral + 1 Aksen Utama + 3 Status Semantik)
Semua pasangan teks-latar wajib memenuhi kontras WCAG 2.1 AA ($\ge 4{,}5:1$):

| Peran | Nama Token | Kode Hex | Kegunaan |
| :--- | :--- | :---: | :--- |
| **Latar Utama** | `bg-canvas` | `#FAF9F6` | Latar halaman (putih hangat lembut, nyaman dilihat lama) |
| **Permukaan Kartu/Tabel** | `bg-surface` | `#FFFFFF` | Panel konten, tabel data, modal `<dialog>`, sidebar |
| **Garis Pemisah** | `border-subtle` | `#E5E0D8` | Batas tabel, kartu, dan input (tipis, rapi) |
| **Teks Utama** | `text-primary` | `#1C1917` | Judul, angka skor WP, isi tabel (`stone-900`, kontras >15:1) |
| **Teks Sekunder** | `text-muted` | `#57534E` | Label keterangan, subjudul, metadata (`stone-600`, kontras >7:1) |
| **Aksen Merek (1 saja)** | `accent-primary` | `#1E4D3B` | Hijau daun-dapur tua: tombol aksi utama, item menu aktif, fokus ring (kontras >9:1 dengan putih) |
| **Status: Utama** | `status-utama` | Teks `#14532D` / Latar `#DCFCE7` | Badge keputusan **Utama** (hijau jelas, bukan neon) |
| **Status: Cadangan** | `status-cadangan` | Teks `#78350F` / Latar `#FEF3C7` | Badge keputusan **Cadangan** (amber hangat terbaca jelas) |
| **Status: Skip** | `status-skip` | Teks `#7F1D1D` / Latar `#FEE2E2` | Badge keputusan **Skip** (merah tegas) |

**Larangan Anti-Slop:**
- Dilarang memakai gradien biru-ungu/neon, latar gelap tanpa alasan, glow di kartu/tombol, atau glassmorphism di seluruh halaman.

---

## 3. Tipografi & Angka
- **Font UI & Judul:** `Plus Jakarta Sans` (bersih, modern, sangat mudah dibaca untuk teks Bahasa Indonesia di layar tablet maupun laptop).
- **Font Angka / Kode / Vektor WP:** `JetBrains Mono` atau CSS `font-variant-numeric: tabular-nums` wajib diterapkan pada seluruh kolom kode (`SUP-01`, `P-01`), bobot, vektor $S$, vektor $V$, peringkat, dan metrik akurasi/F1 agar koma desimal sejajar vertikal.
- **Skala Tipografi Terukur:**
  - Judul halaman (`h1`): `24px–28px`, `font-semibold`, tracking ketat.
  - Subjudul seksi (`h2`): `18px`, `font-semibold`.
  - Isi & tabel: `14px–15px`, `line-height: 1.5`.
  - Label kecil / badge: `12px–13px`, `font-medium`.

---

## 4. Layout, Spasi & Komponen
- **Shell Aplikasi:** Sidebar kiri tetap (`240px`) di desktop yang otomatis berubah menjadi drawer/topbar rapi di tablet & mobile (`< 1024px`). Sidebar hanya menampilkan menu yang diizinkan oleh role login.
- **Radius Konsisten:** Input & tombol `8px`, kartu & tabel `12px`, badge status `6px` (tidak semua komponen dibuat pill penuh).
- **Elevasi Minimal:** Permukaan duduk datar dengan border `#E5E0D8`; bayangan ringan hanya dipakai untuk modal `<dialog>` dan popover agar hierarki jelas.
- **Tabel Data (SPK WP & 61 Supplier):**
  - Gunakan semantic `<table>`, `<thead>`, `<th>` dengan `scope="col"`, sticky header saat scroll vertikal, dan container scroll horizontal yang mulus di layar sempit.
  - Angka rata kanan (`text-right tabular-nums`), teks rata kiri, badge status rata tengah.
- **Mode Pengguna (`/prediksi`):**
  - Tata letak 2 kolom di desktop/tablet lanskap (kiri: form pilih skala 1–5 per kriteria aktif; kanan: kartu hasil prediksi besar & jelas) dan 1 kolom di ponsel.
  - Setiap dropdown/radio skala menampilkan teks arti skala (mis. `1 — Paling murah + bonus`), bukan hanya angka mentah `1..5`, supaya mudah dipakai pemilik UMKM yang awam.
  - Target sentuh minimum `44×44 px` untuk kenyamanan layar sentuh tablet.

---

## 5. Aksesibilitas & Kualitas Interaksi
- Seluruh kontrol dapat dioperasikan lewat keyboard dengan `focus-visible` ring hijau `#1E4D3B` yang jelas.
- Modal konfirmasi (hapus kriteria/supplier/user) memakai elemen native `<dialog>` dengan *light-dismiss* dan tombol Esc.
- Setiap aksi asinkron (Hitung WP, Latih Model ML, Import Excel, Ekspor PDF/Excel) menampilkan status loading yang jujur, pesan sukses, dan pesan error yang spesifik (tidak pernah gagal diam-diam).
