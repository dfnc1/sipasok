# PRD — Product Requirements Document
## SiPasok: SPK Weighted Product & Sistem Prediksi Pemilihan Supplier Bahan Baku UMKM Makanan

- **Versi:** 1.0 (Baseline Setup)
- **Konteks:** UAS Berbasis Project — Mata Kuliah Sistem Informasi
- **Objek Studi Kasus:** Pemilihan Supplier Bahan Baku UMKM (Multi-UMKM: 2 UMKM Makanan)
- **Sumber Data Asli:** `../Lembar_Kunjungan_MultiUMKM_Rapih.xlsx` (61 data penawaran bahan baku: `SUP-01` s.d. `SUP-61`)

---

## 1. Ringkasan Produk & Dasar Akademik

UMKM makanan rutin membeli puluhan bahan baku dapur (ayam, cabe, beras, minyak, tepung, gula, garam, telur, tahu, tempe, sayuran, dll.) dari berbagai pemasok dengan syarat harga, minimal order, sistem pembayaran, kecepatan kirim, kualitas/retur, dan ketersediaan stok yang berbeda-beda.

**SiPasok** memecahkan masalah pemilihan pemasok dalam dua tahap yang mengadaptasi empat artikel acuan:
1. **Tahap 1 — SPK Weighted Product (WP) Berbasis Web** *(adaptasi `[A1]` Bachriwindi dkk., 2019)*:
   - Menghitung bobot ternormalisasi ($W_j$), vektor $S$, vektor $V$, peringkat, serta label keputusan (*Utama*, *Cadangan*, *Skip*) secara dinamis berdasarkan 6 kriteria dan bobot gabungan narasumber UMKM.
2. **Tahap 2 — Naik Kelas ke Sistem Prediksi Klasifikasi** *(adaptasi alur SASSD `[A3]` Almais dkk., 2023; `[A4]` Kurniawan dkk., 2023; `[A6]` Almais dkk., 2025)*:
   - Menggunakan 61 data berlabel hasil SPK WP untuk melatih dan membandingkan dua model klasifikasi (**Backpropagation / MLPClassifier** dan **Decision Tree**) pada rasio split **70:30** dan **80:20**.
   - Menyediakan **Mode Pengguna** agar pemilik/staf UMKM cukup memasukkan nilai kriteria penawaran baru **tanpa mengisi bobot**, lalu model langsung memprediksi label (*Utama / Cadangan / Skip*).

### Adaptasi dari Artikel Acuan
- **Diadaptasi:** Mekanisme perhitungan Weighted Product berbasis web (`[A1]`), alur pelabelan hasil SPK menjadi dataset latih model prediksi (`[A3]`), serta penggunaan Backpropagation Neural Network (`[A4]`, `[A6]`).
- **Diubah:** Domain diganti dari kerusakan pascabencana/tunjangan PNS ke **pemilihan supplier bahan baku 2 UMKM makanan**; ditambahkan perbandingan dua algoritma klasifikasi (MLP vs Decision Tree), skema kriteria/skala dinamis berbasis 3NF (tahan ubah kriteria dalam 10 menit), import Excel langsung, dan validasi terhadap minimal 10 keputusan manual narasumber.

---

## 2. Aktor & Hak Akses (RBAC)

| Peran | Deskripsi | Hak Akses Utama |
| :--- | :--- | :--- |
| **`admin`** | Pengelola Sistem / Koordinator Data | Akses penuh: kelola akun user, CRUD kriteria/skala/bobot, CRUD supplier & penilaian, impor Excel, hitung WP, latih ulang 2 model ML, ekspor laporan, Mode Pengguna. |
| **`penilai`** | Staf Pembelian / Pencatat Data | CRUD data supplier, input/impor penilaian skala 1–5, lihat hasil WP, jalankan hitung WP, pakai Mode Pengguna. Tidak bisa ubah user/kriteria/bobot/training ML. |
| **`pimpinan`** | Pemilik UMKM Makanan | Lihat dashboard peringkat WP, ekspor laporan PDF/Excel, lihat hasil evaluasi perbandingan 2 model ML & kecocokan 10 data manual, pakai Mode Pengguna. |

---

## 3. Kebutuhan Fungsional (8 Kebutuhan — Syarat Minimal 6)

