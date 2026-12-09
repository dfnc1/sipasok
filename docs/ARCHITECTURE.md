# Arsitektur Sistem — SiPasok (`Next.js + FastAPI`)

Dokumen ini menjelaskan arsitektur teknis **SiPasok** yang dirancang agar **simpel, modular untuk 4 anggota (minim konflik Git), aman, dan siap menghadapi tantangan demo 10 menit**.

---

## 1. Gambaran Umum Arsitektur

```text
+-----------------------------------+          HTTP / JSON (JWT + CORS Ketat)          +----------------------------------------+
|  Frontend: Next.js (App Router)   |  <-------------------------------------------->  |  Backend Tunggal: FastAPI (Python)     |
|  TypeScript + Tailwind CSS        |                                                  |  - Auth & RBAC (JWT + bcrypt)          |
|  - /login & /users     [Agt 1]    |                                                  |  - SPK WP Engine (S, V, Rank)          |
|  - /kriteria & /spk-wp [Agt 2]    |                                                  |  - ML Pipeline (MLP + DecisionTree)    |
|  - /evaluasi-ml & /prediksi [Agt3]|                                                  |  - Import Excel & Export PDF/Excel     |
|  - /supplier           [Agt 4]    |                                                  +-------------------+--------------------+
+-----------------------------------+                                                                      |
                                                                                                           | SQLAlchemy ORM (3NF)
                                                                                                           v
                                                                                       +----------------------------------------+
                                                                                       |  SQLite (sipasok.db — 7 Tabel 3NF)     |
                                                                                       |  + Artefak Model (.joblib) di data/    |
                                                                                       +----------------------------------------+
```

### Alasan Memilih 1 Backend Tunggal (`FastAPI`) + 1 Frontend (`Next.js`)
- **Web API + SPK + Machine Learning + Ekspor** semuanya berjalan di satu runtime Python (`FastAPI`) — tidak ada dua server backend yang harus disinkronkan.
- `FastAPI` menyediakan Swagger UI (`/docs`) otomatis untuk menguji seluruh endpoint sebelum integrasi frontend.
- `Next.js` App Router memisahkan halaman per folder (`src/app/<fitur>/page.tsx`), sehingga 4 anggota tidak saling berebut mengedit satu file router bersama.

---

## 2. Struktur Folder Monorepo (Pemisahan 4 Modul Anti-Bentrok)

```text
sipasok/
├── README.md
├── AGENTS.md
├── PRD.md
├── DESIGN.md
├── .env.example
├── .gitignore
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATABASE_3NF.md
│   ├── API_CONTRACT.md
│   ├── SECURITY.md
│   └── TEAM_WORKFLOW.md
├── backend/
│   ├── requirements.txt
│   ├── data/
│   │   ├── models/.gitkeep          # File .joblib model ML aktif + metadata urutan fitur
│   │   └── exports/.gitkeep         # File sementara ekspor jika dibutuhkan
│   ├── tests/
│   │   ├── test_auth_rbac.py        # [Anggota 1]
│   │   ├── test_wp_engine.py        # [Anggota 2]
│   │   ├── test_ml_pipeline.py      # [Anggota 3]
│   │   └── test_import_export.py    # [Anggota 4]
│   └── app/
│       ├── main.py                  # Entry point tipis: CORS, security headers, register 4 router
│       ├── core/
│       │   ├── config.py            # [Anggota 1] Loader .env fail-closed
│       │   ├── security.py          # [Anggota 1] bcrypt, JWT, dependency require_role(...)
│       │   └── logging.py           # [Anggota 1] Structured security logger + redaction
│       ├── database.py              # [Anggota 1] SQLAlchemy engine & SessionLocal
│       ├── models.py                # [Anggota 1] 7 model tabel 3NF
│       ├── schemas/
│       │   ├── auth.py              # [Anggota 1]
│       │   ├── spk.py               # [Anggota 2]
│       │   ├── ml.py                # [Anggota 3]
│       │   └── alternatif.py        # [Anggota 4]
│       ├── routers/
│       │   ├── auth.py              # [Anggota 1] /api/auth/* & /api/users/*
│       │   ├── spk.py               # [Anggota 2] /api/kriteria/*, /api/skala/*, /api/wp/*
│       │   ├── ml.py                # [Anggota 3] /api/ml/*
│       │   └── alternatif.py        # [Anggota 4] /api/alternatif/*, /api/penilaian/*, /api/laporan/*
│       └── services/
│           ├── wp_service.py        # [Anggota 2] Rumus Weighted Product dinamis
│           ├── ml_service.py        # [Anggota 3] Pipeline scikit-learn (MLP & DecisionTree)
│           ├── import_service.py    # [Anggota 4] Parser Excel Multi-UMKM -> 3NF
│           └── export_service.py    # [Anggota 4] Generator PDF & Excel aman formula injection
└── frontend/
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── lib/
        │   ├── api.ts               # Helper fetch + token JWT + handling 401/403
        │   └── auth-context.tsx     # State sesi login & role
        ├── components/
        │   ├── AppShell.tsx         # Sidebar + Topbar responsif (tablet & laptop)
        │   ├── StatusBadge.tsx      # Badge Utama / Cadangan / Skip
        │   └── ConfirmDialog.tsx    # Modal konfirmasi native <dialog>
        └── app/
            ├── layout.tsx
            ├── page.tsx             # Redirect ke /spk-wp atau /login
            ├── login/page.tsx       # [Anggota 1]
            ├── users/page.tsx       # [Anggota 1]
            ├── kriteria/page.tsx    # [Anggota 2]
            ├── spk-wp/page.tsx      # [Anggota 2 + tombol ekspor Anggota 4]
            ├── evaluasi-ml/page.tsx # [Anggota 3]
            ├── prediksi/page.tsx    # [Anggota 3] Mode Pengguna
            └── supplier/page.tsx    # [Anggota 4]
```

