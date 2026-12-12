from __future__ import annotations

import math
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, joinedload

from app.models import Alternatif, HasilWP, Kriteria, Penilaian
from app.schemas.spk import KriteriaNormInfo, WPHasilResponse, WPItemOut


def _get_active_kriteria(db: Session) -> list[Kriteria]:
    return list(
        db.scalars(
            select(Kriteria)
            .where(Kriteria.is_active.is_(True))
            .order_by(Kriteria.id_kriteria.asc())
        ).all()
    )


def _compute_normalized_weights(kriteria_list: list[Kriteria]) -> list[KriteriaNormInfo]:
    total_bobot = sum(k.bobot for k in kriteria_list)
    if total_bobot <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Total bobot kriteria aktif harus lebih besar dari nol.",
        )
    result: list[KriteriaNormInfo] = []
    for k in kriteria_list:
        w = k.bobot / total_bobot
        signed_w = -w if k.jenis == "cost" else w
        result.append(
            KriteriaNormInfo(
                id_kriteria=k.id_kriteria,
                kode_kriteria=k.kode_kriteria,
                nama_kriteria=k.nama_kriteria,
                jenis=k.jenis,
                bobot=k.bobot,
                bobot_norm=round(signed_w, 6),
            )
        )
    return result


def _extract_alt_scores(alt: Alternatif) -> dict[int, int]:
    scores: dict[int, int] = {}
    for p in alt.penilaian_list:
        if p.skala is not None:
            scores[p.skala.id_kriteria] = p.skala.nilai_skala
    return scores


def hitung_dan_simpan_wp(db: Session) -> WPHasilResponse:
    kriteria_list = _get_active_kriteria(db)
    if not kriteria_list:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Belum ada kriteria aktif untuk dihitung.",
        )

    total_bobot = sum(k.bobot for k in kriteria_list)
    signed_weights = {
        k.id_kriteria: (-k.bobot / total_bobot if k.jenis == "cost" else k.bobot / total_bobot)
        for k in kriteria_list
    }
    required_ids = {k.id_kriteria for k in kriteria_list}

    alternatif_list = list(
        db.scalars(
            select(Alternatif)
            .options(joinedload(Alternatif.penilaian_list).joinedload(Penilaian.skala))
            .order_by(Alternatif.id_alternatif.asc())
        )
        .unique()
        .all()
    )

    complete_rows: list[tuple[Alternatif, dict[int, int], float]] = []
    incomplete_count = 0
    for alt in alternatif_list:
        scores = _extract_alt_scores(alt)
        if not required_ids.issubset(scores.keys()):
            incomplete_count += 1
            continue
        log_sum = 0.0
        for kid in required_ids:
            val = scores[kid]
            if val <= 0:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Nilai skala tidak valid pada alternatif {alt.kode_tawaran}.",
                )
            log_sum += signed_weights[kid] * math.log(val)
        complete_rows.append((alt, scores, math.exp(log_sum)))

    if not complete_rows:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Belum ada alternatif yang memiliki penilaian lengkap untuk seluruh kriteria aktif.",
        )

    sum_s = sum(item[2] for item in complete_rows)
    v_list = [item[2] / sum_s for item in complete_rows]
    n = len(complete_rows)

    # Competition ranking matching Excel RANK(V_i, range, 0)
    ranks = [1 + sum(1 for v2 in v_list if v2 > v1 + 1e-12) for v1 in v_list]
    now = datetime.now(timezone.utc).replace(tzinfo=None)

    db.execute(delete(HasilWP))
    for (alt, _scores, s_val), v_val, rk in zip(complete_rows, v_list, ranks):
        if rk <= n / 3:
            label = "Utama"
        elif rk <= 2 * n / 3:
            label = "Cadangan"
        else:
            label = "Skip"
        db.add(
            HasilWP(
                id_alternatif=alt.id_alternatif,
                vektor_s=s_val,
                vektor_v=v_val,
                peringkat=rk,
                label_spk=label,
                hitung_at=now,
            )
        )
    db.commit()
    return get_hasil_wp(db, incomplete_override=incomplete_count)


def get_hasil_wp(db: Session, *, incomplete_override: int | None = None) -> WPHasilResponse:
    kriteria_list = _get_active_kriteria(db)
    kriteria_info = _compute_normalized_weights(kriteria_list) if kriteria_list else []
    kode_by_id = {k.id_kriteria: k.kode_kriteria for k in kriteria_list}

    hasil_rows = list(
        db.scalars(
            select(HasilWP)
            .options(
                joinedload(HasilWP.alternatif)
                .joinedload(Alternatif.penilaian_list)
                .joinedload(Penilaian.skala)
            )
            .order_by(HasilWP.peringkat.asc(), HasilWP.id_alternatif.asc())
        )
        .unique()
        .all()
    )

    ringkasan = {"Utama": 0, "Cadangan": 0, "Skip": 0}
    items: list[WPItemOut] = []
    sum_v = 0.0

    for h in hasil_rows:
        alt = h.alternatif
        scores = _extract_alt_scores(alt)
        nilai_map = {
            kode_by_id[kid]: scores[kid]
            for kid in kode_by_id
            if kid in scores
        }
        ringkasan[h.label_spk] = ringkasan.get(h.label_spk, 0) + 1
        sum_v += h.vektor_v
        items.append(
            WPItemOut(
                id_alternatif=alt.id_alternatif,
                kode_tawaran=alt.kode_tawaran,
                umkm_asal=alt.umkm_asal,
                barang=alt.barang,
                kode_supplier=alt.kode_supplier,
                nilai_kriteria=nilai_map,
                vektor_s=round(h.vektor_s, 6),
                vektor_v=round(h.vektor_v, 6),
                peringkat=h.peringkat,
                label_spk=h.label_spk,
                keputusan_manual=alt.keputusan_manual,
            )
        )

    if incomplete_override is None:
        total_alt = len(db.scalars(select(Alternatif.id_alternatif)).all())
        incomplete = max(0, total_alt - len(items))
    else:
        incomplete = incomplete_override

    return WPHasilResponse(
        kriteria_aktif=kriteria_info,
        ringkasan_label=ringkasan,
        sum_vektor_v=round(sum_v, 6),
        total_alternatif_terhitung=len(items),
        total_alternatif_belum_lengkap=incomplete,
        items=items,
    )
