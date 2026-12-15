from __future__ import annotations

import io
import re
import zipfile
from typing import Any

import openpyxl
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Alternatif, Kriteria, Penilaian, SkalaPenilaian
from app.schemas.alternatif import ImportExcelSummary

MAX_IMPORT_ROWS = 2000
VALID_MANUAL = {"utama": "Utama", "cadangan": "Cadangan", "skip": "Skip"}


def _clean_str(value: Any) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        value = str(value)
    cleaned = value.strip()
    return cleaned or None


def _is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _bad_request(detail: str) -> HTTPException:
    return HTTPException(status_code=400, detail=detail)


def _read_skala_kriteria(wb: openpyxl.Workbook) -> tuple[dict[str, dict], dict[str, float], dict[str, str]]:
    """Mengembalikan (defs, bobots, justifikasis) dari sheet opsional 'Skala_Kriteria'."""
    if "Skala_Kriteria" not in wb.sheetnames:
        return {}, {}, {}
    ws = wb["Skala_Kriteria"]
    defs: dict[str, dict] = {}
    bobots: dict[str, float] = {}
    justifikasis: dict[str, str] = {}
    for row in ws.iter_rows(min_row=1, max_row=40, values_only=True):
        vals = list(row) if row is not None else []
        if len(vals) >= 8 and isinstance(vals[1], str) and re.fullmatch(r"C\d+", vals[1].strip()):
            kode = vals[1].strip().upper()
            nama = _clean_str(vals[0])
            jenis = _clean_str(vals[2])
            skala: dict[int, str | None] = {}
            for i in range(5):
                skala[i + 1] = _clean_str(vals[3 + i])
            defs[kode] = {
                "nama": (nama if nama is not None else kode),
                "jenis": (jenis or "benefit").lower(),
                "skala": skala,
            }
        elif len(vals) >= 11 and _is_number(vals[0]) and (vals[2] is not None and str(vals[2]).strip().lower() in {"cost", "benefit"}):
            avg = None
            if _is_number(vals[9]) and vals[9] > 0:
                avg = float(vals[9])
            else:
                numbers = [v for v in vals[3:9] if _is_number(v) and v > 0]
                if numbers:
                    avg = sum(numbers) / len(numbers)
            if avg is not None:
                key = _clean_str(vals[1])
                if key is not None:
                    norm_key = key.strip().lower()
                    bobots[norm_key] = avg
                    just = _clean_str(vals[10]) if len(vals) > 10 else None
                    if just is not None:
                        justifikasis[norm_key] = just
    return defs, bobots, justifikasis


def upsert_penilaian_for_alt(
    db: Session,
    alt: Alternatif,
    nilai_kriteria: dict[str, int],
    penilai_id: int,
    kriteria_by_kode: dict[str, Kriteria],
) -> None:
    for kode, nilai in nilai_kriteria.items():
        kriteria = kriteria_by_kode.get(kode)
        if kriteria is None:
            raise _bad_request(f"Kriteria '{kode}' tidak ditemukan.")
        skala = db.scalar(
            select(SkalaPenilaian).where(
                SkalaPenilaian.id_kriteria == kriteria.id_kriteria,
                SkalaPenilaian.nilai_skala == nilai,
            )
        )
        if skala is None:
            raise _bad_request(f"Skala nilai {nilai} untuk kriteria '{kode}' tidak ditemukan.")
        existing = db.scalar(
            select(Penilaian)
            .join(SkalaPenilaian, Penilaian.id_skala == SkalaPenilaian.id_skala)
            .where(
                Penilaian.id_alternatif == alt.id_alternatif,
                SkalaPenilaian.id_kriteria == kriteria.id_kriteria,
            )
        )
        if existing is None:
            db.add(
                Penilaian(
                    id_alternatif=alt.id_alternatif,
                    id_skala=skala.id_skala,
                    id_penilai=penilai_id,
                )
            )
        else:
            existing.id_skala = skala.id_skala
            existing.id_penilai = penilai_id


def import_multi_umkm_excel(
    db: Session,
    raw_bytes: bytes,
    filename: str,
    penilai_id: int,
    max_upload_mb: int,
) -> ImportExcelSummary:
    if not filename.lower().endswith(".xlsx"):
        raise _bad_request("Hanya berkas Excel (.xlsx) yang diizinkan.")
    if len(raw_bytes) > max_upload_mb * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail=f"Ukuran berkas melebihi batas maksimum {max_upload_mb} MB.",
        )
    if not zipfile.is_zipfile(io.BytesIO(raw_bytes)):
        raise _bad_request("Berkas .xlsx tidak valid atau rusak.")
    try:
        wb = openpyxl.load_workbook(io.BytesIO(raw_bytes), data_only=True, read_only=True)
    except Exception:
        raise _bad_request("Berkas .xlsx tidak valid atau rusak.") from None
    try:
        return _import_workbook(db, wb, penilai_id)
    finally:
        wb.close()


