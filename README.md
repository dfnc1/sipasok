# SiPasok

**Sistem Pendukung Keputusan Weighted Product & Prediksi Kelayakan Supplier Bahan Baku UMKM Makanan**

SiPasok adalah aplikasi web UAS Berbasis Project Mata Kuliah **Sistem Informasi** yang menerapkan alur dua tahap:
1. **SPK Weighted Product (WP)** (adaptasi `[A1]`) untuk menilai dan memeringkat penawaran supplier bahan baku UMKM makanan berdasarkan 6 kriteria dinamis (`C1`–`C6`) dengan bobot narasumber.
2. **Sistem Prediksi Klasifikasi (Machine Learning)** (adaptasi alur SASSD `[A3]`, `[A4]`, `[A6]`) yang melatih dan membandingkan **Backpropagation (MLP)** vs **Decision Tree** (split `70:30` dan `80:20`) dari data berlabel SPK, sehingga pengguna akhir cukup mengisi nilai kriteria pada **Mode Pengguna** tanpa mengatur bobot.

---

## Fitur Utama
- **SPK Weighted Product dinamis:** kriteria, bobot, dan skala `1`–`5` dibaca dari database; mengubah bobot atau menambah kriteria langsung tercermin saat hitung ulang WP tanpa mengubah kode.
- **Manajemen supplier:** CRUD alternatif/supplier, isi nilai massal (bulk default), dan impor Excel `.xlsx` (sheet `Data_Tawaran` + opsional `Skala_Kriteria`).
- **Laporan PDF & Excel:** unduh hasil perangkingan WP dalam format PDF dan Excel.
- **Evaluasi ML:** latih dan bandingkan `MLP_Backprop` vs `DecisionTree` pada split `70:30` dan `80:20` (akurasi, presisi, recall, F1, confusion matrix), lalu pilih model aktif.
- **Simulasi NIM:** eksperimen ML dengan `random_state` dan split berbasis 4 digit terakhir NIM tanpa mengubah model aktif.
- **Mode Pengguna (Prediksi):** prediksi kelas kelayakan supplier (`Utama` / `Cadangan` / `Skip`) beserta probabilitasnya tanpa perlu memasukkan bobot.
- **RBAC & keamanan:** 3 peran (`admin`, `penilai`, `pimpinan`), JWT + bcrypt, validasi unggahan, dan konfigurasi fail-closed.

---

## Tech Stack
- **Frontend (`frontend/`):** Next.js (App Router, TypeScript, Tailwind CSS)
- **Backend (`backend/`):** Python FastAPI, SQLAlchemy, Pydantic, PyJWT + bcrypt, `scikit-learn`, `pandas`, `openpyxl`, `reportlab`
- **Database:** SQLite lokal (7 entitas 3NF, mudah dipindah ke MySQL via `DATABASE_URL`)

## Cara Menjalankan Aplikasi (Setup Lokal)

Panduan untuk mencoba SiPasok dari nol (hasil `git clone` bersih) di komputer lokal. Butuh 2 terminal: satu untuk backend FastAPI, satu untuk frontend Next.js.

### Prasyarat
- **Python 3.10+** (disarankan 3.11/3.12) dan `pip`
- **Node.js 20+** dan `npm`
- **Git**

### 1. Clone Repository
```bash
git clone https://github.com/dfnc1/sipasok.git
cd sipasok
```

### 2. Setup Backend (FastAPI)
```bash
cd backend

# Buat & aktifkan virtual environment
python3 -m venv .venv
source .venv/bin/activate        # Windows PowerShell: .venv\Scripts\Activate.ps1

# Install dependensi
pip install -r requirements.txt

# Salin konfigurasi environment
cp ../.env.example .env
```

Buka `backend/.env`, lalu isi minimal dua hal berikut:

```dotenv
JWT_SECRET_KEY=<string acak minimal 32 karakter>
SEED_ADMIN_USERNAME=admin
SEED_ADMIN_PASSWORD=<password admin minimal 8 karakter>
```

