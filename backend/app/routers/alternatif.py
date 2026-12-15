from __future__ import annotations

import io

from fastapi import APIRouter, Depends, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.logging import log_security_event
from app.core.security import get_current_user, require_roles
from app.database import get_db
from app.models import Alternatif, Kriteria, Penilaian, SkalaPenilaian, User
from app.schemas.alternatif import (
    AlternatifCreate,
    AlternatifOut,
    AlternatifUpdate,
    BulkDefaultRequest,
    BulkDefaultResponse,
    ImportExcelSummary,
)
from app.services.export_service import generate_excel_report, generate_pdf_report
from app.services.import_service import import_multi_umkm_excel, upsert_penilaian_for_alt

router = APIRouter(tags=["Alternatif & Laporan"])


def _kriteria_by_kodo(db: Session) -> dict[str, Kriteria]:
    return {k.kode_kriteria: k for k in db.scalars(select(Kriteria)).all()}


def _alt_search_text(alt: Alternatif) -> str:
    return f"{alt.kode_tawaran} {alt.barang} {alt.kode_supplier or ''} {alt.umkm_asal or ''}"


def _load_alternatif(db: Session, id_alternatif: int) -> Alternatif | None:
    stmt = (
        select(Alternatif)
        .options(
            joinedload(Alternatif.penilaian_list).joinedload(Penilaian.skala),
            joinedload(Alternatif.hasil_wp),
        )
        .where(Alternatif.id_alternatif == id_alternatif)
    )
    rows = db.scalars(stmt).unique().all()
    return rows[0] if rows else None


@router.get("/alternatif", response_model=list[AlternatifOut])
def list_alternatif(
    umkm_asal: str | None = Query(default=None),
    search: str | None = Query(default=None),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[AlternatifOut]:
    stmt = (
        select(Alternatif)
        .options(
            joinedload(Alternatif.penilaian_list).joinedload(Penilaian.skala),
            joinedload(Alternatif.hasil_wp),
        )
        .order_by(Alternatif.id_alternatif.asc())
    )
    rows = db.scalars(stmt).unique().all()
    if umkm_asal is not None:
        if umkm_asal == "__EMPTY__":
            rows = [alt for alt in rows if not alt.umkm_asal]
        else:
            target = umkm_asal.strip()
            rows = [alt for alt in rows if (alt.umkm_asal or "") == target]
    if search is not None:
        needle = search.lower()
        rows = [alt for alt in rows if needle in _alt_search_text(alt).lower()]
    return [AlternatifOut.model_validate(alt) for alt in rows]


@router.post("/alternatif", response_model=AlternatifOut, status_code=status.HTTP_201_CREATED)
def create_alternatif(
    body: AlternatifCreate,
    user: User = Depends(require_roles("admin", "penilai")),
    db: Session = Depends(get_db),
) -> AlternatifOut:
    existing = db.scalar(select(Alternatif).where(Alternatif.kode_tawaran == body.kode_tawaran))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Kode tawaran '{body.kode_tawaran}' sudah terdaftar.",
        )

    alt = Alternatif(
        kode_tawaran=body.kode_tawaran,
        umkm_asal=body.umkm_asal,
        barang=body.barang,
        kode_supplier=body.kode_supplier,
        catatan=body.catatan,
        keputusan_manual=body.keputusan_manual,
    )
    db.add(alt)
    db.flush()
    kriteria_by_kodo = _kriteria_by_kodo(db)
    upsert_penilaian_for_alt(db, alt, body.nilai_kriteria, user.id_user, kriteria_by_kodo)
    db.commit()

    reloaded = _load_alternatif(db, alt.id_alternatif)
    assert reloaded is not None
    return AlternatifOut.model_validate(reloaded)


@router.put("/alternatif/{id_alternatif}", response_model=AlternatifOut)
def update_alternatif(
    id_alternatif: int,
    body: AlternatifUpdate,
    user: User = Depends(require_roles("admin", "penilai")),
    db: Session = Depends(get_db),
) -> AlternatifOut:
    alt = db.scalar(select(Alternatif).where(Alternatif.id_alternatif == id_alternatif))
    if alt is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alternatif tidak ditemukan.")

    if body.umkm_asal is not None:
        alt.umkm_asal = body.umkm_asal
    if body.barang is not None:
        alt.barang = body.barang
    if body.kode_supplier is not None:
        alt.kode_supplier = body.kode_supplier
    if body.catatan is not None:
        alt.catatan = body.catatan
    if body.clear_keputusan_manual:
        alt.keputusan_manual = None
    elif body.keputusan_manual is not None:
        alt.keputusan_manual = body.keputusan_manual

    if body.nilai_kriteria is not None:
        kriteria_by_kodo = _kriteria_by_kodo(db)
        upsert_penilaian_for_alt(db, alt, body.nilai_kriteria, user.id_user, kriteria_by_kodo)

    db.commit()
    reloaded = _load_alternatif(db, id_alternatif)
    assert reloaded is not None
    return AlternatifOut.model_validate(reloaded)


