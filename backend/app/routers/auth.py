from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.logging import log_security_event
from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    require_roles,
    verify_password,
)
from app.database import get_db
from app.models import User
from app.schemas.auth import (
    LoginRequest,
    LoginResponse,
    UserCreate,
    UserPublic,
    UserUpdate,
)

router = APIRouter(tags=["Auth & Users"])


def _admin_count(db: Session) -> int:
    count = db.scalar(
        select(func.count()).select_from(User).where(User.role == "admin")
    )
    return count or 0


@router.post("/auth/login", response_model=LoginResponse)
def login(
    body: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> LoginResponse:
    username = body.username.strip().lower()
    user = db.scalar(select(User).where(User.username == username))
    if user is None or not verify_password(body.password, user.password_hash):
        log_security_event("login_failed", level=logging.WARNING, username=username)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Username atau password salah.",
        )

    token = create_access_token(user.id_user, user.role, request.app.state.settings)
    log_security_event("login_success", user_id=user.id_user, role=user.role)
    return LoginResponse(
        access_token=token,
        user=UserPublic.model_validate(user),
    )


@router.get("/auth/me", response_model=UserPublic)
def read_current_user(current_user: User = Depends(get_current_user)) -> UserPublic:
    return UserPublic.model_validate(current_user)


@router.get("/users", response_model=list[UserPublic])
def list_users(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> list[UserPublic]:
    users = db.scalars(select(User).order_by(User.id_user.asc())).all()
    return [UserPublic.model_validate(user) for user in users]


@router.post(
    "/users",
    response_model=UserPublic,
    status_code=status.HTTP_201_CREATED,
)
def create_user(
    body: UserCreate,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> UserPublic:
    existing = db.scalar(select(User).where(User.username == body.username))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Username sudah digunakan.",
        )

    try:
        password_hash = hash_password(body.password)
    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        ) from exc

    user = User(
        username=body.username,
        password_hash=password_hash,
        nama_lengkap=body.nama_lengkap,
        role=body.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    log_security_event(
        "user_created",
        actor_id=admin.id_user,
        target_user_id=user.id_user,
        role=user.role,
    )
    return UserPublic.model_validate(user)


@router.put("/users/{id_user}", response_model=UserPublic)
def update_user(
    id_user: int,
    body: UserUpdate,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> UserPublic:
    user = db.get(User, id_user)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pengguna tidak ditemukan.",
        )

    if (
        body.role is not None
        and user.role == "admin"
        and body.role != "admin"
        and _admin_count(db) <= 1
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tidak dapat menurunkan peran admin terakhir.",
        )

    if body.nama_lengkap is not None:
        user.nama_lengkap = body.nama_lengkap
    if body.role is not None:
        user.role = body.role
    if body.password is not None:
        try:
            user.password_hash = hash_password(body.password)
        except ValueError as exc:
            raise HTTPException(
                status_code=422,
                detail=str(exc),
            ) from exc

    db.commit()
    db.refresh(user)
    log_security_event(
        "user_updated",
        actor_id=admin.id_user,
        target_user_id=user.id_user,
        role=user.role,
    )
    return UserPublic.model_validate(user)


@router.delete("/users/{id_user}")
def delete_user(
    id_user: int,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    if id_user == admin.id_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tidak dapat menghapus akun yang sedang digunakan.",
        )

    user = db.get(User, id_user)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pengguna tidak ditemukan.",
        )

    if user.role == "admin" and _admin_count(db) <= 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tidak dapat menghapus akun admin terakhir.",
        )

    db.delete(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "Pengguna tidak dapat dihapus karena masih memiliki riwayat "
                "penilaian atau pelatihan model."
            ),
        ) from exc

    log_security_event(
        "user_deleted",
        actor_id=admin.id_user,
        target_user_id=id_user,
    )
    return {"message": "Pengguna berhasil dihapus."}
