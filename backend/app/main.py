from __future__ import annotations

import logging
import uuid
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.logging import log_security_event
from app.database import build_engine, create_session_factory, get_db, init_db
from app.routers import alternatif, auth, ml, spk

_cached_app: FastAPI | None = None


def create_app(settings: Settings | None = None) -> FastAPI:
    active_settings = settings or get_settings()
    engine = build_engine(active_settings.database_url)
    session_factory = create_session_factory(engine)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        active_settings.model_artifact_dir.mkdir(parents=True, exist_ok=True)
        init_db(engine)
        yield
        engine.dispose()

    app = FastAPI(
        title="SiPasok API",
        version="0.1.0",
        description="SPK Weighted Product & Prediksi Pemilihan Supplier Bahan Baku UMKM",
        lifespan=lifespan,
    )
    app.state.settings = active_settings
    app.state.engine = engine
    app.state.session_factory = session_factory

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(active_settings.allowed_origins),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.middleware("http")
    async def add_security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        if request.url.path.startswith("/api"):
            response.headers["Cache-Control"] = "no-store"
            response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
        return response

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception):
        correlation_id = uuid.uuid4().hex[:12]
        log_security_event(
            "unhandled_server_error",
            level=logging.ERROR,
            correlation_id=correlation_id,
            path=request.url.path,
            method=request.method,
            error_type=type(exc).__name__,
        )
        detail = str(exc) if active_settings.app_debug else "Terjadi kesalahan internal server."
        return JSONResponse(
            status_code=500,
            content={"detail": detail, "correlation_id": correlation_id},
        )

    @app.get("/api/health", tags=["Health"])
    def health_check(db: Session = Depends(get_db)) -> dict[str, str]:
        db.execute(text("SELECT 1"))
        return {
            "status": "ok",
            "service": "SiPasok API",
            "database": "connected",
        }

    app.include_router(auth.router, prefix="/api")
    app.include_router(spk.router, prefix="/api")
    app.include_router(alternatif.router, prefix="/api")
    app.include_router(ml.router, prefix="/api")

    return app


def __getattr__(name: str):
    # Lazy ASGI entrypoint so `uvicorn app.main:app` fails closed on invalid env
    # while unit tests can import `create_app` without requiring a local .env file.
    global _cached_app
    if name == "app":
        if _cached_app is None:
            _cached_app = create_app()
        return _cached_app
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
