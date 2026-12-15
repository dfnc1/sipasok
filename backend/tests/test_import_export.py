from __future__ import annotations

import io
from pathlib import Path

import openpyxl
from fastapi.testclient import TestClient

from sqlalchemy import func, select

from app.core.config import Settings
from app.core.security import hash_password
from app.main import create_app
from app.models import Penilaian, User
from app.services.export_service import sanitize_spreadsheet_cell

TEST_SECRET = "import-export-test-secret-minimal-32-chars-2026"
NO_WP_DETAIL = "Jalankan perhitungan SPK WP terlebih dahulu sebelum mengekspor laporan."


def _make_settings(tmp_path: Path, *, max_upload_mb: int = 5) -> Settings:
    return Settings(
        jwt_secret_key=TEST_SECRET,
        jwt_algorithm="HS256",
        jwt_expire_minutes=60,
        database_url=f"sqlite:///{(tmp_path / 'test_import_export.db').as_posix()}",
        allowed_origins=("http://localhost:3000",),
        max_upload_mb=max_upload_mb,
        model_artifact_dir=tmp_path / "models",
        app_debug=False,
        seed_admin_username="",
        seed_admin_password="",
    )


def _seed_three_roles(app) -> dict[str, int]:
    with app.state.session_factory() as db:
        admin = User(
            username="admin",
            password_hash=hash_password("AdminPass123!"),
            nama_lengkap="Admin",
            role="admin",
        )
        penilai = User(
            username="penilai",
            password_hash=hash_password("PenilaiPass123!"),
            nama_lengkap="Penilai",
            role="penilai",
        )
        pimpinan = User(
            username="pimpinan",
            password_hash=hash_password("PimpinanPass123!"),
            nama_lengkap="Pimpinan",
            role="pimpinan",
        )
        db.add_all([admin, penilai, pimpinan])
        db.commit()
        return {
            "admin": admin.id_user,
            "penilai": penilai.id_user,
            "pimpinan": pimpinan.id_user,
        }


def _login(client: TestClient, username: str, password: str) -> dict[str, str]:
    res = client.post("/api/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _create_kriteria(
    client: TestClient,
    headers: dict[str, str],
    kode: str,
    nama: str,
    jenis: str,
    bobot: float,
) -> dict:
    res = client.post(
        "/api/kriteria",
        headers=headers,
        json={
            "kode_kriteria": kode,
            "nama_kriteria": nama,
            "jenis": jenis,
            "bobot": bobot,
            "justifikasi": f"Justifikasi {kode}",
            "skala": [{"nilai_skala": i, "keterangan": f"{kode} skala {i}"} for i in range(1, 6)],
        },
    )
    assert res.status_code == 201, res.text
    return res.json()