Buat `JWT_SECRET_KEY` acak dengan:
```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Nilai default lain sudah cocok untuk lokal: `DATABASE_URL=sqlite:///./data/sipasok.db`, `ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000`, `MODEL_ARTIFACT_DIR=./data/models`.

```bash
# Buat akun admin pertama (hanya sekali, saat database masih kosong)
python -m app.services.seed_service

# Jalankan backend
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Cek backend aktif:
- Health check: `http://127.0.0.1:8000/api/health`
- Dokumentasi Swagger: `http://127.0.0.1:8000/docs`

> Jalankan `uvicorn` dan `seed_service` selalu dari folder `backend/` agar path SQLite `./data/sipasok.db` dan folder model `./data/models` mengarah ke tempat yang benar.

### 3. Setup Frontend (Next.js)
Buka **terminal baru** (backend tetap berjalan):

```bash
cd sipasok/frontend

# Opsional, nilai default API sudah http://127.0.0.1:8000
echo "NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000" > .env.local

npm install
npm run dev
```

Buka `http://localhost:3000` di browser.

### 4. Isi Data Awal Setelah Login Pertama
Database baru dari repo masih kosong (hanya berisi akun admin hasil seed). Urutan inisialisasi lewat UI:

1. **Login (`/login`)** memakai `SEED_ADMIN_USERNAME` dan `SEED_ADMIN_PASSWORD`.
2. **Manajemen User (`/users`):** buat minimal satu akun `penilai` dan satu akun `pimpinan`.
3. **Kriteria (`/kriteria`):** tambahkan kriteria penilaian (misalnya `C1`–`C6`), jenis `cost`/`benefit`, bobot, dan skala nilai `1`–`5`. Seluruh form, kalkulator WP, dan pipeline ML membaca kriteria aktif dari database (dinamis, tidak di-hardcode).
4. **Supplier (`/supplier`):** tambahkan supplier manual atau unggah file Excel `.xlsx`. Format impor:
   - Sheet `Data_Tawaran`: header di baris ke-5 berisi `Kode Tawaran`, `UMKM Asal`, `Nama Barang`, `Kode Supplier`, kolom kriteria `C1`..`Cn`, `Keputusan Manual` (`Utama`/`Cadangan`/`Skip`), dan `Catatan`; data mulai baris ke-6.
   - Sheet opsional `Skala_Kriteria`: definisi nama/jenis/skala tiap kriteria dan bobot rata-rata.
   - Tersedia juga aksi *Isi Nilai Massal (Bulk Default)* untuk mengisi skor seragam pada banyak supplier sekaligus.
5. **SPK Weighted Product (`/spk-wp`):** klik **Hitung WP** untuk memeringkat supplier (`Utama` / `Cadangan` / `Skip`), lalu unduh hasilnya sebagai PDF/Excel.
6. **Evaluasi ML (`/evaluasi-ml`):** klik **Latih Model** untuk melatih dan membandingkan `MLP_Backprop` vs `DecisionTree` (split `70:30` dan `80:20`). Model aktif tersimpan di `backend/data/models/*.joblib` dan dipakai halaman **Prediksi (`/prediksi`)**.

*(Database contoh berisi 61 supplier dan model terlatih dari tim tidak ikut di-commit karena memuat data responden. Tanpa file itu, aplikasi tetap berjalan penuh dengan data yang diinput sendiri lewat UI atau Excel.)*

### 5. Menjalankan Tes (Opsional)
```bash
# Backend (dari folder backend/, virtual environment aktif)
pytest -v

# Frontend (dari folder frontend/)
npx tsc --noEmit
```