def _import_workbook(db: Session, wb: openpyxl.Workbook, penilai_id: int) -> ImportExcelSummary:
    if "Data_Tawaran" not in wb.sheetnames:
        raise _bad_request("Sheet 'Data_Tawaran' tidak ditemukan.")

    defs, bobots, justifikasis = _read_skala_kriteria(wb)
    summary = ImportExcelSummary(
        kriteria_diimpor=0,
        alternatif_baru=0,
        alternatif_diperbarui=0,
        baris_dilewati=0,
    )

    all_rows = [list(row) if row is not None else [] for row in wb["Data_Tawaran"].iter_rows(values_only=True)]
    if len(all_rows) < 6:
        raise _bad_request("Sheet 'Data_Tawaran' harus memiliki minimal 6 baris.")
    if len(all_rows) > MAX_IMPORT_ROWS + 10:
        raise _bad_request(f"Data_Tawaran melebihi batas maksimum {MAX_IMPORT_ROWS + 10} baris.")

    jenis_row = all_rows[1] if len(all_rows) > 1 else []
    bobot_row = all_rows[2] if len(all_rows) > 2 else []
    header_row = all_rows[4] if len(all_rows) > 4 else []

    col_map: dict[int, str] = {}
    manual_col_idx: int | None = None
    catatan_col_idx: int | None = None
    for idx, cell in enumerate(header_row):
        text = cell if isinstance(cell, str) else ("" if cell is None else str(cell))
        low = text.strip().lower()
        if manual_col_idx is None and "keputusan manual" in low:
            manual_col_idx = idx
        if catatan_col_idx is None and "catatan" in low:
            catatan_col_idx = idx
        if len(low) >= 2 and low[0] == "c" and low[1].isdigit():
            col_map[idx] = low.split()[0].upper()

    kriteria_by_kode: dict[str, Kriteria] = {}
    kriteria_order: list[str] = list(dict.fromkeys(col_map.values()))

    for kode in kriteria_order:
        if kode in kriteria_by_kode:
            continue
        existing = db.scalar(select(Kriteria).where(Kriteria.kode_kriteria == kode))
        if existing is not None:
            kriteria_by_kode[kode] = existing
            continue
        info = defs.get(kode) or {}
        nama = info.get("nama") or kode
        jenis = (info.get("jenis") or "").lower()
        if jenis not in {"cost", "benefit"}:
            jenis = "benefit"
        bobot = bobots.get(nama.strip().lower())
        if bobot is None and kode.lower() in bobots:
            bobot = bobots[kode.lower()]
        if bobot is None or bobot <= 0:
            for idx, col_kode in col_map.items():
                if col_kode != kode:
                    continue
                if idx < len(bobot_row) and _is_number(bobot_row[idx]) and bobot_row[idx] > 0:
                    bobot = bobot_row[idx]
                    break
        if bobot is None or bobot <= 0:
            bobot = 3.0
        k = Kriteria(
            kode_kriteria=kode,
            nama_kriteria=nama,
            jenis=jenis,
            bobot=float(bobot),
            justifikasi=justifikasis.get(nama.strip().lower()) or justifikasis.get(kode.lower()),
            is_active=True,
        )
        for i in range(1, 6):
            keter = (info.get("skala") or {}).get(i) or f"Nilai {i}"
            k.skala_list.append(SkalaPenilaian(nilai_skala=i, keterangan=keter))
        db.add(k)
        db.flush()
        kriteria_by_kode[kode] = k
        summary.kriteria_diimpor += 1

    for row in all_rows[5:]:
        vals = list(row) if row is not None else []
        kode_tawaran = _clean_str(vals[0]) if len(vals) > 0 else None
        umkm_asal = _clean_str(vals[1]) if len(vals) > 1 else None
        barang = _clean_str(vals[2]) if len(vals) > 2 else None
        kode_supplier = _clean_str(vals[3]) if len(vals) > 3 else None
        if not kode_tawaran or not barang:
            summary.baris_dilewati += 1
            continue
        nilai_kriteria: dict[str, int] = {}
        valid = True
        for idx, kode in col_map.items():
            v = vals[idx] if idx < len(vals) else None
            if not _is_number(v) or not 1 <= int(v) <= 5:
                valid = False
                break
            nilai_kriteria[kode] = int(v)
        if not valid:
            summary.baris_dilewati += 1
            continue
        keputusan = None
        if manual_col_idx is not None and manual_col_idx < len(vals):
            mv = vals[manual_col_idx]
            if mv is not None:
                key = str(mv).strip().lower()
                if key in VALID_MANUAL:
                    keputusan = VALID_MANUAL[key]
                elif mv in VALID_MANUAL.values():
                    keputusan = mv
        catatan = _clean_str(vals[catatan_col_idx]) if catatan_col_idx is not None and catatan_col_idx < len(vals) else None

        kode_tawaran_upper = kode_tawaran.upper()
        alt = db.scalar(select(Alternatif).where(Alternatif.kode_tawaran == kode_tawaran_upper))
        if alt is None:
            alt = Alternatif(
                kode_tawaran=kode_tawaran_upper,
                umkm_asal=umkm_asal,
                barang=barang,
                kode_supplier=kode_supplier,
                catatan=catatan,
                keputusan_manual=keputusan,
            )
            db.add(alt)
            db.flush()
            summary.alternatif_baru += 1
        else:
            alt.umkm_asal = umkm_asal
            alt.barang = barang
            alt.kode_supplier = kode_supplier
            alt.catatan = catatan
            alt.keputusan_manual = keputusan
            summary.alternatif_diperbarui += 1

        upsert_penilaian_for_alt(db, alt, nilai_kriteria, penilai_id, kriteria_by_kode)

    db.commit()
    return summary