def _create_alternatif(
    client: TestClient,
    headers: dict[str, str],
    kode: str,
    barang: str,
    nilai_kriteria: dict[str, int],
    kode_supplier: str | None = None,
) -> dict:
    res = client.post(
        "/api/alternatif",
        headers=headers,
        json={
            "kode_tawaran": kode,
            "umkm_asal": "UM-01",
            "barang": barang,
            "kode_supplier": kode_supplier,
            "nilai_kriteria": nilai_kriteria,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()


def _build_workbook_bytes() -> bytes:
    wb = openpyxl.Workbook()

    skala = wb.active
    skala.title = "Skala_Kriteria"
    skala.append(
        ["Nama Kriteria", "Kode", "Jenis", "Skala 1", "Skala 2", "Skala 3", "Skala 4", "Skala 5"]
    )
    skala.append(
        ["Harga Bahan", "C1", "cost", "Sangat mahal", "Mahal", "Sedang", "Murah", "Sangat murah"]
    )
    skala.append(
        ["Minimal Beli", "C2", "benefit", "Sangat sedikit", "Sedikit", "Sedang", "Banyak", "Sangat banyak"]
    )
    skala.append([1, "Harga Bahan", "cost", 4, 3, 4, 4, 4, 4, 4.0, "Justifikasi C1"])
    skala.append([2, "Minimal Beli", "benefit", 3, 4, 4, 4, 3, 3, 3.5, "Justifikasi C2"])

    data = wb.create_sheet("Data_Tawaran")
    data.append(["Data Tawaran Multi UMKM"])
    data.append(["", "", "", "", "cost", "benefit"])
    data.append(["", "", "", "", 4.0, 3.5])
    data.append(["", "", "", ""])
    data.append(
        [
            "Kode Tawaran",
            "UMKM Asal",
            "Barang",
            "Supplier",
            "C1",
            "C2",
            "Keputusan Manual",
            "Catatan",
        ]
    )
    data.append(["SUP-01", "UM-01", "Ayam", "P-01", 3, 4, "Utama", "Harga stabil"])
    data.append(["SUP-02", "UM-02", "Garam", "P-02", 5, 1, "", ""])

    buffer = io.BytesIO()
    wb.save(buffer)
    return buffer.getvalue()


def test_import_rejects_invalid_files(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path, max_upload_mb=1))
    with TestClient(app) as client:
        _seed_three_roles(app)
        headers = _login(client, "admin", "AdminPass123!")
        url = "/api/alternatif/import-excel"

        txt = client.post(
            url, headers=headers, files={"file": ("data.txt", b"hello", "text/plain")}
        )
        assert txt.status_code == 400
        assert txt.json()["detail"] == "Hanya berkas Excel (.xlsx) yang diizinkan."

        csv = client.post(url, headers=headers, files={"file": ("data.csv", b"a,b", "text/csv")})
        assert csv.status_code == 400
        assert csv.json()["detail"] == "Hanya berkas Excel (.xlsx) yang diizinkan."

        corrupt = client.post(
            url,
            headers=headers,
            files={"file": ("rusak.xlsx", b"bukan zip sama sekali", "application/octet-stream")},
        )
        assert corrupt.status_code == 400
        assert corrupt.json()["detail"] == "Berkas .xlsx tidak valid atau rusak."

        oversized = client.post(
            url,
            headers=headers,
            files={
                "file": (
                    "besar.xlsx",
                    b"0" * (1024 * 1024 + 100),
                    "application/octet-stream",
                )
            },
        )
        assert oversized.status_code == 413
        assert oversized.json()["detail"] == "Ukuran berkas melebihi batas maksimum 1 MB."


def test_import_valid_workbook_in_memory(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        _seed_three_roles(app)
        headers = _login(client, "admin", "AdminPass123!")

        res = client.post(
            "/api/alternatif/import-excel",
            headers=headers,
            files={
                "file": (
                    "data_uji.xlsx",
                    _build_workbook_bytes(),
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                )
            },
        )
        assert res.status_code == 200, res.text
        assert res.json() == {
            "kriteria_diimpor": 2,
            "alternatif_baru": 2,
            "alternatif_diperbarui": 0,
            "baris_dilewati": 0,
        }

        listed = client.get("/api/alternatif", headers=headers)
        assert listed.status_code == 200
        by_kode = {item["kode_tawaran"]: item for item in listed.json()}
        assert set(by_kode) == {"SUP-01", "SUP-02"}
        assert by_kode["SUP-01"]["barang"] == "Ayam"
        assert by_kode["SUP-01"]["nilai_kriteria"] == {"C1": 3, "C2": 4}
        assert by_kode["SUP-01"]["keputusan_manual"] == "Utama"
        assert by_kode["SUP-02"]["nilai_kriteria"] == {"C1": 5, "C2": 1}

        kriteria = client.get("/api/kriteria", headers=headers)
        assert kriteria.status_code == 200
        by_kode_k = {item["kode_kriteria"]: item for item in kriteria.json()}
        assert by_kode_k["C1"]["jenis"] == "cost"
        assert by_kode_k["C1"]["bobot"] == 4.0
        assert by_kode_k["C1"]["justifikasi"] == "Justifikasi C1"
        assert by_kode_k["C2"]["jenis"] == "benefit"
        assert by_kode_k["C2"]["bobot"] == 3.5


def test_bulk_default_only_missing_and_rbac(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        _seed_three_roles(app)
        h_admin = _login(client, "admin", "AdminPass123!")
        h_penilai = _login(client, "penilai", "PenilaiPass123!")

        _create_kriteria(client, h_admin, "C1", "Harga Bahan", "cost", 4.0)
        _create_alternatif(client, h_admin, "SUP-01", "Ayam", {"C1": 3})
        _create_alternatif(client, h_admin, "SUP-02", "Garam", {"C1": 5})

        c2 = _create_kriteria(client, h_admin, "C2", "Minimal Beli", "benefit", 3.0)
        payload = {"id_kriteria": c2["id_kriteria"], "nilai_skala": 3, "only_missing": True}

        first = client.post("/api/penilaian/bulk-default", headers=h_admin, json=payload)
        assert first.status_code == 200, first.text
        assert first.json() == {
            "kode_kriteria": "C2",
            "nilai_skala": 3,
            "diisi": 2,
            "dilewati": 0,
        }

        second = client.post("/api/penilaian/bulk-default", headers=h_admin, json=payload)
        assert second.status_code == 200, second.text
        assert second.json() == {
            "kode_kriteria": "C2",
            "nilai_skala": 3,
            "diisi": 0,
            "dilewati": 2,
        }

        denied = client.post(
            "/api/penilaian/bulk-default",
            headers=h_penilai,
            json={"id_kriteria": c2["id_kriteria"], "nilai_skala": 3},
        )
        assert denied.status_code == 403


def test_excel_export_sanitizes_formula_injection(tmp_path: Path) -> None:
    assert sanitize_spreadsheet_cell("=SUM(A1:A5)") == "'=SUM(A1:A5)"
    for prefix in ("=", "+", "-", "@", "\t", "\r"):
        assert sanitize_spreadsheet_cell(prefix + "payload") == "'" + prefix + "payload"
    assert sanitize_spreadsheet_cell("Ayam Potong") == "Ayam Potong"

    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        _seed_three_roles(app)
        h_admin = _login(client, "admin", "AdminPass123!")
        h_pimpinan = _login(client, "pimpinan", "PimpinanPass123!")

        _create_kriteria(client, h_admin, "C1", "Harga Bahan", "cost", 4.0)
        _create_kriteria(client, h_admin, "C2", "Minimal Beli", "benefit", 3.0)
        _create_alternatif(
            client, h_admin, "SUP-01", "=SUM(A1:A5)", {"C1": 3, "C2": 4}, kode_supplier="+CMD"
        )
        _create_alternatif(
            client, h_admin, "SUP-02", "Garam", {"C1": 5, "C2": 1}, kode_supplier="P-02"
        )

        hitung = client.post("/api/wp/hitung", headers=h_admin)
        assert hitung.status_code == 200, hitung.text

        res = client.get("/api/laporan/export/excel", headers=h_pimpinan)
        assert res.status_code == 200, res.text

        wb = openpyxl.load_workbook(io.BytesIO(res.content), data_only=False)
        assert wb.sheetnames == ["Hasil_SPK_WP", "Kriteria_Bobot", "Evaluasi_ML"]
        ws = wb["Hasil_SPK_WP"]
        row_by_kode = {
            ws.cell(row=row, column=2).value: row for row in range(6, ws.max_row + 1)
        }
        target = row_by_kode["SUP-01"]
        assert ws.cell(row=target, column=4).value == "'=SUM(A1:A5)"
        assert ws.cell(row=target, column=5).value == "'+CMD"


def test_pdf_export_valid_and_400_without_wp(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        _seed_three_roles(app)
        h_admin = _login(client, "admin", "AdminPass123!")
        h_pimpinan = _login(client, "pimpinan", "PimpinanPass123!")

        for path in ("/api/laporan/export/excel", "/api/laporan/export/pdf"):
            res = client.get(path, headers=h_pimpinan)
            assert res.status_code == 400, res.text
            assert res.json()["detail"] == NO_WP_DETAIL

        _create_kriteria(client, h_admin, "C1", "Harga Bahan", "cost", 4.0)
        _create_alternatif(client, h_admin, "SUP-01", "Ayam", {"C1": 3})

        hitung = client.post("/api/wp/hitung", headers=h_admin)
        assert hitung.status_code == 200, hitung.text

        pdf = client.get("/api/laporan/export/pdf", headers=h_pimpinan)
        assert pdf.status_code == 200, pdf.text
        assert "application/pdf" in pdf.headers["content-type"]
        assert pdf.content.startswith(b"%PDF-")


def test_update_and_bulk_default_replace_rating_without_duplicates(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        _seed_three_roles(app)
        h_admin = _login(client, "admin", "AdminPass123!")

        c1 = _create_kriteria(client, h_admin, "C1", "Harga Bahan", "cost", 4.0)
        alt = _create_alternatif(client, h_admin, "SUP-01", "Ayam", {"C1": 3})

        # Update C1 from 3 -> 4 must overwrite the existing rating row rather than duplicating
        upd = client.put(
            f"/api/alternatif/{alt['id_alternatif']}",
            headers=h_admin,
            json={"nilai_kriteria": {"C1": 4}},
        )
        assert upd.status_code == 200, upd.text
        assert upd.json()["nilai_kriteria"] == {"C1": 4}

        with app.state.session_factory() as db:
            total_rows = db.scalar(select(func.count()).select_from(Penilaian))
            assert total_rows == 1

        # bulk-default with different nilai_skala and only_missing=True must skip existing rating
        skip_res = client.post(
            "/api/penilaian/bulk-default",
            headers=h_admin,
            json={"id_kriteria": c1["id_kriteria"], "nilai_skala": 2, "only_missing": True},
        )
        assert skip_res.status_code == 200, skip_res.text
        assert skip_res.json() == {"kode_kriteria": "C1", "nilai_skala": 2, "diisi": 0, "dilewati": 1}

        # bulk-default with only_missing=False must overwrite in-place with no duplicate rows
        overwrite_res = client.post(
            "/api/penilaian/bulk-default",
            headers=h_admin,
            json={"id_kriteria": c1["id_kriteria"], "nilai_skala": 2, "only_missing": False},
        )
        assert overwrite_res.status_code == 200, overwrite_res.text
        assert overwrite_res.json() == {"kode_kriteria": "C1", "nilai_skala": 2, "diisi": 1, "dilewati": 0}

        listed = client.get("/api/alternatif", headers=h_admin).json()
        assert listed[0]["nilai_kriteria"] == {"C1": 2}
        with app.state.session_factory() as db:
            total_rows = db.scalar(select(func.count()).select_from(Penilaian))
            assert total_rows == 1
