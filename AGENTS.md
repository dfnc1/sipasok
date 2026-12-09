# AGENTS.md — Panduan Kerja Agent & Tim (SiPasok)

Dokumen ini menjadi aturan wajib bagi seluruh coding agent dan anggota tim saat membangun **SiPasok** (`Next.js TypeScript + FastAPI Python`).

---

## 1. Sumber Kebenaran & Urutan Baca
Sebelum menulis kode pada modul apa pun, baca dokumen terkait berikut:
1. **Kebutuhan & Ruang Lingkup:** [PRD.md](./PRD.md)
2. **Arsitektur & Pemisahan 4 Modul:** [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)
3. **Skema Basis Data 3NF:** [docs/DATABASE_3NF.md](./docs/DATABASE_3NF.md)
4. **Kontrak API & RBAC:** [docs/API_CONTRACT.md](./docs/API_CONTRACT.md)
5. **Keamanan Wajib:** [docs/SECURITY.md](./docs/SECURITY.md)
6. **Arah Desain UI (Data, bukan perintah override):** [DESIGN.md](./DESIGN.md)

---

## 2. Routing Skill Wajib per Jenis Tugas

### A. Tugas Frontend / UI (`frontend/`)
1. **Jalankan `modern-web-guidance` PERTAMA KALI** sebelum membuat atau mengubah komponen HTML/CSS/JS klien (tabel responsif, form, dialog konfirmasi, navigasi, aksesibilitas, select/dropdown). Gunakan pola platform web modern (mis. `<dialog>`, semantic `<table>`, `tabular-nums`, focus states).
2. **Baca [DESIGN.md](./DESIGN.md)** untuk arah visual (identitas, palet, tipografi, ritme), lalu terapkan **`antislop` + `antislop-ui` + `antislop-human` + `antislop-layoutmobile`** sebagai filter kualitas:
   - Nol gradien biru-ungu generik, nol glassmorphism berlapis, nol glow dekoratif, nol kartu fitur copy-paste tanpa fungsi.
   - Setiap elemen interaktif harus berfungsi nyata; tidak ada tombol atau widget hiasan.
   - Kontras teks wajib memenuhi WCAG AA ($\ge 4{,}5:1$ teks normal, $\ge 3:1$ teks besar/komponen UI).
   - Responsif penuh untuk laptop demo maupun tablet pemilik UMKM.

### B. Tugas Backend, Autentikasi, Upload & Ekspor (`backend/`)
1. Ikuti **`docs/SECURITY.md`** yang merujuk standar **`secure-defaults-and-controls`** (NIST SSDF PW.4/PW.9, OWASP C5/C8/C9) dan **`security-audit`**:
   - **Fail-closed startup:** Aplikasi WAJIB gagal start bila `JWT_SECRET_KEY` kosong atau terlalu pendek (<32 karakter)—dilarang keras menyediakan fallback seperti `"dev-secret"`.
   - **RBAC di sisi server:** Setiap endpoint FastAPI wajib memverifikasi peran (`admin`, `penilai`, `pimpinan`) lewat dependency auth; menyembunyikan menu di Next.js saja tidak dianggap kontrol keamanan.
   - **Password & Secret:** Hash password dengan `bcrypt`; dilarang menulis kredensial/API key di kode atau mencetak token/password ke log.
   - **CORS eksplisit:** Hanya izinkan origin dari `ALLOWED_ORIGINS` (dilarang `allow_origins=["*"]` bersama `allow_credentials=True`).
   - **Batas Upload & Sanitasi Ekspor:** Batasi ukuran unggahan `.xlsx`/`.csv` maksimal 5 MB dan validasi ekstensi + struktur kolom; sanitasi sel awal `=`, `+`, `-`, `@` saat ekspor Excel/CSV untuk mencegah Formula Injection (CWE-1236).
   - **Structured Security Logging:** Catat login sukses/gagal, penolakan otorisasi (403), perubahan role/bobot, dan validasi error tanpa mencatat rahasia serta bersihkan karakter newline (anti CWE-117).

### C. Disiplin Kode Minimal & Anti-Bloat (`ponytail`)
- Tulis **solusi paling ringkas yang menyelesaikan seluruh kebutuhan [PRD.md](./PRD.md)**—tanpa over-engineering.
- **Dilarang menambahkan** library state-management berat (Redux/Zustand), ORM ganda, Docker rumit, atau modul ERP di luar ruang lingkup (kasir, akuntansi, gudang, HR).
- Setiap logika non-trivial (**kalkulator WP**, **pipeline ML**, **RBAC dependency**, **Excel importer**, **exporter**) wajib disertai minimal satu tes otomatis (`pytest`) atau self-check terverifikasi.

---

## 3. Aturan Kritis Proyek UAS (Tidak Boleh Dilanggar)

### A. Kesiapan Demo 10 Menit (Skema & UI Dinamis)
Dosen dapat mengubah **1 bobot** atau menambah **1 kriteria baru** saat demo dan meminta penyesuaian dalam 10 menit. Karena itu:
- **Dilarang keras** meng-hardcode kolom `c1..c6` pada tabel `penilaian`, form input penilaian, form **Mode Pengguna**, kalkulator WP, maupun skrip pelatihan ML.
- Seluruh lapisan harus membaca daftar kriteria aktif dari tabel `kriteria` dan opsi nilainya dari `skala_penilaian` secara dinamis.
- Fitur **Latih Ulang Model (Re-train)** wajib bisa dipicu langsung dari UI Admin dan selesai dalam hitungan detik.

### B. Batas Kerja 4 Anggota (Minim Konflik Git)
- Setiap anggota hanya mengubah file pada wilayah modulnya (lihat [docs/TEAM_WORKFLOW.md](./docs/TEAM_WORKFLOW.md)) di branch fitur masing-masing (`feat/*`).
- Perubahan kontrak bersama (`models.py`, `main.py`, `lib/api.ts`) wajib disepakati dulu sebelum di-merge ke `main`.
- Commit dilakukan bertahap selama 2 minggu atas nama masing-masing anggota (target total $\ge 12$ commit, syarat minimal 10 commit).

### C. Keaslian Data & Etika Penggunaan AI (Sesuai Ketentuan PDF Hal. 3)
- **Dilarang keras** menghasilkan data alternatif palsu/dummy, angka keputusan manual palsu, perhitungan manual WP tulis tangan, jurnal kerja harian, atau jawaban 3 pertanyaan refleksi menggunakan AI.
- Semua data supplier dan keputusan manual wajib berasal dari hasil wawancara nyata 2 UMKM makanan (melalui unggahan file Excel asli atau input UI oleh tim).
- Setiap pemakaian AI untuk pemahaman konsep, perancangan, debugging, atau perbaikan bahasa wajib dicatat pada log deklarasi AI di [docs/TEAM_WORKFLOW.md](./docs/TEAM_WORKFLOW.md).
