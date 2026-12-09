from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import jwt
import pytest
from fastapi import Depends
from fastapi.testclient import TestClient
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError

from app.core.config import Settings, load_settings
from app.core.logging import build_security_payload
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    require_roles,
    verify_password,
)
from app.main import create_app
from app.models import Alternatif, Kriteria, Penilaian, SkalaPenilaian, User

TEST_SECRET = "test-secret-key-minimal-32-chars-sipasok-2026"


def _make_settings(tmp_path: Path) -> Settings:
    return Settings(
        jwt_secret_key=TEST_SECRET,
        jwt_algorithm="HS256",
        jwt_expire_minutes=60,
        database_url=f"sqlite:///{(tmp_path / 'test_sipasok.db').as_posix()}",
        allowed_origins=("http://localhost:3000",),
        max_upload_mb=5,
        model_artifact_dir=tmp_path / "models",
        app_debug=False,
        seed_admin_username="",
        seed_admin_password="",
    )


def test_config_fail_closed_on_missing_or_short_secret(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("JWT_SECRET_KEY", raising=False)
    with pytest.raises(RuntimeError, match="JWT_SECRET_KEY"):
        load_settings(load_dotenv_files=False)

    monkeypatch.setenv("JWT_SECRET_KEY", "terlalu-pendek")
    with pytest.raises(RuntimeError, match="JWT_SECRET_KEY"):
        load_settings(load_dotenv_files=False)


def test_config_rejects_wildcard_cors_and_non_hs256(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("JWT_SECRET_KEY", TEST_SECRET)
    monkeypatch.setenv("ALLOWED_ORIGINS", "*")
    with pytest.raises(RuntimeError, match="ALLOWED_ORIGINS"):
        load_settings(load_dotenv_files=False)

    monkeypatch.setenv("ALLOWED_ORIGINS", "http://localhost:3000")
    monkeypatch.setenv("JWT_ALGORITHM", "none")
    with pytest.raises(RuntimeError, match="HS256"):
        load_settings(load_dotenv_files=False)


def test_password_bcrypt_roundtrip_and_jwt_validation(tmp_path: Path) -> None:
    settings = _make_settings(tmp_path)
    hashed = hash_password("RahasiaUMKM!2026")
    assert hashed != "RahasiaUMKM!2026"
    assert hashed.startswith("$2b$")
    assert verify_password("RahasiaUMKM!2026", hashed) is True
    assert verify_password("salah", hashed) is False

    token = create_access_token(user_id=7, role="admin", settings=settings)
    payload = decode_access_token(token, settings)
    assert payload["sub"] == "7"
    assert payload["role"] == "admin"

    expired = jwt.encode(
        {
            "sub": "7",
            "role": "admin",
            "iat": datetime.now(timezone.utc) - timedelta(hours=2),
            "exp": datetime.now(timezone.utc) - timedelta(hours=1),
        },
        TEST_SECRET,
        algorithm="HS256",
    )
    with pytest.raises(Exception) as exc_info:
        decode_access_token(expired, settings)
    assert getattr(exc_info.value, "status_code", None) == 401


def test_security_logging_redacts_secrets_and_strips_newlines() -> None:
    payload = build_security_payload(
        "login_failed",
        username="admin\r\nFAKE_LOG",
        password="super-secret-password",
        authorization="Bearer abc.def.ghi",
    )
    assert payload["username"] == "admin  FAKE_LOG"
    assert payload["password"] == "[REDACTED]"
    assert payload["authorization"] == "[REDACTED]"


def test_health_endpoint_and_3nf_schema_constraints(tmp_path: Path) -> None:
    settings = _make_settings(tmp_path)
    app = create_app(settings)

    with TestClient(app) as client:
        res = client.get("/api/health")
        assert res.status_code == 200
        assert res.json() == {
            "status": "ok",
            "service": "SiPasok API",
            "database": "connected",
        }
        assert res.headers["X-Content-Type-Options"] == "nosniff"
        assert res.headers["X-Frame-Options"] == "DENY"
        assert res.headers["Cache-Control"] == "no-store"

        inspector = inspect(app.state.engine)
        expected_tables = {
            "users",
            "kriteria",
            "skala_penilaian",
            "alternatif",
            "penilaian",
            "hasil_wp",
            "evaluasi_model_ml",
        }
        assert expected_tables.issubset(set(inspector.get_table_names()))

        with app.state.session_factory() as db:
            fk_status = db.execute(text("PRAGMA foreign_keys")).scalar_one()
            assert fk_status == 1

            # Verify CHECK constraint rejects invalid role.
            db.add(
                User(
                    username="badrole",
                    password_hash=hash_password("Pass123!"),
                    nama_lengkap="Bad Role",
                    role="superadmin",
                )
            )
            with pytest.raises(IntegrityError):
                db.commit()
            db.rollback()

            # Verify 3NF relationship + ON DELETE RESTRICT on skala_penilaian used by penilaian.
            user = User(
                username="penilai1",
                password_hash=hash_password("Pass123!"),
                nama_lengkap="Penilai Satu",
                role="penilai",
            )
            kriteria = Kriteria(
                kode_kriteria="C1",
                nama_kriteria="Harga Bahan",
                jenis="cost",
                bobot=5.0,
            )
            db.add_all([user, kriteria])
            db.flush()

            skala = SkalaPenilaian(
                id_kriteria=kriteria.id_kriteria,
                nilai_skala=3,
                keterangan="Harga sedang",
            )
            alt = Alternatif(kode_tawaran="SUP-01", umkm_asal="UM-01", barang="ayam", kode_supplier="P-01")
            db.add_all([skala, alt])
            db.flush()

            db.add(Penilaian(id_alternatif=alt.id_alternatif, id_skala=skala.id_skala, id_penilai=user.id_user))
            db.commit()

            # Deleting referenced skala must fail due to ON DELETE RESTRICT.
            with pytest.raises(IntegrityError):
                db.execute(
                    text("DELETE FROM skala_penilaian WHERE id_skala = :sid"),
                    {"sid": skala.id_skala},
                )
                db.commit()
            db.rollback()


def test_require_roles_enforces_401_403_and_200(tmp_path: Path) -> None:
    settings = _make_settings(tmp_path)
    app = create_app(settings)

    @app.get("/api/_test/admin-only")
    def _admin_only(current_user: User = Depends(require_roles("admin"))):
        return {"user": current_user.username, "role": current_user.role}

    with TestClient(app) as client:
        with app.state.session_factory() as db:
            admin = User(
                username="adm",
                password_hash=hash_password("AdminPass123!"),
                nama_lengkap="Admin",
                role="admin",
            )
            penilai = User(
                username="pnl",
                password_hash=hash_password("PenilaiPass123!"),
                nama_lengkap="Penilai",
                role="penilai",
            )
            db.add_all([admin, penilai])
            db.commit()
            admin_id = admin.id_user
            penilai_id = penilai.id_user

        # No token -> 401
        assert client.get("/api/_test/admin-only").status_code == 401

        # Penilai token -> 403
        penilai_token = create_access_token(penilai_id, "penilai", settings)
        assert (
            client.get(
                "/api/_test/admin-only",
                headers={"Authorization": f"Bearer {penilai_token}"},
            ).status_code
            == 403
        )

        # Admin token -> 200
        admin_token = create_access_token(admin_id, "admin", settings)
        ok_res = client.get(
            "/api/_test/admin-only",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert ok_res.status_code == 200
        assert ok_res.json() == {"user": "adm", "role": "admin"}
