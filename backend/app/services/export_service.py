from __future__ import annotations

import io
from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException, status
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import EvaluasiModelML, Kriteria
from app.services.wp_service import get_hasil_wp

_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")

NO_WP_MESSAGE = "Jalankan perhitungan SPK WP terlebih dahulu sebelum mengekspor laporan."

HEADER_FILL = PatternFill("solid", start_color="E5E0D8")
HEADER_FONT = Font(bold=True, color="1C1917")
TITLE_FONT = Font(bold=True, size=13, color="1E4D3B")


def sanitize_spreadsheet_cell(value: Any) -> Any:
    if isinstance(value, str) and value and value[0] in _FORMULA_PREFIXES:
        return "'" + value
    return value


def _now_str() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")


def _require_wp_results(db: Session):
    hasil = get_hasil_wp(db)
    if not hasil.items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=NO_WP_MESSAGE,
        )
    return hasil


def _justifikasi_by_kode(db: Session) -> dict[str, str | None]:
    rows = db.scalars(select(Kriteria)).all()
    return {k.kode_kriteria: k.justifikasi for k in rows}


def _style_header_row(ws: Worksheet, row_idx: int) -> None:
    for cell in ws[row_idx]:
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center")


def _apply_widths(ws: Worksheet, widths: list[float]) -> None:
    for idx, width in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(idx)].width = width


def _latest_evaluasi(db: Session, limit: int) -> list[EvaluasiModelML]:
    return list(
        db.scalars(
            select(EvaluasiModelML)
            .order_by(EvaluasiModelML.id_evaluasi.desc())
            .limit(limit)
        ).all()
    )


def generate_excel_report(db: Session) -> bytes:
    hasil = _require_wp_results(db)
    now_str = _now_str()
    kodes = [k.kode_kriteria for k in hasil.kriteria_aktif]

    wb = Workbook()
    ws = wb.active
    ws.title = "Hasil_SPK_WP"

    ws["A1"] = "Laporan Rekomendasi Pemilihan Supplier UMKM — SiPasok"
    ws["A1"].font = TITLE_FONT
    ws["A2"] = (
        f"Dicetak: {now_str} | Total Alternatif: {hasil.total_alternatif_terhitung}"
        f" | Sum(V): {hasil.sum_vektor_v:.6f}"
    )
    ws["A3"] = (
        f"Utama: {hasil.ringkasan_label.get('Utama', 0)}"
        f" | Cadangan: {hasil.ringkasan_label.get('Cadangan', 0)}"
        f" | Skip: {hasil.ringkasan_label.get('Skip', 0)}"
    )

    header = [
        "Peringkat",
        "Kode Tawaran",
        "UMKM Asal",
        "Barang",
        "Kode Supplier",
        *kodes,
        "Vektor S",
        "Vektor V",
        "Label SPK",
        "Keputusan Manual",
    ]
    ws.append([])
    ws.append(header)
    _style_header_row(ws, 5)
    for item in hasil.items:
        ws.append(
            [
                item.peringkat,
                sanitize_spreadsheet_cell(item.kode_tawaran),
                sanitize_spreadsheet_cell(item.umkm_asal),
                sanitize_spreadsheet_cell(item.barang),
                sanitize_spreadsheet_cell(item.kode_supplier),
                *[item.nilai_kriteria.get(kode) for kode in kodes],
                item.vektor_s,
                item.vektor_v,
                item.label_spk,
                item.keputusan_manual or "",
            ]
        )
    _apply_widths(
        ws,
        [10, 15, 16, 32, 15, *([10] * len(kodes)), 12, 12, 12, 18],
    )
    ws.freeze_panes = "A6"

    justifikasi = _justifikasi_by_kode(db)
    ws_k = wb.create_sheet("Kriteria_Bobot")
    ws_k.append(
        ["Kode", "Nama Kriteria", "Jenis", "Bobot Asli", "Bobot Ternormalisasi", "Justifikasi"]
    )
    _style_header_row(ws_k, 1)
    for k in hasil.kriteria_aktif:
        ws_k.append(
            [
                sanitize_spreadsheet_cell(k.kode_kriteria),
                sanitize_spreadsheet_cell(k.nama_kriteria),
                k.jenis,
                k.bobot,
                k.bobot_norm,
                sanitize_spreadsheet_cell(justifikasi.get(k.kode_kriteria)),
            ]
        )
    _apply_widths(ws_k, [10, 34, 10, 12, 20, 50])
    ws_k.freeze_panes = "A2"

    ws_ml = wb.create_sheet("Evaluasi_ML")
    rows = _latest_evaluasi(db, 12)
    if not rows:
        ws_ml["A1"] = "Model ML belum dilatih."
    else:
        ws_ml.append(
            [
                "Model",
                "Split",
                "Random State",
                "Akurasi",
                "Precision Macro",
                "Recall Macro",
                "F1 Macro",
                "Cocok vs Manual",
                "Jumlah Manual",
                "Model Aktif",
            ]
        )
        _style_header_row(ws_ml, 1)
        for row in rows:
            ws_ml.append(
                [
                    sanitize_spreadsheet_cell(row.nama_model),
                    row.split_ratio,
                    row.random_state,
                    round(row.akurasi, 4),
                    round(row.precision_macro, 4),
                    round(row.recall_macro, 4),
                    round(row.f1_macro, 4),
                    round(row.akurasi_vs_manual, 4) if row.akurasi_vs_manual is not None else None,
                    row.manual_count,
                    "Ya" if row.is_active_model else "Tidak",
                ]
            )
        _apply_widths(ws_ml, [18, 10, 13, 10, 15, 14, 12, 16, 15, 13])
        ws_ml.freeze_panes = "A2"

    buffer = io.BytesIO()
    wb.save(buffer)
    return buffer.getvalue()


