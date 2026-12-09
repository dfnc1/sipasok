# Kontrak API REST — SiPasok (`FastAPI`)

Semua endpoint berada di bawah prefix `/api`, memakai JSON UTF-8, dan dilindungi header `Authorization: Bearer <JWT>` (kecuali `/api/health` dan `/api/auth/login`).

---

## 1. Modul Anggota 1 — Autentikasi & Manajemen User (`routers/auth.py`)

| Method | Endpoint | Role Diizinkan | Deskripsi |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/health` | Publik | Cek status server & koneksi DB |
| `POST` | `/api/auth/login` | Publik | Login (`username`, `password`) $\rightarrow$ mengembalikan `{ access_token, token_type, user }` |
| `GET` | `/api/auth/me` | Semua role login | Profil pengguna aktif dari JWT |
| `GET` | `/api/users` | `admin` | Daftar akun pengguna (tanpa `password_hash`) |
| `POST` | `/api/users` | `admin` | Tambah pengguna baru (`username`, `password`, `nama_lengkap`, `role`) |
| `PUT` | `/api/users/{id_user}` | `admin` | Ubah nama, role, atau reset password |
| `DELETE` | `/api/users/{id_user}` | `admin` | Hapus user (ditolak bila menghapus diri sendiri atau admin terakhir) |

---

## 2. Modul Anggota 2 — Kriteria, Skala & SPK Weighted Product (`routers/spk.py`)

| Method | Endpoint | Role Diizinkan | Deskripsi |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/kriteria` | Semua role login | Ambil daftar kriteria beserta nested `skala_penilaian` (query `?active_only=true`) |
| `POST` | `/api/kriteria` | `admin` | Tambah kriteria baru (`kode_kriteria`, `nama_kriteria`, `jenis`, `bobot`, `justifikasi`, `skala`: list 5 item) |
| `PUT` | `/api/kriteria/{id_kriteria}` | `admin` | Ubah bobot, nama, jenis, justifikasi, atau status `is_active` |
| `DELETE` | `/api/kriteria/{id_kriteria}` | `admin` | Nonaktifkan atau hapus kriteria |
| `PUT` | `/api/skala/{id_skala}` | `admin` | Ubah keterangan skala penilaian tertentu |
| `POST` | `/api/wp/hitung` | `admin`, `penilai` | Jalankan perhitungan ulang WP dinamis untuk seluruh alternatif lengkap; simpan ke `hasil_wp` |
| `GET` | `/api/wp/hasil` | Semua role login | Ambil tabel hasil WP (Vektor $S$, $V$, `peringkat`, `label_spk`, ringkasan total per kelas, dan info bobot ternormalisasi) |

### Contoh Respons `GET /api/wp/hasil`
```json
{
  "kriteria_aktif": [
    { "kode_kriteria": "C1", "nama_kriteria": "Harga Bahan / Barang", "jenis": "cost", "bobot": 5.0, "bobot_norm": -0.238095 }
  ],
  "ringkasan_label": { "Utama": 27, "Cadangan": 18, "Skip": 16 },
  "sum_vektor_v": 1.0,
  "items": [
    {
      "id_alternatif": 1,
      "kode_tawaran": "SUP-01",
      "umkm_asal": "UM-01",
      "barang": "ayam",
      "kode_supplier": "P-01",
      "nilai_kriteria": { "C1": 3, "C2": 1, "C3": 1, "C4": 5, "C5": 5, "C6": 5 },
      "vektor_s": 1.7887,
      "vektor_v": 0.0205,
      "peringkat": 1,
      "label_spk": "Utama",
      "keputusan_manual": null
    }
  ]
}
```

---

## 3. Modul Anggota 4 — Alternatif, Penilaian, Impor Excel & Ekspor (`routers/alternatif.py`)

