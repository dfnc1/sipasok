# Alur Kerja Tim 4 Anggota, Git & Bukti Proses UAS

Dokumen ini mengikat seluruh persyaratan kolaborasi Git, personalisasi individual berbasis NIM, jurnal kerja harian, UAT, dan deklarasi penggunaan AI sesuai `Project-Sistem Informasi-new.pdf`.

---

## 1. Pembagian Tanggung Jawab 4 Anggota (Kode + Laporan)

| Anggota | Branch Git | Modul Kode (Wajib Atas Nama Sendiri) | Bagian Laporan Kelompok |
| :--- | :--- | :--- | :--- |
| **Anggota 1** | `feat/auth-db` | Skema DB 7 tabel 3NF (`models.py`), `core/security.py`, Login 3 role & CRUD User (`auth.py`, `/login`, `/users`) | Analisis kebutuhan (aktor, 8 fungsional, 4 non-fungsional), ERD 3NF + bukti normalisasi, keamanan |
| **Anggota 2** | `feat/spk-wp` | CRUD Kriteria/Skala/Bobot dinamis & Kalkulator WP (`spk.py`, `wp_service.py`, `/kriteria`, `/spk-wp`) | Diagram Konteks, DFD Level 1, Use Case Diagram, adaptasi `[A1]`, perhitungan manual WP kelompok |
| **Anggota 3** | `feat/ml-prediksi` | Pipeline 2 model ML (MLP & Decision Tree, 70:30 & 80:20, Simulasi NIM) & Mode Pengguna (`ml.py`, `ml_service.py`, `/evaluasi-ml`, `/prediksi`) | Adaptasi `[A3]`, `[A4]`, `[A6]`, tabel perbandingan 2 model, confusion matrix, evaluasi vs 10 manual, Refleksi #3 |
| **Anggota 4** | `feat/supplier-laporan` | CRUD Supplier & Penilaian dinamis, Import Excel 1-klik, Ekspor PDF/Excel (`alternatif.py`, `import_service.py`, `export_service.py`, `/supplier`) | Profil 2 UMKM makanan, pra-pemrosesan 61 data, editor akhir laporan 12–15 halaman, bukti kunjungan & lampiran AI |

*(Pertanyaan Refleksi #1 dan #2 didiskusikan bersama seluruh anggota.)*

---

## 2. Aturan Git & Strategi Commit 2 Minggu
Syarat PDF: **minimal 10 commit tersebar selama 2 minggu, atas nama masing-masing anggota**, dan tiap anggota punya **1 modul/fitur tercatat atas nama sendiri**.

1. **Setup Identitas Git Lokal (wajib di laptop masing-masing):**
   ```bash
   git config user.name "Nama Lengkap Anggota"
   git config user.email "email-github-anggota@example.com"
   ```
2. **Urutan Kerja:**
   - **Hari 1–2:** Anggota 1 menginisialisasi kerangka repo, `models.py`, `database.py`, `main.py`, dan `AppShell.tsx` lalu push ke `main`.
   - **Hari 3–12:** Semua anggota `git pull origin main`, membuat branch masing-masing (`feat/auth-db`, `feat/spk-wp`, `feat/ml-prediksi`, `feat/supplier-laporan`), dan melakukan minimal **3–4 commit bertahap di hari berbeda** (kerangka $\rightarrow$ logika/API $\rightarrow$ halaman UI $\rightarrow$ tes & perbaikan bug).
   - **Hari 12–13:** Merge via Pull Request ke `main`, jalankan integrasi penuh + simulasi **Demo 10 Menit**.
3. **Konvensi Pesan Commit:**
   - `feat(auth): tambah endpoint login JWT dan middleware RBAC 3 role`
   - `feat(spk): implementasi kalkulator WP dinamis vektor S dan V`
   - `feat(ml): tambah pipeline MLP vs DecisionTree split 70:30 dan 80:20`
   - `feat(supplier): tambah fitur import Excel Multi-UMKM dan ekspor PDF`

---

## 3. Kewajiban Individual per Anggota (Berbasis NIM — Lampiran Terpisah)
Notasi: `d1 d2 d3 d4` = 4 digit terakhir NIM, `K` = 2 digit terakhir NIM.

| No | Tugas Individual | Aturan | Bukti Wajib |
| :-: | :--- | :--- | :--- |
| 1 | **Perhitungan WP Manual** | Bobot $w = (d_1+1,\; d_2+1,\; d_3+1,\; d_4+1,\; (K \bmod 5)+1)$ pada **3 alternatif nyata** dari dataset kelompok (5 kriteria) | **Ditulis tangan di kertas, diberi tanggal, difoto/dipindai**, dan dicocokkan dengan hasil sistem (jelaskan jika ada selisih pembulatan) |
| 2 | **Split & `random_state` ML** | `random_state` = 3 digit terakhir NIM; `d4` genap $\rightarrow$ `70:30`, ganjil $\rightarrow$ `80:20` | Screenshot hasil tab **Simulasi NIM** di `/evaluasi-ml` + tabel metrik |
| 3 | **Fitur Individual di Git** | 1 modul tercatat atas nama sendiri di riwayat commit | Screenshot `git log` / grafik kontributor GitHub |
| 4 | **Skenario UAT** | Menulis dan menjalankan **2 skenario UAT berbeda** | Tabel skenario + hasil aktual + screenshot bukti dijalankan |

---

## 4. Template Bukti Proses (Diisi Sendiri oleh Tim, Bukan AI)

### A. Template Jurnal Kerja Harian Singkat (3–5 baris/hari)
| Tanggal | Anggota | Apa yang Dikerjakan | Kendala | Keputusan yang Diambil |
| :--- | :--- | :--- | :--- | :--- |
| `2026-12-xx` | *(isi sendiri)* | *(isi sendiri)* | *(isi sendiri)* | *(isi sendiri)* |

### B. Template Skenario UAT Individual (2 Skenario per Mahasiswa)
| ID UAT | Nama Penguji (NIM) | Skenario & Langkah Uji | Hasil Diharapkan | Hasil Aktual | Status |
| :-: | :--- | :--- | :--- | :--- | :-: |
| UAT-01 | *(isi sendiri)* | *(contoh: Login sebagai Penilai lalu coba buka menu Manajemen User)* | *(Sistem menolak akses / 403 Forbidden)* | *(isi setelah tes)* | `PASS/FAIL` |
| UAT-02 | *(isi sendiri)* | *(isi skenario ke-2 berbeda)* | *(isi sendiri)* | *(isi setelah tes)* | `PASS/FAIL` |

### C. Template Lampiran Deklarasi Penggunaan AI (Wajib PDF Hal. 3)
*(Boleh dipakai untuk: memahami konsep, mencari bug, memperbaiki bahasa/perancangan. Tidak boleh untuk: perhitungan manual, data, jurnal kerja, jawaban refleksi.)*

| Tanggal | Alat AI | Tujuan Pemakaian | Contoh Prompt Singkat |
| :--- | :--- | :--- | :--- |
| `2026-12-xx` | *(nama alat)* | *(mis. merapikan struktur PRD, cek bug rumus Excel, debugging FastAPI)* | *(ringkasan prompt asli)* |