def _pdf_table_style(header_bg: str = "#E5E0D8", header_fg: str = "#1C1917", font_size: float = 7.5) -> TableStyle:
    return TableStyle(
        [
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(header_bg)),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor(header_fg)),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), font_size),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#B8B2A6")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#FAF9F6")]),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("ALIGN", (0, 0), (-1, 0), "CENTER"),
        ]
    )


def generate_pdf_report(db: Session) -> bytes:
    hasil = _require_wp_results(db)
    now_str = _now_str()
    styles = getSampleStyleSheet()
    kodes = [k.kode_kriteria for k in hasil.kriteria_aktif]

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        leftMargin=28,
        rightMargin=28,
        topMargin=28,
        bottomMargin=28,
        title="Laporan SPK SiPasok",
    )

    story: list[Any] = [
        Paragraph(
            "<b>Laporan Rekomendasi Pemilihan Supplier Bahan Baku UMKM — SiPasok</b>",
            styles["Title"],
        ),
        Spacer(1, 8),
        Paragraph(
            f"Dicetak: {now_str} | Total Terhitung: {hasil.total_alternatif_terhitung}"
            f" | Utama: {hasil.ringkasan_label.get('Utama', 0)}"
            f" | Cadangan: {hasil.ringkasan_label.get('Cadangan', 0)}"
            f" | Skip: {hasil.ringkasan_label.get('Skip', 0)}"
            f" | Sum(V): {hasil.sum_vektor_v:.6f}",
            styles["Normal"],
        ),
        Paragraph(
            "Kriteria Aktif: "
            + " | ".join(
                f"{k.kode_kriteria} ({k.jenis}, w={k.bobot:g}, norm={k.bobot_norm:+.3f})"
                for k in hasil.kriteria_aktif
            ),
            styles["Normal"],
        ),
        Spacer(1, 8),
    ]

    data: list[list[Any]] = [
        ["Rank", "Kode", "UMKM", "Barang", "Pemasok", *kodes, "Vektor S", "Vektor V", "Label", "Manual"]
    ]
    for item in hasil.items:
        data.append(
            [
                str(item.peringkat),
                item.kode_tawaran,
                item.umkm_asal or "-",
                item.barang[:22],
                item.kode_supplier or "-",
                *[str(item.nilai_kriteria.get(kode, "-")) for kode in kodes],
                f"{item.vektor_s:.4f}",
                f"{item.vektor_v:.5f}",
                item.label_spk,
                item.keputusan_manual or "-",
            ]
        )

    col_widths = [26, 50, 46, 110, 50, *([24] * len(kodes)), 40, 40, 42, 42]
    table = Table(data, repeatRows=1, colWidths=col_widths)
    table.setStyle(_pdf_table_style())
    table.setStyle(
        TableStyle(
            [
                ("ALIGN", (0, 1), (0, -1), "RIGHT"),
                ("ALIGN", (5, 1), (5 + len(kodes) - 1, -1), "RIGHT"),
                ("ALIGN", (5 + len(kodes), 1), (6 + len(kodes), -1), "RIGHT"),
                ("ALIGN", (7 + len(kodes), 1), (8 + len(kodes), -1), "CENTER"),
            ]
        )
    )
    story.append(table)

    ml_rows = _latest_evaluasi(db, 4)
    if ml_rows:
        story.append(Spacer(1, 12))
        story.append(Paragraph("<b>Ringkasan Evaluasi Model Klasifikasi (Terbaru)</b>", styles["Heading2"]))
        ml_data: list[list[Any]] = [
            ["Model", "Split", "Akurasi", "Precision", "Recall", "F1-Macro", "vs Manual", "Aktif"]
        ]
        for row in ml_rows:
            ml_data.append(
                [
                    row.nama_model,
                    row.split_ratio,
                    f"{row.akurasi:.4f}",
                    f"{row.precision_macro:.4f}",
                    f"{row.recall_macro:.4f}",
                    f"{row.f1_macro:.4f}",
                    f"{row.akurasi_vs_manual:.4f}" if row.akurasi_vs_manual is not None else "-",
                    "Ya" if row.is_active_model else "Tidak",
                ]
            )
        ml_table = Table(ml_data, repeatRows=1)
        ml_table.setStyle(_pdf_table_style(font_size=8))
        ml_table.setStyle(
            TableStyle(
                [
                    ("ALIGN", (2, 1), (6, -1), "RIGHT"),
                    ("ALIGN", (7, 1), (7, -1), "CENTER"),
                ]
            )
        )
        story.append(ml_table)

    doc.build(story)
    return buffer.getvalue()