@router.delete("/alternatif/{id_alternatif}")
def delete_alternatif(
    id_alternatif: int,
    user: User = Depends(require_roles("admin", "penilai")),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    alt = db.scalar(select(Alternatif).where(Alternatif.id_alternatif == id_alternatif))
    if alt is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alternatif tidak ditemukan.")
    kode = alt.kode_tawaran
    db.delete(alt)
    db.commit()
    return {"message": f"Alternatif '{kode}' berhasil dihapus."}


@router.post("/penilaian/bulk-default", response_model=BulkDefaultResponse)
def bulk_default_penilaian(
    body: BulkDefaultRequest,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> BulkDefaultResponse:
    kriteria = db.scalar(select(Kriteria).where(Kriteria.id_kriteria == body.id_kriteria))
    if kriteria is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Kriteria tidak ditemukan.")
    skala = db.scalar(
        select(SkalaPenilaian).where(
            SkalaPenilaian.id_kriteria == kriteria.id_kriteria,
            SkalaPenilaian.nilai_skala == body.nilai_skala,
        )
    )
    if skala is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Skala nilai {body.nilai_skala} untuk kriteria '{kriteria.kode_kriteria}' tidak ditemukan.",
        )

    diisi = 0
    dilewati = 0
    for alt in db.scalars(select(Alternatif)).all():
        existing = db.scalar(
            select(Penilaian)
            .join(SkalaPenilaian, Penilaian.id_skala == SkalaPenilaian.id_skala)
            .where(
                Penilaian.id_alternatif == alt.id_alternatif,
                SkalaPenilaian.id_kriteria == kriteria.id_kriteria,
            )
        )
        if existing is not None:
            if body.only_missing:
                dilewati += 1
            else:
                existing.id_skala = skala.id_skala
                existing.id_penilai = admin.id_user
                diisi += 1
        else:
            db.add(
                Penilaian(
                    id_alternatif=alt.id_alternatif,
                    id_skala=skala.id_skala,
                    id_penilai=admin.id_user,
                )
            )
            diisi += 1
    db.commit()

    log_security_event(
        "penilaian_bulk_default",
        actor_id=admin.id_user,
        kode_kriteria=kriteria.kode_kriteria,
        nilai_skala=body.nilai_skala,
        diisi=diisi,
    )
    return BulkDefaultResponse(
        kode_kriteria=kriteria.kode_kriteria,
        nilai_skala=body.nilai_skala,
        diisi=diisi,
        dilewati=dilewati,
    )


@router.post("/alternatif/import-excel", response_model=ImportExcelSummary)
async def import_excel(
    file: UploadFile,
    request: Request,
    user: User = Depends(require_roles("admin", "penilai")),
    db: Session = Depends(get_db),
) -> ImportExcelSummary:
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(65536)
        if not chunk:
            break
        chunks.append(chunk)
        total += len(chunk)
    max_mb = request.app.state.settings.max_upload_mb
    if total > max_mb * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Ukuran berkas melebihi batas maksimum {max_mb} MB.",
        )

    raw_bytes = b"".join(chunks)
    summary = import_multi_umkm_excel(db, raw_bytes, file.filename or "", user.id_user, max_mb)
    log_security_event(
        "import_excel",
        actor_id=user.id_user,
        filename=file.filename or "",
        alternatif_baru=summary.alternatif_baru,
        alternatif_diperbarui=summary.alternatif_diperbarui,
    )
    return summary


@router.get("/laporan/export/excel")
def export_laporan_excel(
    user: User = Depends(require_roles("admin", "pimpinan")),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    content = generate_excel_report(db)
    log_security_event("export_excel", actor_id=user.id_user)
    return StreamingResponse(
        io.BytesIO(content),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="Laporan_SPK_SiPasok.xlsx"'},
    )


@router.get("/laporan/export/pdf")
def export_laporan_pdf(
    user: User = Depends(require_roles("admin", "pimpinan")),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    content = generate_pdf_report(db)
    log_security_event("export_pdf", actor_id=user.id_user)
    return StreamingResponse(
        io.BytesIO(content),
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="Laporan_SPK_SiPasok.pdf"'},
    )
