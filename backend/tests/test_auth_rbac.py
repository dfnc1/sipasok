from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.security import hash_password
from app.main import create_app
from app.models import User

TEST_SECRET = "auth-rbac-test-secret-minimal-32-chars-2026"


def _make_settings(tmp_path: Path) -> Settings:
    return Settings(
        jwt_secret_key=TEST_SECRET,
        jwt_algorithm="HS256",
        jwt_expire_minutes=60,
        database_url=f"sqlite:///{(tmp_path / 'test_auth_rbac.db').as_posix()}",
        allowed_origins=("http://localhost:3000",),
        max_upload_mb=5,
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


def _kriteria_payload(kode: str = "C7") -> dict[str, object]:
    return {
        "kode_kriteria": kode,
        "nama_kriteria": f"Kriteria {kode}",
        "jenis": "benefit",
        "bobot": 2.0,
        "justifikasi": "Uji RBAC",
        "skala": [{"nilai_skala": i, "keterangan": f"Skala {i}"} for i in range(1, 6)],
    }


def _user_payload(username: str) -> dict[str, object]:
    return {
        "username": username,
        "password": "Password123!",
        "nama_lengkap": "Pengguna Uji",
        "role": "penilai",
    }


def test_login_valid_and_invalid_credentials(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        _seed_three_roles(app)

        ok = client.post("/api/auth/login", json={"username": "admin", "password": "AdminPass123!"})
        assert ok.status_code == 200, ok.text
        body = ok.json()
        assert body["access_token"]
        assert body["token_type"] == "bearer"
        assert "password_hash" not in body["user"]
        assert body["user"]["username"] == "admin"
        assert body["user"]["role"] == "admin"

        wrong_password = client.post(
            "/api/auth/login", json={"username": "admin", "password": "SalahPass123!"}
        )
        assert wrong_password.status_code == 401
        assert wrong_password.json()["detail"] == "Username atau password salah."

        unknown_user = client.post(
            "/api/auth/login", json={"username": "tidak-terdaftar", "password": "SalahPass123!"}
        )
        assert unknown_user.status_code == 401
        assert unknown_user.json()["detail"] == "Username atau password salah."


def test_rbac_requires_token_for_protected_endpoints(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        _seed_three_roles(app)
        for path in (
            "/api/users",
            "/api/kriteria",
            "/api/alternatif",
            "/api/laporan/export/excel",
        ):
            res = client.get(path)
            assert res.status_code == 401, f"{path}: {res.text}"


def test_rbac_penilai_denied_on_admin_endpoints(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        _seed_three_roles(app)
        headers = _login(client, "penilai", "PenilaiPass123!")

        assert client.get("/api/users", headers=headers).status_code == 403
        assert (
            client.post("/api/users", headers=headers, json=_user_payload("user-baru")).status_code
            == 403
        )
        assert (
            client.post("/api/kriteria", headers=headers, json=_kriteria_payload()).status_code
            == 403
        )
        assert client.get("/api/laporan/export/excel", headers=headers).status_code == 403
        assert client.get("/api/laporan/export/pdf", headers=headers).status_code == 403
        assert client.get("/api/ml/evaluasi", headers=headers).status_code == 403
        assert client.post("/api/ml/train", headers=headers).status_code == 403

        # Penilai tetap boleh membaca daftar alternatif.
        assert client.get("/api/alternatif", headers=headers).status_code == 200


def test_rbac_pimpinan_denied_on_write_endpoints(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        ids = _seed_three_roles(app)
        headers = _login(client, "pimpinan", "PimpinanPass123!")

        assert client.get("/api/users", headers=headers).status_code == 403
        assert (
            client.post(
                "/api/alternatif",
                headers=headers,
                json={"kode_tawaran": "SUP-01", "barang": "Ayam", "nilai_kriteria": {}},
            ).status_code
            == 403
        )
        assert client.delete(f"/api/users/{ids['penilai']}", headers=headers).status_code == 403
        assert client.post("/api/wp/hitung", headers=headers).status_code == 403
        assert client.post("/api/ml/train", headers=headers).status_code == 403

        # Pimpinan boleh membaca hasil WP.
        assert client.get("/api/wp/hasil", headers=headers).status_code == 200


def test_admin_user_protection_and_session_revocation(tmp_path: Path) -> None:
    app = create_app(_make_settings(tmp_path))
    with TestClient(app) as client:
        ids = _seed_three_roles(app)
        headers = _login(client, "admin", "AdminPass123!")

        listed = client.get("/api/users", headers=headers)
        assert listed.status_code == 200
        users = listed.json()
        assert all("password_hash" not in user for user in users)
        assert {"admin", "penilai", "pimpinan"}.issubset({user["username"] for user in users})

        self_delete = client.delete(f"/api/users/{ids['admin']}", headers=headers)
        assert self_delete.status_code == 400
        assert self_delete.json()["detail"] == "Tidak dapat menghapus akun yang sedang digunakan."

        demote = client.put(f"/api/users/{ids['admin']}", headers=headers, json={"role": "penilai"})
        assert demote.status_code == 400
        assert demote.json()["detail"] == "Tidak dapat menurunkan peran admin terakhir."

        created = client.post("/api/users", headers=headers, json=_user_payload("sementara"))
        assert created.status_code == 201, created.text
        new_id = created.json()["id_user"]
        assert "password_hash" not in created.json()

        new_headers = _login(client, "sementara", "Password123!")
        assert client.get("/api/auth/me", headers=new_headers).status_code == 200

        deleted = client.delete(f"/api/users/{new_id}", headers=headers)
        assert deleted.status_code == 200
        assert deleted.json() == {"message": "Pengguna berhasil dihapus."}
        assert client.get("/api/auth/me", headers=new_headers).status_code == 401

        duplicate = client.post("/api/users", headers=headers, json=_user_payload("penilai"))
        assert duplicate.status_code == 409
        assert duplicate.json()["detail"] == "Username sudah digunakan."
