# SiPasok

**Sistem Pendukung Keputusan Weighted Product & Prediksi Kelayakan Supplier Bahan Baku UMKM Makanan**

SiPasok adalah aplikasi web UAS Berbasis Project Mata Kuliah **Sistem Informasi** yang menerapkan alur dua tahap:
1. **SPK Weighted Product (WP)** (adaptasi `[A1]`) untuk menilai dan memeringkat penawaran supplier bahan baku UMKM makanan berdasarkan 6 kriteria dinamis (`C1`–`C6`) dengan bobot narasumber.
2. **Sistem Prediksi Klasifikasi (Machine Learning)** (adaptasi alur SASSD `[A3]`, `[A4]`, `[A6]`) yang melatih dan membandingkan **Backpropagation (MLP)** vs **Decision Tree** (split `70:30` dan `80:20`) dari data berlabel SPK, sehingga pengguna akhir cukup mengisi nilai kriteria pada **Mode Pengguna** tanpa mengatur bobot.

---

## Tech Stack
- **Frontend (`frontend/`):** Next.js (App Router, TypeScript, Tailwind CSS)
- **Backend (`backend/`):** Python FastAPI, SQLAlchemy, Pydantic, PyJWT + bcrypt, `scikit-learn`, `pandas`, `openpyxl`, `reportlab`
- **Database:** SQLite lokal (7 entitas 3NF, mudah dipindah ke MySQL via `DATABASE_URL`)

## Daftar Dokumen Fondasi
- [PRD.md](./PRD.md) — Spesifikasi produk, aktor, 8 kebutuhan fungsional, 4 non-fungsional, kriteria, dan target Demo 10 Menit.
- [AGENTS.md](./AGENTS.md) — Aturan kerja coding agent & tim (integrasi skill UI, keamanan, anti-bloat, dan integritas akademik).
- [DESIGN.md](./DESIGN.md) — Arah desain visual SiPasok (identitas, palet warna, tipografi, komponen).
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Arsitektur monorepo `Next.js + FastAPI` dan pembagian 4 modul anti-konflik Git.
- [docs/DATABASE_3NF.md](./docs/DATABASE_3NF.md) — Skema 7 tabel 3NF dinamis (tabel skala dipisah dari penilaian) dan bukti normalisasi.
- [docs/API_CONTRACT.md](./docs/API_CONTRACT.md) — Kontrak endpoint REST API per modul anggota beserta aturan RBAC.
- [docs/SECURITY.md](./docs/SECURITY.md) — Kontrol keamanan fail-closed (OWASP / SSDF), proteksi upload/ekspor, dan privasi data UMKM.
- [docs/TEAM_WORKFLOW.md](./docs/TEAM_WORKFLOW.md) — Pembagian 4 anggota, aturan branch & commit 2 minggu, tugas individual NIM, template jurnal & UAT.

## Pembagian 4 Anggota (1 Repo, 4 Modul)
| Anggota | Branch Git | Wilayah Backend (`backend/app/`) | Wilayah Frontend (`frontend/src/app/`) |
| :--- | :--- | :--- | :--- |
| **Anggota 1** | `feat/auth-db` | `database.py`, `models.py`, `core/security.py`, `routers/auth.py` | `login/`, `users/` |
| **Anggota 2** | `feat/spk-wp` | `routers/spk.py`, `services/wp_service.py` | `kriteria/`, `spk-wp/` |
| **Anggota 3** | `feat/ml-prediksi` | `routers/ml.py`, `services/ml_service.py` | `evaluasi-ml/`, `prediksi/` |
| **Anggota 4** | `feat/supplier-laporan` | `routers/alternatif.py`, `services/import_service.py`, `services/export_service.py` | `supplier/` (+ ekspor PDF/Excel) |

## Aturan Cepat Sebelum Ngoding
1. Salin `.env.example` menjadi `.env` dan isi `JWT_SECRET_KEY` acak minimal 32 karakter (jangan pernah commit `.env`).
2. Pastikan `git config user.name` dan `user.email` memakai akun pribadi masing-masing anggota agar riwayat minimal 10 commit selama 2 minggu tercatat jelas per orang.
3. Jangan pernah meng-hardcode 6 kriteria di kode maupun UI—semua form, kalkulator WP, dan pipeline ML wajib membaca kriteria aktif dari database agar siap menghadapi tantangan **ubah 1 bobot / tambah 1 kriteria dalam 10 menit saat demo**.
