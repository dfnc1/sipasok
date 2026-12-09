# Skema Basis Data 3NF — SiPasok (7 Entitas)

Desain basis data memenuhi seluruh ketentuan `Project-Sistem Informasi-new.pdf` (poin 3):
- **7 entitas** (melebihi syarat minimal 6 entitas).
- **Dinormalisasi hingga 3NF murni**.
- **Tabel `skala_penilaian` dipisah dari tabel `penilaian`**.
- **Berbasis baris dinamis** pada `penilaian` sehingga menambah kriteria baru saat demo 10 menit tidak memerlukan perubahan struktur tabel (*ALTER TABLE*).
- Disinkronkan langsung dengan struktur data 2 UMKM makanan di `../Lembar_Kunjungan_MultiUMKM_Rapih.xlsx`.

---

## 1. Spesifikasi 7 Entitas & Kolom

### 1.1 `users` (Akun & Peran RBAC)
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id_user` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | ID pengguna |
| `username` | `VARCHAR(50)` | `NOT NULL, UNIQUE` | Nama login unik |
| `password_hash` | `VARCHAR(255)` | `NOT NULL` | Hash `bcrypt` (bukan plaintext) |
| `nama_lengkap` | `VARCHAR(100)` | `NOT NULL` | Nama tampilan pengguna |
| `role` | `VARCHAR(20)` | `NOT NULL, CHECK (role IN ('admin','penilai','pimpinan'))` | Peran akses |
| `created_at` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | Waktu pembuatan |

### 1.2 `kriteria` (Master Kriteria & Bobot Dinamis)
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id_kriteria` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | ID kriteria |
| `kode_kriteria` | `VARCHAR(10)` | `NOT NULL, UNIQUE` | Mis. `C1`, `C2`, ..., `C6`, `C7` |
| `nama_kriteria` | `VARCHAR(100)` | `NOT NULL` | Mis. `Harga Bahan / Barang` |
| `jenis` | `VARCHAR(10)` | `NOT NULL, CHECK (jenis IN ('benefit','cost'))` | Arah penilaian WP |
| `bobot` | `FLOAT` | `NOT NULL, CHECK (bobot > 0)` | Bobot gabungan narasumber (1–5) |
| `justifikasi` | `TEXT` | `NULL` | Alasan kepentingan dari narasumber UMKM |
| `is_active` | `BOOLEAN` | `NOT NULL, DEFAULT 1` | Penanda kriteria aktif dihitung WP & ML |

### 1.3 `skala_penilaian` *(Terpisah dari `penilaian` — 3NF)*
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id_skala` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | ID skala |
| `id_kriteria` | `INTEGER` | `NOT NULL, FK -> kriteria(id_kriteria) ON DELETE CASCADE` | Pemilik skala |
| `nilai_skala` | `INTEGER` | `NOT NULL, CHECK (nilai_skala BETWEEN 1 AND 5)` | Angka skor 1–5 |
| `keterangan` | `VARCHAR(150)` | `NOT NULL` | Arti nilai (mis. `Paling murah + bonus`) |
| — | — | `UNIQUE (id_kriteria, nilai_skala)` | Tidak boleh ada nilai ganda per kriteria |

### 1.4 `alternatif` (Data Penawaran Supplier Bahan Baku Multi-UMKM)
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id_alternatif` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | ID alternatif |
| `kode_tawaran` | `VARCHAR(20)` | `NOT NULL, UNIQUE` | Kode unik dari Excel: `SUP-01` s.d. `SUP-61` |
| `umkm_asal` | `VARCHAR(30)` | `NULL` | Kode/nama asal UMKM (`UM-01`, `UM-02`, dst.) |
| `barang` | `VARCHAR(100)` | `NOT NULL` | Bahan baku makanan (`ayam`, `cabe`, `minyak`, dst.) |
| `kode_supplier` | `VARCHAR(20)` | `NULL` | Kode samaran pemasok (`P-01` s.d. `P-61`) demi privasi |
| `catatan` | `TEXT` | `NULL` | Catatan lapangan opsional |
| `keputusan_manual` | `VARCHAR(20)` | `NULL, CHECK (keputusan_manual IN ('Utama','Cadangan','Skip'))` | Keputusan manual narasumber (wajib $\ge 10$ baris untuk evaluasi poin 7) |
| `created_at` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | Waktu input |