| ID | Kebutuhan Fungsional | Prioritas | Kriteria Selesai (Acceptance Criteria) |
| :-: | :--- | :-: | :--- |
| **KF-01** | **Autentikasi & Manajemen User Berbasis Peran** | P0 | Login menghasilkan JWT valid; setiap role hanya dapat mengakses endpoint & halaman sesuai matriks RBAC; `admin` dapat CRUD akun `admin`/`penilai`/`pimpinan`. |
| **KF-02** | **CRUD Kriteria, Skala 1–5 & Bobot Dinamis** | P0 | `admin` dapat menambah, mengubah, dan menonaktifkan kriteria (`benefit`/`cost`, bobot, justifikasi) beserta skala 1–5 pada tabel `skala_penilaian` terpisah. Perubahan langsung terbaca di seluruh sistem tanpa ubah kode. |
| **KF-03** | **CRUD Data Alternatif (Supplier) & Impor Excel** | P0 | `admin`/`penilai` dapat CRUD data penawaran (`SUP-01`..`SUP-61`, `umkm_asal`, `barang`, `kode_supplier`, `keputusan_manual` opsional) serta mengimpor langsung dari `Lembar_Kunjungan_MultiUMKM_Rapih.xlsx` dalam 1 klik. |
| **KF-04** | **Input Penilaian Dinamis Berbasis Skala** | P0 | Form penilaian otomatis menampilkan dropdown skala 1–5 untuk seluruh kriteria aktif; tersimpan sebagai baris relasional di `penilaian` yang merujuk `skala_penilaian`. |
| **KF-05** | **Kalkulator SPK Weighted Product & Peringkat** | P0 | Menghitung bobot ternormalisasi ($+w_j$ untuk benefit, $-w_j$ untuk cost), vektor $S_i = \prod x_{ij}^{w_j}$, vektor $V_i = S_i / \sum S_k$ ($\sum V_i = 1$), peringkat, dan label kelas (`Utama`, `Cadangan`, `Skip`) yang cocok dengan perhitungan Excel & hitungan manual tulis tangan. |
| **KF-06** | **Pelatihan, Evaluasi 2 Model ML & Simulasi NIM** | P0 | Melatih & membandingkan **MLP Backpropagation** vs **Decision Tree** pada split `70:30` dan `80:20` (serta mode **Simulasi NIM** menggunakan `random_state` = 3 digit terakhir NIM dan split genap `70:30`/ganjil `80:20`). Menampilkan confusion matrix, accuracy, precision, recall, F1 per kelas, serta persentase kecocokan terhadap minimal 10 `keputusan_manual` narasumber. |
| **KF-07** | **Mode Pengguna (Prediksi Tanpa Input Bobot)** | P0 | Pengguna cukup memilih nilai skala 1–5 untuk tiap kriteria aktif tanpa melihat atau mengisi bobot; model ML aktif mengembalikan label prediksi (`Utama`/`Cadangan`/`Skip`) beserta probabilitas kelas. |
| **KF-08** | **Ekspor Laporan PDF & Excel** | P0 | `admin`/`pimpinan` dapat mengunduh laporan hasil peringkat SPK WP (lengkap dengan $S$, $V$, peringkat, label) dan ringkasan evaluasi ML dalam format `.pdf` dan `.xlsx`. |

---

## 4. Kebutuhan Non-Fungsional (4 Aspek Wajib)

| ID | Kategori | Target Terukur |
| :-: | :--- | :--- |
| **KNF-01** | **Keamanan** | Password di-hash `bcrypt`, JWT ber-expiry (mis. 8 jam), RBAC ditegakkan fail-closed di backend FastAPI, CORS dibatasi origin eksplisit, upload dibatasi $\le 5$ MB, ekspor tahan CSV/Excel formula injection, nama supplier disamarkan memakai kode (`SUP-xx`, `P-xx`). |
| **KNF-02** | **Kinerja** | Perhitungan WP untuk 60–200 data dan prediksi Mode Pengguna selesai dalam `< 1 detik`; pelatihan 2 model ML (4 kombinasi split) selesai `< 5 detik` di CPU lokal. |
| **KNF-03** | **Ketersediaan** | Dapat dijalankan penuh secara lokal/offline di laptop maupun diakses dari tablet melalui jaringan lokal (SQLite tanpa ketergantungan internet). |
| **KNF-04** | **Kemudahan Pakai** | Antarmuka *light mode* berbahasa Indonesia sederhana, ramah layar tablet & laptop, tombol tidak berlebihan, dan label keputusan dibedakan warna tegas kontras tinggi (*Utama* hijau, *Cadangan* amber, *Skip* merah). |

---

## 5. Kriteria & Skala Awal (Disinkronkan dari Excel Multi-UMKM)