### 6. Troubleshooting Singkat
- **Backend gagal start (`JWT_SECRET_KEY wajib diisi minimal 32 karakter`):** isi `JWT_SECRET_KEY` di `backend/.env` dengan string acak minimal 32 karakter.
- **Frontend error CORS / gagal memanggil API:** pastikan backend aktif di `http://127.0.0.1:8000`, frontend di `http://localhost:3000`, dan `ALLOWED_ORIGINS` memuat kedua origin tersebut.
- **Port sudah dipakai:** ganti port backend (`--port 8000`) lalu sesuaikan `NEXT_PUBLIC_API_BASE_URL` dan `ALLOWED_ORIGINS`, atau jalankan frontend di port lain (`npm run dev -- -p 3001`) dan tambahkan `http://localhost:3001` ke `ALLOWED_ORIGINS`.
- **Reset data lokal:** hentikan backend, hapus `backend/data/sipasok.db` dan file `backend/data/models/*.joblib` (sisakan `.gitkeep`), lalu ulangi `python -m app.services.seed_service`.

---

## Peran Pengguna & Hak Akses

| Peran | Halaman yang Dapat Diakses | Aksi Utama |
| :--- | :--- | :--- |
| **admin** | Semua halaman (`/users`, `/kriteria`, `/supplier`, `/spk-wp`, `/evaluasi-ml`, `/prediksi`) | Kelola user, tambah/ubah/hapus kriteria & bobot/skala, kelola supplier, isi nilai massal, impor Excel, hitung WP, latih & pilih model ML, ekspor laporan, prediksi |
| **penilai** | `/kriteria`, `/supplier`, `/spk-wp`, `/prediksi` | Tambah/ubah/hapus supplier, impor Excel, hitung WP, prediksi; kriteria hanya dapat dilihat |
| **pimpinan** | `/kriteria`, `/supplier`, `/spk-wp`, `/evaluasi-ml`, `/prediksi` | Lihat data & hasil evaluasi ML, unduh laporan PDF/Excel, prediksi; tanpa aksi ubah data |

> Pembatasan akses ditegakkan di sisi server (RBAC pada endpoint FastAPI), bukan hanya disembunyikan di antarmuka.

---

## Alur Uji Cepat (Skenario Demo)

Setelah data kriteria dan supplier terisi (lihat langkah 4 di atas), alur berikut bisa dipakai untuk mencoba fitur inti:

1. **Hitung WP:** login sebagai `admin` atau `penilai`, buka `/spk-wp`, klik **Hitung Ulang WP**, lalu coba **Unduh Excel** dan **Unduh PDF** sebagai `admin`/`pimpinan`.
2. **Ubah bobot dinamis:** di `/kriteria`, ubah bobot salah satu kriteria, lalu kembali ke `/spk-wp` dan klik **Hitung Ulang WP**. Nilai vektor `V` dan peringkat ikut berubah.
3. **Tambah kriteria dinamis:** tambahkan kriteria baru di `/kriteria`, isi nilainya untuk semua supplier lewat **Isi Nilai Massal** di `/supplier`, lalu klik **Latih Model** di `/evaluasi-ml`. Pipeline ML otomatis memakai jumlah kriteria aktif.
4. **Evaluasi ML:** di `/evaluasi-ml`, latih model lalu bandingkan `MLP_Backprop` vs `DecisionTree` (`70:30` dan `80:20`) serta pilih model aktif.
5. **Simulasi NIM:** jalankan simulasi dengan 4 digit NIM sebagai `random_state` dan pilihan split; model aktif tidak berubah.
6. **Mode Pengguna:** buka `/prediksi`, isi nilai kriteria supplier tanpa bobot, lalu lihat kelas prediksi (`Utama`/`Cadangan`/`Skip`) dan probabilitasnya.
7. **Uji RBAC:** login sebagai `penilai` atau `pimpinan` untuk memastikan menu dan aksi yang tidak diizinkan tidak tersedia/ditolak backend.

---

## Struktur Proyek

