from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

BACKEND_ROOT = Path(__file__).resolve().parents[2]
REPO_ROOT = BACKEND_ROOT.parent
MIN_JWT_SECRET_LENGTH = 32
ALLOWED_JWT_ALGORITHM = "HS256"


@dataclass(frozen=True)
class Settings:
    jwt_secret_key: str
    jwt_algorithm: str
    jwt_expire_minutes: int
    database_url: str
    allowed_origins: tuple[str, ...]
    max_upload_mb: int
    model_artifact_dir: Path
    app_debug: bool
    seed_admin_username: str
    seed_admin_password: str


def _parse_bool(raw: str | None, default: bool = False) -> bool:
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _parse_int(name: str, raw: str | None, default: int, min_val: int, max_val: int) -> int:
    if raw is None or not raw.strip():
        return default
    try:
        value = int(raw.strip())
    except ValueError as exc:
        raise RuntimeError(f"Konfigurasi {name} harus berupa bilangan bulat.") from exc
    if not (min_val <= value <= max_val):
        raise RuntimeError(f"Konfigurasi {name} harus di antara {min_val} dan {max_val}.")
    return value


def _parse_origins(raw: str | None) -> tuple[str, ...]:
    source = raw if raw is not None and raw.strip() else "http://localhost:3000,http://127.0.0.1:3000"
    origins = tuple(item.strip().rstrip("/") for item in source.split(",") if item.strip())
    if not origins:
        raise RuntimeError("ALLOWED_ORIGINS tidak boleh kosong.")
    if any(origin == "*" for origin in origins):
        raise RuntimeError("ALLOWED_ORIGINS dilarang menggunakan wildcard '*' saat credentials aktif.")
    return origins


def load_settings(*, load_dotenv_files: bool = True) -> Settings:
    if load_dotenv_files:
        for env_path in (BACKEND_ROOT / ".env", REPO_ROOT / ".env"):
            if env_path.is_file():
                load_dotenv(env_path, override=False)

    # Fail-closed: reject missing or weak JWT secret without printing its value.
    jwt_secret = os.getenv("JWT_SECRET_KEY", "").strip()
    if len(jwt_secret) < MIN_JWT_SECRET_LENGTH:
        raise RuntimeError(
            f"JWT_SECRET_KEY wajib diisi minimal {MIN_JWT_SECRET_LENGTH} karakter di environment atau file .env."
        )

    jwt_algorithm = os.getenv("JWT_ALGORITHM", ALLOWED_JWT_ALGORITHM).strip()
    if jwt_algorithm != ALLOWED_JWT_ALGORITHM:
        raise RuntimeError(f"JWT_ALGORITHM hanya mengizinkan '{ALLOWED_JWT_ALGORITHM}'.")

    jwt_expire_minutes = _parse_int(
        "JWT_EXPIRE_MINUTES",
        os.getenv("JWT_EXPIRE_MINUTES"),
        default=480,
        min_val=1,
        max_val=480,
    )
    database_url = os.getenv("DATABASE_URL", "sqlite:///./data/sipasok.db").strip()
    if not database_url:
        raise RuntimeError("DATABASE_URL tidak boleh kosong.")

    allowed_origins = _parse_origins(os.getenv("ALLOWED_ORIGINS"))
    max_upload_mb = _parse_int(
        "MAX_UPLOAD_MB",
        os.getenv("MAX_UPLOAD_MB"),
        default=5,
        min_val=1,
        max_val=20,
    )

    raw_model_dir = os.getenv("MODEL_ARTIFACT_DIR", "./data/models").strip() or "./data/models"
    model_artifact_dir = Path(raw_model_dir)
    if not model_artifact_dir.is_absolute():
        model_artifact_dir = (BACKEND_ROOT / model_artifact_dir).resolve()

    return Settings(
        jwt_secret_key=jwt_secret,
        jwt_algorithm=jwt_algorithm,
        jwt_expire_minutes=jwt_expire_minutes,
        database_url=database_url,
        allowed_origins=allowed_origins,
        max_upload_mb=max_upload_mb,
        model_artifact_dir=model_artifact_dir,
        app_debug=_parse_bool(os.getenv("APP_DEBUG"), default=False),
        seed_admin_username=os.getenv("SEED_ADMIN_USERNAME", "").strip(),
        seed_admin_password=os.getenv("SEED_ADMIN_PASSWORD", "").strip(),
    )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return load_settings()
