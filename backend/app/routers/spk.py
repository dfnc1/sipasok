from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.logging import log_security_event
from app.core.security import get_current_user, require_roles
from app.database import get_db
from app.models import Kriteria, SkalaPenilaian, User
from app.schemas.spk import (
    KriteriaCreate,
    KriteriaOut,
    KriteriaUpdate,
    SkalaOut,
    SkalaUpdate,
    WPHasilResponse,
)
from app.services.wp_service import get_hasil_wp, hitung_dan_simpan_wp

router = APIRouter(tags=["Kriteria & SPK WP"])


@router.get("/kriteria", response_model=list[KriteriaOut])
def list_kriteria(
    active_only: bool = Query(default=False),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[KriteriaOut]:
    stmt = select(Kriteria).options(joinedload(Kriteria.skala_list)).order_by(Kriteria.id_kriteria.asc())
    if active_only:
        stmt = stmt.where(Kriteria.is_active.is_(True))
    rows = db.scalars(stmt).unique().all()
    return [KriteriaOut.model_validate(k) for k in rows]


@router.post("/kriteria", response_model=KriteriaOut, status_code=status.HTTP_201_CREATED)
def create_kriteria(
    body: KriteriaCreate,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> KriteriaOut:
    existing = db.scalar(select(Kriteria).where(Kriteria.kode_kriteria == body.kode_kriteria))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Kode kriteria '{body.kode_kriteria}' sudah ada.",
        )

    kriteria = Kriteria(
        kode_kriteria=body.kode_kriteria,
        nama_kriteria=body.nama_kriteria.strip(),
        jenis=body.jenis,
        bobot=body.bobot,
        justifikasi=body.justifikasi.strip() if body.justifikasi else None,
        is_active=body.is_active,
    )
    for sk in sorted(body.skala, key=lambda item: item.nilai_skala):
        kriteria.skala_list.append(
            SkalaPenilaian(nilai_skala=sk.nilai_skala, keterangan=sk.keterangan)
        )

    db.add(kriteria)
    db.commit()
    db.refresh(kriteria)
    log_security_event(
        "kriteria_created",
        actor_id=admin.id_user,
        kode_kriteria=kriteria.kode_kriteria,
        bobot=kriteria.bobot,
    )
    return KriteriaOut.model_validate(kriteria)


@router.put("/kriteria/{id_kriteria}", response_model=KriteriaOut)
def update_kriteria(
    id_kriteria: int,
    body: KriteriaUpdate,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> KriteriaOut:
    kriteria = db.scalar(
        select(Kriteria)
        .options(joinedload(Kriteria.skala_list))
        .where(Kriteria.id_kriteria == id_kriteria)
    )
    if kriteria is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Kriteria tidak ditemukan.")

    if body.nama_kriteria is not None:
        kriteria.nama_kriteria = body.nama_kriteria.strip()
    if body.jenis is not None:
        kriteria.jenis = body.jenis
    if body.bobot is not None:
        kriteria.bobot = body.bobot
    if body.justifikasi is not None:
        kriteria.justifikasi = body.justifikasi.strip() or None
    if body.is_active is not None:
        kriteria.is_active = body.is_active

    db.commit()
    db.refresh(kriteria)
    log_security_event(
        "kriteria_updated",
        actor_id=admin.id_user,
        kode_kriteria=kriteria.kode_kriteria,
        bobot=kriteria.bobot,
        is_active=kriteria.is_active,
    )
    return KriteriaOut.model_validate(kriteria)


@router.delete("/kriteria/{id_kriteria}")
def delete_kriteria(
    id_kriteria: int,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    kriteria = db.get(Kriteria, id_kriteria)
    if kriteria is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Kriteria tidak ditemukan.")

    kode = kriteria.kode_kriteria
    try:
        db.delete(kriteria)
        db.commit()
        action = "deleted"
        msg = f"Kriteria '{kode}' berhasil dihapus."
    except IntegrityError:
        db.rollback()
        kriteria = db.get(Kriteria, id_kriteria)
        assert kriteria is not None
        kriteria.is_active = False
        db.commit()
        action = "deactivated"
        msg = f"Kriteria '{kode}' sudah memiliki penilaian, sehingga dinonaktifkan agar riwayat tetap aman."

    log_security_event("kriteria_removed", actor_id=admin.id_user, kode_kriteria=kode, action=action)
    return {"action": action, "message": msg}


@router.put("/skala/{id_skala}", response_model=SkalaOut)
def update_skala(
    id_skala: int,
    body: SkalaUpdate,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> SkalaOut:
    skala = db.get(SkalaPenilaian, id_skala)
    if skala is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skala penilaian tidak ditemukan.")

    skala.keterangan = body.keterangan
    db.commit()
    db.refresh(skala)
    log_security_event("skala_updated", actor_id=admin.id_user, id_skala=skala.id_skala)
    return SkalaOut.model_validate(skala)


@router.post("/wp/hitung", response_model=WPHasilResponse)
def run_wp_calculation(
    user: User = Depends(require_roles("admin", "penilai")),
    db: Session = Depends(get_db),
) -> WPHasilResponse:
    hasil = hitung_dan_simpan_wp(db)
    log_security_event(
        "wp_calculated",
        actor_id=user.id_user,
        total_computed=hasil.total_alternatif_terhitung,
    )
    return hasil


@router.get("/wp/hasil", response_model=WPHasilResponse)
def read_wp_results(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WPHasilResponse:
    return get_hasil_wp(db)
