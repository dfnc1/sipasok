# Standar Keamanan Aplikasi — SiPasok

Baseline ini merujuk **NIST SP 800-218 SSDF (PW.4, PW.9)**, **OWASP Top 10 Proactive Controls (C5, C8, C9)**, dan kebutuhan non-fungsional keamanan (`KNF-01`) untuk melindungi data UMKM serta hak akses 3 peran.

---

## 1. Fail-Closed Configuration & Manajemen Secret
- **Wajib gagal saat startup (*fail-closed*):** `backend/app/core/config.py` harus memvalidasi bahwa `JWT_SECRET_KEY` terisi dari environment (`.env`) dan memiliki panjang $\ge 32$ karakter. Jika kosong atau pendek, hentikan startup dengan pesan error jelas **tanpa mencetak nilai secret** dan **tanpa fallback** seperti `"secret123"`.
- **Zero hardcoded credentials:** Tidak ada password, token, atau kunci yang ditulis langsung di kode maupun di `.env.example`.
- **Akun seed awal:** Hanya dibuat bila tabel `users` masih kosong menggunakan variabel `SEED_ADMIN_USERNAME` dan `SEED_ADMIN_PASSWORD` dari `.env` lokal.
- **File `.env` & `.db` dilarang masuk Git** (tercantum di `.gitignore`).

---

## 2. Autentikasi & Otorisasi Berbasis Peran (RBAC)
- **Password Hashing:** Gunakan `bcrypt` (cost factor default $\ge 12$). Dilarang memakai MD5, SHA-1, SHA-256 polos, atau menyimpan password plaintext.
- **JWT Hygiene:**
  - Algoritma eksplisit `HS256` (tolak `alg: none` dan algoritma tak terduga).
  - Klaim wajib: `sub` (`id_user`), `role`, `iat`, dan `exp` (maksimal 8 jam / 480 menit).
  - Verifikasi status user masih ada di database saat token dipakai (mencegah token akun terhapus tetap aktif).
- **Server-Side RBAC Enforcement:**
  - Gunakan dependency FastAPI `Depends(require_roles("admin"))` di setiap endpoint.
  - Menyembunyikan menu di frontend Next.js hanya untuk UX, **bukan** batas keamanan.
  - Tolak penghapusan diri sendiri atau penghapusan akun `admin` terakhir.

---

## 3. Validasi Input, Keamanan Upload Excel & Ekspor Laporan
- **Query SQL Aman:** Gunakan SQLAlchemy ORM / query berparameter penuh — dilarang merangkai string SQL dengan f-string atau `%` (anti SQL Injection / CWE-89).
- **Validasi Input Ketat:** Semua body JSON divalidasi lewat skema Pydantic (`nilai_skala` wajib integer dalam rentang skala valid, `bobot > 0`, `jenis` hanya `benefit`/`cost`, `role` hanya `admin`/`penilai`/`pimpinan`).
- **Keamanan Upload File (`.xlsx`):**
  - Batasi ukuran berkas maksimal `MAX_UPLOAD_MB` (`5 MB`, kembalikan `413` jika berlebih).
  - Validasi ekstensi `.xlsx`, tipe ZIP valid, dan baca dengan `openpyxl(..., data_only=True, read_only=True)` tanpa mengeksekusi makro.
  - Tolak file yang melebihi batas baris aman (mis. maks. 2.000 baris) untuk mencegah *zip bomb / memory exhaustion*.
- **Anti Formula Injection pada Ekspor Excel/CSV (CWE-1236):**
  - Setiap nilai string bebas (`barang`, `umkm_asal`, `catatan`, `justifikasi`) yang diawali `=`, `+`, `-`, `@`, `\t`, atau `\r` wajib diberi awalan tanda petik tunggal (`'`) sebelum ditulis ke sel ekspor `.xlsx`/`.csv`.
- **Keamanan Artefak Model ML (`.joblib`):**
  - File `.joblib` hanya ditulis oleh proses `POST /api/ml/train` internal server di direktori terkontrol (`MODEL_ARTIFACT_DIR`) — **tidak pernah** menerima upload file `.pkl`/`.joblib` dari pengguna (mencegah arbitrary deserialization / CWE-502).

---

## 4. Header Keamanan HTTP & CORS
Middleware FastAPI (`main.py`) dan header Next.js (`next.config.ts`) wajib menyertakan:
- **CORS ketat:** `allow_origins` hanya membaca daftar origin eksplisit dari `ALLOWED_ORIGINS` (mis. `http://localhost:3000`); dilarang memakai `*` bersama `allow_credentials=True`.
- **Security Headers:**
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - `Content-Security-Policy`: `default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'` *(disesuaikan kebutuhan font/script lokal Next.js tanpa `'unsafe-eval'`)*.
- **Debug Off by Default:** Ketika `APP_DEBUG=false`, error internal (`500`) hanya mengembalikan pesan generik + `correlation_id`, tanpa membocorkan stack trace ke klien.

---

## 5. Logging Keamanan & Privasi Data UMKM
- **Structured Security Logging (`core/logging.py`):**
  - Catat dalam JSON dengan timestamp UTC: `login_success`, `login_failed`, `authz_denied (403)`, `user_created/deleted`, `kriteria_updated`, `model_trained`, dan `import_excel`.
  - **Redaksi ketat:** Jangan pernah mencatat `password`, `password_hash`, `Authorization` header, `access_token`, atau `JWT_SECRET_KEY`.
  - **Anti Log Injection (CWE-117):** Bersihkan karakter `\r` dan `\n` dari field input pengguna sebelum dicatat ke log.
- **Privasi Data UMKM:**
  - Aplikasi hanya menyimpan kode samaran penawaran (`SUP-01`..`SUP-61`) dan kode pemasok (`P-01`..`P-61`) serta nilai skala 1–5 — tidak menyimpan nama PT/sales asli, nomor rekening, atau harga kulakan rupiah.

---

## 6. Tes Regresi Keamanan Minimal (`backend/tests/test_auth_rbac.py`)
Sebelum demo/pengumpulan, wajib lulus tes otomatis untuk:
1. Startup gagal (*fail-closed*) saat `JWT_SECRET_KEY` kosong atau terlalu pendek.
2. Endpoint `admin` mengembalikan `401` tanpa token dan `403` untuk role `penilai` / `pimpinan`.
3. Password tidak pernah tersimpan plaintext maupun bocor di respons `/api/users`.
4. Sanitasi formula injection (`=SUM(A1)`) bekerja pada layanan ekspor Excel.
5. Unggahan file bukan `.xlsx` atau $> 5$ MB ditolak bersih (`400`/`413`).