---

## 3. Alur Data Inti (SPK WP $\rightarrow$ Pelatihan ML $\rightarrow$ Mode Pengguna)

### Tahap A — Perhitungan Weighted Product (`wp_service.py`)
1. Ambil seluruh kriteria dengan `is_active = True` (misal $m$ kriteria, $m \ge 1$).
2. Hitung bobot ternormalisasi:
   $$W_j = \frac{b_j}{\sum_{k=1}^{m} b_k}, \quad w_j = \begin{cases} +W_j & \text{jika } \text{jenis}_j = \text{benefit} \\ -W_j & \text{jika } \text{jenis}_j = \text{cost} \end{cases}$$
3. Untuk setiap alternatif $i$ yang memiliki penilaian lengkap pada seluruh $m$ kriteria aktif:
   $$S_i = \prod_{j=1}^{m} x_{ij}^{w_j} = \exp\left(\sum_{j=1}^{m} w_j \ln(x_{ij})\right)$$
4. Hitung vektor preferensi relatif:
   $$V_i = \frac{S_i}{\sum_{k=1}^{n} S_k}, \quad \sum_{i=1}^{n} V_i = 1$$
5. Urutkan $V_i$ menurun untuk mendapatkan `peringkat` (competition ranking sama persis dengan rumus Excel `RANK(..., 0)`), lalu beri label kelas terbagi tiga tertil persis seperti Excel:
   - `peringkat <= n / 3` $\rightarrow$ **`Utama`**
   - `peringkat <= 2 * n / 3` $\rightarrow$ **`Cadangan`**
   - Selainnya $\rightarrow$ **`Skip`**

### Tahap B — Pipeline Machine Learning (`ml_service.py`)
1. Bangun matriks fitur $X \in \mathbb{R}^{n \times m}$ secara dinamis mengikuti urutan `kode_kriteria` aktif dari tabel `kriteria`, dan target $y$ dari `hasil_wp.label_spk`.
2. Latih 2 model klasifikasi dengan `stratify=y`:
   - **Model 1 — Backpropagation Neural Network:** `Pipeline([StandardScaler(), MLPClassifier(hidden_layer_sizes=(32, 16), max_iter=1000, random_state=rs)])`
   - **Model 2 — Decision Tree:** `DecisionTreeClassifier(max_depth=5, random_state=rs)`
3. Jalankan pada split kelompok **`70:30`** (`test_size=0.30`) dan **`80:20`** (`test_size=0.20`), serta sediakan endpoint **Simulasi NIM** (`random_state` = 3 digit terakhir NIM, `d4` genap $\rightarrow$ `70:30` / ganjil $\rightarrow$ `80:20`).
4. Hitung `confusion_matrix`, `accuracy`, `precision`, `recall`, dan `F1` **per kelas** (`Utama`, `Cadangan`, `Skip`) maupun macro average.
5. Jika terdapat $\ge 1$ alternatif yang memiliki `keputusan_manual` (target $\ge 10$), prediksi seluruh baris tersebut dengan model terlatih dan hitung akurasi kecocokan terhadap keputusan manual narasumber.
6. Simpan model aktif ke `backend/data/models/active_model.joblib` dalam bentuk bundle dictionary:
   `{"model": estimator, "feature_codes": ["C1", "C2", ...], "classes": ["Cadangan", "Skip", "Utama"], "evaluasi_id": ...}`

### Tahap C — Mode Pengguna (`POST /api/ml/predict`)
- Frontend `/prediksi` memanggil `GET /api/kriteria?active_only=true` dan merender dropdown skala 1–5 secara dinamis.
- Saat submit, payload dikirim sebagai mapping `{ "nilai_kriteria": { "C1": 3, "C2": 1, ... } }` (tanpa bobot).
- Backend memeriksa kecocokan kunci `nilai_kriteria` dengan `feature_codes` milik `active_model.joblib`. Jika ada kriteria baru yang belum masuk ke model, backend mengembalikan pesan jelas (`409 Conflict`: *"Kriteria telah berubah, jalankan Latih Ulang Model terlebih dahulu"*) sehingga tidak pernah memprediksi dengan fitur yang salah.

---

## 4. Arsitektur Siap Demo 10 Menit
- **Tambah 1 kriteria baru (`C7`):**
  1. `POST /api/kriteria` membuat `C7` + 5 baris `skala_penilaian`.
  2. `POST /api/penilaian/bulk-default` *(endpoint khusus demo untuk admin)* atau form `/supplier` mengisi nilai `C7` pada alternatif aktif.
  3. `POST /api/wp/hitung` langsung menghitung ulang $S$, $V$, ranking, dan label dengan 7 kriteria.
  4. `POST /api/ml/train` langsung melatih ulang model dengan 7 fitur dan menimpa `active_model.joblib`.
  5. Halaman `/prediksi` otomatis menampilkan input `C7` tanpa refresh kode maupun restart server.