### 1.5 `penilaian` *(Relasi Dinamis — Zero Transitive Dependency)*
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id_penilaian` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | ID baris penilaian |
| `id_alternatif` | `INTEGER` | `NOT NULL, FK -> alternatif(id_alternatif) ON DELETE CASCADE` | Alternatif yang dinilai |
| `id_skala` | `INTEGER` | `NOT NULL, FK -> skala_penilaian(id_skala) ON DELETE RESTRICT` | Merujuk langsung ke skala 1–5 (tidak menduplikasi `id_kriteria`/`nilai_skala`) |
| `id_penilai` | `INTEGER` | `NOT NULL, FK -> users(id_user) ON DELETE RESTRICT` | Pengguna yang menginput nilai |
| `tanggal_nilai` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | Waktu pencatatan |

*(Catatan integritas bisnis: layanan backend memastikan setiap `id_alternatif` hanya memiliki tepat satu baris `penilaian` untuk setiap `id_kriteria` yang diperoleh melalui `skala_penilaian.id_kriteria`—apabila di-upsert, baris lama untuk kriteria yang sama diperbarui.)*

### 1.6 `hasil_wp` (Hasil Perhitungan Weighted Product)
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id_hasil` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | ID hasil |
| `id_alternatif` | `INTEGER` | `NOT NULL, UNIQUE, FK -> alternatif(id_alternatif) ON DELETE CASCADE` | Alternatif terkait (hasil terbaru) |
| `vektor_s` | `FLOAT` | `NOT NULL` | Nilai vektor $S_i$ |
| `vektor_v` | `FLOAT` | `NOT NULL` | Nilai vektor preferensi $V_i$ |
| `peringkat` | `INTEGER` | `NOT NULL` | Peringkat (1 = terbaik) |
| `label_spk` | `VARCHAR(20)` | `NOT NULL, CHECK (label_spk IN ('Utama','Cadangan','Skip'))` | Label kelas target untuk pelatihan ML |
| `hitung_at` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | Waktu hitung terakhir |

### 1.7 `evaluasi_model_ml` (Riwayat Pelatihan & Perbandingan 2 Model)
| Kolom | Tipe | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id_evaluasi` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | ID eksperimen evaluasi |
| `nama_model` | `VARCHAR(50)` | `NOT NULL` | `MLP_Backprop` atau `DecisionTree` |
| `split_ratio` | `VARCHAR(10)` | `NOT NULL` | `70:30` atau `80:20` |
| `random_state` | `INTEGER` | `NOT NULL` | Seed pelatihan (default `42` atau 3 digit NIM) |
| `akurasi` | `FLOAT` | `NOT NULL` | Akurasi data uji |
| `precision_macro` | `FLOAT` | `NOT NULL` | Macro precision |
| `recall_macro` | `FLOAT` | `NOT NULL` | Macro recall |
| `f1_macro` | `FLOAT` | `NOT NULL` | Macro F1-score |
| `per_class_metrics_json` | `TEXT` | `NOT NULL` | JSON precision, recall, F1, support per kelas (`Utama`, `Cadangan`, `Skip`) |
| `confusion_matrix_json` | `TEXT` | `NOT NULL` | JSON matriks kebingungan 3×3 beserta urutan labelnya |
| `akurasi_vs_manual` | `FLOAT` | `NULL` | Persentase kecocokan prediksi terhadap baris `keputusan_manual` |
| `manual_count` | `INTEGER` | `NOT NULL, DEFAULT 0` | Jumlah data manual yang dibandingkan |
| `feature_codes_json` | `TEXT` | `NOT NULL` | JSON urutan kode kriteria saat dilatih (mis. `["C1","C2","C3","C4","C5","C6"]`) |
| `is_active_model` | `BOOLEAN` | `NOT NULL, DEFAULT 0` | Menandai 1 model aktif yang dipakai oleh Mode Pengguna |
| `trained_by` | `INTEGER` | `NOT NULL, FK -> users(id_user) ON DELETE RESTRICT` | Admin yang menjalankan pelatihan |
| `trained_at` | `DATETIME` | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | Waktu pelatihan |

---

## 2. Ringkasan Bukti Normalisasi (1NF $\rightarrow$ 2NF $\rightarrow$ 3NF)
1. **UNF $\rightarrow$ 1NF:** Kolom berulang `C1_Harga`, `C2_MinBeli`, ..., `C6_Stok` pada spreadsheet wawancara dipecah menjadi baris atomik di `penilaian` dan setiap tabel diberi kunci utama tunggal.
2. **1NF $\rightarrow$ 2NF:** Atribut deskriptif penawaran (`barang`, `umkm_asal`, `kode_supplier`, `keputusan_manual`) dipisah ke `alternatif`; definisi kriteria ke `kriteria`; identitas pengguna ke `users`.
3. **2NF $\rightarrow$ 3NF:** Seluruh ketergantungan transitif dihilangkan—arti dan angka skala dipisah ke `skala_penilaian`, sehingga `penilaian` hanya menyimpan `id_skala` tanpa menduplikasi nilai maupun keterangan skala. Hasil hitung WP dipisah ke `hasil_wp` dan metrik evaluasi ML dipisah ke `evaluasi_model_ml`.