| Method | Endpoint | Role Diizinkan | Deskripsi |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/alternatif` | Semua role login | Daftar alternatif lengkap dengan map `nilai_kriteria` + filter (`?umkm_asal=&search=`) |
| `POST` | `/api/alternatif` | `admin`, `penilai` | Tambah alternatif baru beserta penilaian `nilai_skala` untuk kriteria aktif |
| `PUT` | `/api/alternatif/{id_alternatif}` | `admin`, `penilai` | Update profil alternatif, `keputusan_manual`, dan/atau nilai penilaiannya |
| `DELETE` | `/api/alternatif/{id_alternatif}` | `admin`, `penilai` | Hapus alternatif |
| `POST` | `/api/penilaian/bulk-default` | `admin` | Isi nilai skala default untuk kriteria baru (helper cepat saat skenario demo tambah kriteria ke-7) |
| `POST` | `/api/alternatif/import-excel` | `admin`, `penilai` | Unggah `.xlsx` (maks. 5 MB, format `Lembar_Kunjungan_MultiUMKM_Rapih.xlsx`) untuk mengimpor kriteria, skala, dan 61+ data alternatif |
| `GET` | `/api/laporan/export/excel` | `admin`, `pimpinan` | Unduh file `.xlsx` laporan peringkat WP + ringkasan evaluasi ML (disanitasi anti formula injection) |
| `GET` | `/api/laporan/export/pdf` | `admin`, `pimpinan` | Unduh file `.pdf` laporan peringkat WP + ringkasan evaluasi ML |

---

## 4. Modul Anggota 3 — Machine Learning, Evaluasi & Mode Pengguna (`routers/ml.py`)

| Method | Endpoint | Role Diizinkan | Deskripsi |
| :---: | :--- | :--- | :--- |
| `POST` | `/api/ml/train` | `admin` | Latih & bandingkan `MLP_Backprop` vs `DecisionTree` pada split `70:30` dan `80:20` (opsional `random_state` default `42`); otomatis menandai model dengan F1-macro tertinggi sebagai model aktif |
| `POST` | `/api/ml/simulasi-nim` | Semua role login | Jalankan eksperimen individual berbasis 4 digit terakhir NIM (`nim_last4`: otomatis hitung `random_state` = 3 digit terakhir & split genap `70:30` / ganjil `80:20`) tanpa menimpa model aktif produksi |
| `GET` | `/api/ml/evaluasi` | `admin`, `pimpinan` | Ambil daftar hasil evaluasi 2 model (confusion matrix, accuracy, precision/recall/F1 per kelas, dan kecocokan vs `keputusan_manual`) |
| `POST` | `/api/ml/active/{id_evaluasi}` | `admin` | Ganti model aktif yang dipakai Mode Pengguna |
| `POST` | `/api/ml/predict` | Semua role login | **Mode Pengguna:** kirim `{ "nilai_kriteria": { "C1": 3, ... } }` tanpa bobot $\rightarrow$ mengembalikan `{ label_prediksi, probabilitas, model_aktif, split_ratio }` |

### Contoh Payload & Respons `POST /api/ml/predict`
```json
// Request (tanpa bobot)
{
  "nilai_kriteria": { "C1": 3, "C2": 1, "C3": 2, "C4": 5, "C5": 5, "C6": 4 }
}

// Response
{
  "label_prediksi": "Utama",
  "probabilitas": { "Utama": 0.91, "Cadangan": 0.07, "Skip": 0.02 },
  "model_aktif": "MLP_Backprop",
  "split_ratio": "80:20",
  "feature_codes": ["C1", "C2", "C3", "C4", "C5", "C6"]
}
```

---

## 5. Standar Kode Error HTTP
- `400 Bad Request` — Input bisnis tidak valid (mis. kriteria aktif kosong, data latih < 15 baris, ekstensi file bukan `.xlsx`).
- `401 Unauthorized` — Token JWT tidak ada, tidak valid, atau kedaluwarsa.
- `403 Forbidden` — Role pengguna tidak memiliki izin mengakses endpoint tersebut.
- `404 Not Found` — ID resource tidak ditemukan.
- `409 Conflict` — Duplikasi kode unik (`username`, `kode_kriteria`, `kode_tawaran`) atau ketidakcocokan fitur model aktif saat kriteria baru ditambahkan (minta re-train).
- `413 Payload Too Large` — Ukuran file unggahan melebihi `MAX_UPLOAD_MB` (5 MB).
- `422 Unprocessable Entity` — Validasi skema Pydantic gagal.