```text
sipasok/
├── backend/
│   ├── app/
│   │   ├── core/          # konfigurasi env, JWT/bcrypt, logging keamanan
│   │   ├── routers/       # endpoint REST API (auth, spk, alternatif, ml)
│   │   ├── schemas/       # skema validasi Pydantic
│   │   ├── services/      # logika WP, impor/ekspor, ML, seed admin
│   │   ├── database.py    # koneksi & inisialisasi SQLite
│   │   ├── models.py      # 7 entitas 3NF SQLAlchemy
│   │   └── main.py        # aplikasi FastAPI & middleware keamanan
│   ├── data/              # database lokal & artefak model (tidak di-commit)
│   ├── tests/             # tes pytest (core, RBAC, WP, impor/ekspor, ML)
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── app/           # halaman Next.js (login, users, kriteria, supplier, spk-wp, evaluasi-ml, prediksi)
│       ├── components/    # AppShell, modal/dialog, badge
│       └── lib/           # API client, auth context, utilitas
├── notebooks/             # notebook eksperimen ML
├── docs/                  # arsitektur, 3NF, kontrak API, keamanan, alur tim
└── .env.example
```

Dokumentasi interaktif seluruh endpoint tersedia di Swagger `http://127.0.0.1:8000/docs` saat backend berjalan; kontrak lengkapnya ada di [docs/API_CONTRACT.md](./docs/API_CONTRACT.md).

---

## Daftar Dokumen Fondasi
- [PRD.md](./PRD.md) — Spesifikasi produk, aktor, 8 kebutuhan fungsional, 4 non-fungsional, kriteria, dan target Demo 10 Menit.
- [AGENTS.md](./AGENTS.md) — Aturan kerja coding agent & tim (integrasi skill UI, keamanan, anti-bloat, dan integritas akademik).
- [DESIGN.md](./DESIGN.md) — Arah desain visual SiPasok (identitas, palet warna, tipografi, komponen).
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Arsitektur monorepo `Next.js + FastAPI` dan pembagian 4 modul anti-konflik Git.
- [docs/DATABASE_3NF.md](./docs/DATABASE_3NF.md) — Skema 7 tabel 3NF dinamis (tabel skala dipisah dari penilaian) dan bukti normalisasi.
- [docs/API_CONTRACT.md](./docs/API_CONTRACT.md) — Kontrak endpoint REST API per modul anggota beserta aturan RBAC.
- [docs/SECURITY.md](./docs/SECURITY.md) — Kontrol keamanan fail-closed (OWASP / SSDF), proteksi upload/ekspor, dan privasi data UMKM.
- [docs/TEAM_WORKFLOW.md](./docs/TEAM_WORKFLOW.md) — Pembagian 4 anggota, aturan commit 2 minggu, tugas individual NIM, template jurnal & UAT.

## Pembagian 4 Anggota (1 Repo, 4 Modul)
| Anggota | Wilayah Backend (`backend/app/`) | Wilayah Frontend (`frontend/src/app/`) |
| :--- | :--- | :--- |
| **Anggota 1** | `database.py`, `models.py`, `core/security.py`, `routers/auth.py` | `login/`, `users/` |
| **Anggota 2** | `routers/spk.py`, `services/wp_service.py` | `kriteria/`, `spk-wp/` |
| **Anggota 3** | `routers/ml.py`, `services/ml_service.py` | `evaluasi-ml/`, `prediksi/` |
| **Anggota 4** | `routers/alternatif.py`, `services/import_service.py`, `services/export_service.py` | `supplier/` (+ ekspor PDF/Excel) |

## Aturan Cepat Sebelum Ngoding
1. Salin `.env.example` menjadi `.env` dan isi `JWT_SECRET_KEY` acak minimal 32 karakter (jangan pernah commit `.env`).
2. Pastikan `git config user.name` dan `user.email` memakai akun pribadi masing-masing anggota agar riwayat minimal 10 commit selama 2 minggu tercatat jelas per orang.
3. Jangan pernah meng-hardcode 6 kriteria di kode maupun UI—semua form, kalkulator WP, dan pipeline ML wajib membaca kriteria aktif dari database agar siap menghadapi tantangan **ubah 1 bobot / tambah 1 kriteria dalam 10 menit saat demo**.
