# Alur Kerja Tim 4 Anggota, Git & Bukti Proses UAS

Dokumen ini mengikat seluruh persyaratan kolaborasi Git, personalisasi individual berbasis NIM, jurnal kerja harian, UAT, dan deklarasi penggunaan AI sesuai `Project-Sistem Informasi-new.pdf`.

---

## 1. Pembagian Tanggung Jawab 4 Anggota (2 Backend Python + 2 Frontend Next.js)

| Peran / Anggota | Fokus Bahasa | Modul Kode (Wajib Atas Nama Sendiri di Git) | Bagian Laporan Kelompok |
| :--- | :---: | :--- | :--- |
| **Anggota 1 (BE 1 — Inti SPK & ML)** | Python | Fondasi `backend/` + 7 tabel 3NF (`models.py`, `core/*`), Engine SPK WP dinamis (`spk.py`, `wp_service.py`), Pipeline ML & Colab (`ml.py`, `ml_service.py`) | Arsitektur sistem, ERD 3NF + bukti normalisasi, adaptasi `[A1][A3][A4][A6]`, evaluasi ML & Refleksi #3 |
| **Anggota 2 (BE 2 — Auth, Supplier & Ekspor)** | Python | Login JWT & RBAC 3 role (`auth.py`), CRUD 61 Supplier + Import Excel & Ekspor PDF/Excel (`alternatif.py`, `import_service.py`, `export_service.py`), tes keamanan | Analisis kebutuhan (aktor, 8 fungsional, 4 non-fungsional), keamanan RBAC, pra-pemrosesan 61 data |
| **Anggota 3 (FE 1 — Operasional)** | Next.js | Fondasi `frontend/` (`AppShell`, `lib/api.ts`, `auth-context.tsx`), halaman `/login`, `/users`, `/supplier`, integrasi tombol ekspor & polesan responsif | Use Case Diagram, profil 2 UMKM makanan & bukti kunjungan, editor akhir laporan 12–15 halaman & lampiran AI |
| **Anggota 4 (FE 2 — SPK & Prediksi)** | Next.js | Halaman `/kriteria`, `/spk-wp`, `/evaluasi-ml` (perbandingan 2 model & Simulasi NIM), `/prediksi` (**Mode Pengguna**) | Diagram Konteks, DFD Level 1, dokumentasi skenario demo 10 menit & kompilasi UAT |

*(Pertanyaan Refleksi #1 dan #2 didiskusikan bersama seluruh anggota.)*

---

## 2. Antrean 16 Commit Bergantian (2 Minggu — 4 Commit per Anggota)
Syarat PDF: **minimal 10 commit tersebar selama 2 minggu, atas nama masing-masing anggota**, dan tiap anggota punya **1 modul/fitur tercatat atas nama sendiri**.

1. **Setup Identitas Git Lokal (wajib di laptop masing-masing sebelum commit):**
   ```bash
   git config user.name "Nama Lengkap Anggota"
   git config user.email "email-github-anggota@example.com"
   ```
2. **Alur Bergantian (Anti Bentrok):**
   ```bash
   git pull origin main
   # kerjakan file sesuai nomor commit giliran
   git add .
   git commit -m "<salin pesan commit di tabel>"
   git push origin main
   ```
3. **Jadwal 16 Commit Berurutan:**

| No | Hari | Giliran | Lingkup File / Fitur | Pesan Commit |
| :-: | :-: | :--- | :--- | :--- |
| **#1** | H1 | Anggota 1 (BE 1) | Struktur repo, dokumentasi, `.env.example`, `.gitignore` | `chore: initialize SiPasok project structure, docs, and gitignore` |
| **#2** | H1 | Anggota 1 (BE 1) | Fondasi `backend/`: `requirements.txt`, `app/core/*`, `database.py`, `models.py` (7 tabel 3NF), `main.py` + 4 router stub, tes fondasi | `feat(backend): setup FastAPI core, security config, and 3NF database models` |
| **#3** | H2 | Anggota 3 (FE 1) | Fondasi `frontend/`: Next.js + Tailwind + token `DESIGN.md`, `lib/api.ts`, `auth-context.tsx`, `components/AppShell.tsx` | `feat(frontend): initialize Next.js layout, design tokens, and API client` |
| **#4** | H3 | Anggota 2 (BE 2) | Auth & RBAC 3 role: `schemas/auth.py`, `routers/auth.py`, seed admin awal | `feat(auth): implement JWT login, 3-role RBAC, and user management API` |
| **#5** | H4 | Anggota 3 (FE 1) | Halaman `/login` & `/users` | `feat(ui-auth): add login page and admin user management view` |
| **#6** | H5 | Anggota 1 (BE 1) | SPK WP dinamis: `schemas/spk.py`, `routers/spk.py`, `services/wp_service.py`, `tests/test_wp_engine.py` | `feat(spk): implement dynamic criteria CRUD and Weighted Product calculator` |
| **#7** | H6 | Anggota 4 (FE 2) | Halaman `/kriteria` (CRUD kriteria, skala 1–5, cost/benefit, bobot & justifikasi) | `feat(ui-kriteria): build dynamic criteria and rating scale management page` |
| **#8** | H7 | Anggota 2 (BE 2) | Data Supplier & Import Excel: `schemas/alternatif.py`, `routers/alternatif.py`, `services/import_service.py` | `feat(supplier): add supplier CRUD, dynamic ratings, and Excel importer` |
| **#9** | H8 | Anggota 3 (FE 1) | Halaman `/supplier` (tabel 61 alternatif, penilaian dinamis, import Excel 1-klik) | `feat(ui-supplier): build supplier table, dynamic scoring form, and Excel import` |
| **#10** | H9 | Anggota 4 (FE 2) | Halaman `/spk-wp` (ranking, vektor S & V, filter kategori, tombol hitung ulang) | `feat(ui-spk): add Weighted Product ranking dashboard and recalculation trigger` |
| **#11** | H10 | Anggota 2 (BE 2) | Ekspor laporan: `services/export_service.py` + endpoint PDF & Excel | `feat(export): add PDF and Excel SPK report exporter with formula sanitization` |
| **#12** | H11 | Anggota 1 (BE 1) | ML & Colab (setelah data + 10 manual lengkap): `notebooks/`, `schemas/ml.py`, `services/ml_service.py`, `routers/ml.py`, `tests/test_ml_pipeline.py` | `feat(ml): add MLP vs Decision Tree pipeline, NIM simulation, and user-mode API` |
| **#13** | H12 | Anggota 4 (FE 2) | Halaman `/evaluasi-ml` (tabel 2 model, confusion matrix, evaluasi vs 10 manual, Simulasi NIM) | `feat(ui-ml): add ML model comparison, confusion matrix, and NIM simulator page` |
| **#14** | H12 | Anggota 4 (FE 2) | Halaman `/prediksi` (**Mode Pengguna** tanpa input bobot) | `feat(ui-prediksi): build user-mode supplier prediction page without weight input` |
| **#15** | H13 | Anggota 2 (BE 2) | Tes keamanan & data: `tests/test_auth_rbac.py`, `tests/test_import_export.py` | `test(backend): add RBAC authorization and import-export security tests` |
| **#16** | H14 | Anggota 3 (FE 1) | Integrasi tombol ekspor PDF/Excel di `/spk-wp`, cek responsif & polesan Demo 10 Menit | `chore(ui): wire PDF/Excel export actions and polish responsive layout for demo` |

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
