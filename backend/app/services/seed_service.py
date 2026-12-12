from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.database import build_engine, create_session_factory, init_db
from app.models import User


def seed_initial_admin(
    db: Session,
    username: str,
    password: str,
    nama_lengkap: str = "Admin SiPasok",
) -> bool:
    total_users = db.scalar(select(func.count()).select_from(User)) or 0
    if total_users > 0:
        return False

    clean_user = username.strip().lower()
    if not clean_user or len(password) < 8:
        raise RuntimeError(
            "SEED_ADMIN_USERNAME dan SEED_ADMIN_PASSWORD (min. 8 karakter) "
            "wajib diisi di .env untuk seed awal."
        )

    db.add(
        User(
            username=clean_user,
            password_hash=hash_password(password),
            nama_lengkap=nama_lengkap,
            role="admin",
        )
    )
    db.commit()
    return True


def main() -> None:
    settings = get_settings()
    engine = build_engine(settings.database_url)
    try:
        init_db(engine)
        session_factory = create_session_factory(engine)
        with session_factory() as db:
            created = seed_initial_admin(
                db,
                settings.seed_admin_username,
                settings.seed_admin_password,
            )
    finally:
        engine.dispose()

    if created:
        print("Akun admin awal berhasil dibuat.")
    else:
        print("Seed dilewati: tabel users sudah berisi data.")


if __name__ == "__main__":
    main()
