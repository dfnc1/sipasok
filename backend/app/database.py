from __future__ import annotations

from collections.abc import Generator
from pathlib import Path

from fastapi import Request
from sqlalchemy import Engine, create_engine, event
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import BACKEND_ROOT


class Base(DeclarativeBase):
    pass


def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record) -> None:
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


def _resolve_sqlite_url(database_url: str) -> tuple[str, bool]:
    parsed = make_url(database_url)
    if not parsed.drivername.startswith("sqlite"):
        return database_url, False

    db_path = parsed.database
    if not db_path or db_path == ":memory:":
        return database_url, True

    path_obj = Path(db_path)
    if not path_obj.is_absolute():
        path_obj = (BACKEND_ROOT / path_obj).resolve()
    path_obj.parent.mkdir(parents=True, exist_ok=True)
    return f"sqlite:///{path_obj.as_posix()}", False


def build_engine(database_url: str) -> Engine:
    resolved_url, is_memory_sqlite = _resolve_sqlite_url(database_url)
    is_sqlite = resolved_url.startswith("sqlite")

    kwargs: dict = {"future": True}
    if is_sqlite:
        kwargs["connect_args"] = {"check_same_thread": False}
        if is_memory_sqlite:
            kwargs["poolclass"] = StaticPool

    engine = create_engine(resolved_url, **kwargs)
    if is_sqlite:
        event.listen(engine, "connect", _enable_sqlite_foreign_keys)
    return engine


def create_session_factory(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def init_db(engine: Engine) -> None:
    # Ensure all ORM model classes are registered on Base.metadata before create_all.
    from app import models  # noqa: F401

    Base.metadata.create_all(bind=engine)


def get_db(request: Request) -> Generator[Session, None, None]:
    session_factory: sessionmaker[Session] = request.app.state.session_factory
    db = session_factory()
    try:
        yield db
    finally:
        db.close()