| Kode | Kriteria | Jenis | Bobot Awal (`UM-01`) | Ringkasan Skala 1–5 (`skala_penilaian`) |
| :-: | :--- | :-: | :-: | :--- |
| `C1` | Harga Bahan / Barang | `cost` | 5 | 1 = Paling murah + bonus ... 5 = Mahal banget |
| `C2` | Minimal Beli | `cost` | 3 | 1 = Bebas / 1–2 pcs ... 5 = Harus borong (>20) |
| `C3` | Tempo / Sistem Bayar | `benefit` | 2 | 1 = Bayar di muka ... 5 = Tempo 1 bulan / fleksibel |
| `C4` | Kecepatan Kirim | `benefit` | 2 | 1 = >4 hari / telat ... 5 = Hari ini datang |
| `C5` | Kualitas, Retur & Expired | `benefit` | 5 | 1 = Tidak bisa tukar ... 5 = Cepat tanpa ribet & fresh |
| `C6` | Stok Tersedia | `benefit` | 4 | 1 = Sering kosong ... 5 = Selalu ready |

*(Nilai bobot akhir otomatis diperbarui saat bobot `UM-02` dan alasan/justifikasi diinput atau diimpor dari Excel.)*

---

## 6. Spesifikasi 6 Halaman Aplikasi (`frontend/`)
1. **`/login` & `/users`** *(Anggota 1)* — Login 3 role + tabel manajemen akun khusus `admin`.
2. **`/kriteria`** *(Anggota 2)* — Kelola kriteria, jenis (`cost`/`benefit`), bobot, justifikasi, dan modal/panel edit skala 1–5.
3. **`/supplier`** *(Anggota 4)* — Daftar 61 penawaran bahan baku, filter per UMKM/barang/label, form tambah/edit penilaian dinamis, edit kolom `keputusan_manual`, dan tombol **Import Excel (.xlsx)**.
4. **`/spk-wp`** *(Anggota 2 & 4)* — Ringkasan distribusi label, tombol **Hitung Ulang WP**, tabel Vektor $S$, $V$, Peringkat, Label, dan tombol **Unduh PDF / Excel**.
5. **`/evaluasi-ml`** *(Anggota 3)* — Tombol **Latih & Bandingkan 2 Model**, tabel perbandingan `MLP` vs `Decision Tree` pada `70:30` dan `80:20`, visualisasi Confusion Matrix, metrik per kelas (`precision`, `recall`, `F1`), tabel pembanding **10 Keputusan Manual**, pilihan **Set Model Aktif**, dan panel **Simulasi Individual NIM**.
6. **`/prediksi` (Mode Pengguna)** *(Anggota 3)* — Form bersih tanpa input bobot: pilih skala 1–5 per kriteria aktif $\rightarrow$ klik **Prediksi Kelayakan** $\rightarrow$ tampil kartu hasil besar (`Utama` / `Cadangan` / `Skip`) + probabilitas + model aktif yang dipakai.

---

## 7. Kriteria Lolos Tantangan Demo 10 Menit
- **Skenario 1 (Ubah 1 bobot):** Admin mengubah bobot 1 kriteria di `/kriteria` $\rightarrow$ klik **Hitung Ulang WP** di `/spk-wp` $\rightarrow$ klik **Latih Ulang Model** di `/evaluasi-ml` $\rightarrow$ uji prediksi di `/prediksi`. Target waktu: **< 2 menit**.
- **Skenario 2 (Tambah 1 kriteria baru):** Admin menambah kriteria `C7` beserta skala 1–5 di `/kriteria` $\rightarrow$ isi nilai `C7` pada data alternatif (dengan opsi pengisian cepat/bulk default nilai skala di UI atau impor ulang Excel) $\rightarrow$ klik **Hitung Ulang WP** $\rightarrow$ klik **Latih Ulang Model** $\rightarrow$ form `/prediksi` otomatis menampilkan dropdown `C7`. Target waktu: **< 6 menit**.

---

## 8. Di Luar Ruang Lingkup (*Out of Scope*)
- Tidak membangun fitur ERP (POS/kasir penjualan, manajemen stok keluar-masuk gudang, akuntansi/jurnal keuangan, penggajian karyawan).
- Tidak menyimpan data sensitif bisnis mentah (nama asli PT/sales, nomor rekening, atau harga modal rupiah) demi menjaga privasi UMKM.
- Tidak membuat data alternatif atau keputusan manual sintetis/dummy.
