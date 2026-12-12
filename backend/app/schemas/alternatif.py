from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

LabelManual = Literal["Utama", "Cadangan", "Skip"]


class AlternatifCreate(BaseModel):
    kode_tawaran: str = Field(min_length=2, max_length=20)
    umkm_asal: str | None = Field(default=None, max_length=30)
    barang: str = Field(min_length=1, max_length=100)
    kode_supplier: str | None = Field(default=None, max_length=20)
    catatan: str | None = None
    keputusan_manual: LabelManual | None = None
    nilai_kriteria: dict[str, int] = Field(default_factory=dict)

    @field_validator("kode_tawaran")
    @classmethod
    def clean_kode_tawaran(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if len(cleaned) < 2:
            raise ValueError("Kode tawaran minimal 2 karakter.")
        return cleaned

    @field_validator("barang")
    @classmethod
    def clean_barang(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Barang tidak boleh kosong.")
        return cleaned

    @field_validator("umkm_asal", "kode_supplier", "catatan")
    @classmethod
    def clean_optional_str(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("nilai_kriteria")
    @classmethod
    def normalize_nilai_kriteria(cls, value: dict[str, int]) -> dict[str, int]:
        cleaned: dict[str, int] = {}
        for key, val in value.items():
            if isinstance(val, bool) or not isinstance(val, int) or not 1 <= val <= 5:
                raise ValueError("Nilai kriteria harus berupa bilangan bulat 1..5.")
            cleaned[str(key).strip().upper()] = val
        return cleaned


class AlternatifUpdate(BaseModel):
    umkm_asal: str | None = Field(default=None, max_length=30)
    barang: str | None = Field(default=None, min_length=1, max_length=100)
    kode_supplier: str | None = Field(default=None, max_length=20)
    catatan: str | None = None
    keputusan_manual: LabelManual | None = None
    clear_keputusan_manual: bool = False
    nilai_kriteria: dict[str, int] | None = None

    @field_validator("umkm_asal", "kode_supplier", "catatan")
    @classmethod
    def clean_optional_str(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("barang")
    @classmethod
    def clean_barang(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Barang tidak boleh kosong.")
        return cleaned

    @field_validator("nilai_kriteria")
    @classmethod
    def normalize_nilai_kriteria(cls, value: dict[str, int] | None) -> dict[str, int] | None:
        if value is None:
            return None
        cleaned: dict[str, int] = {}
        for key, val in value.items():
            if isinstance(val, bool) or not isinstance(val, int) or not 1 <= val <= 5:
                raise ValueError("Nilai kriteria harus berupa bilangan bulat 1..5.")
            cleaned[str(key).strip().upper()] = val
        return cleaned


class AlternatifOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_alternatif: int
    kode_tawaran: str
    umkm_asal: str | None
    barang: str
    kode_supplier: str | None
    catatan: str | None
    keputusan_manual: LabelManual | None
    created_at: datetime
    nilai_kriteria: dict[str, int]
    peringkat: int | None = None
    label_spk: LabelManual | None = None

    @model_validator(mode="before")
    @classmethod
    def _from_alternatif_instance(cls, data: Any) -> Any:
        if isinstance(data, dict) or not hasattr(data, "id_alternatif"):
            return data
        nilai_kriteria: dict[str, int] = {}
        for pen in getattr(data, "penilaian_list", None) or []:
            skala = getattr(pen, "skala", None)
            kriteria = getattr(skala, "kriteria", None) if skala is not None else None
            if kriteria is not None:
                nilai_kriteria[kriteria.kode_kriteria] = skala.nilai_skala
        hasil = getattr(data, "hasil_wp", None)
        peringkat = getattr(hasil, "peringkat", None) if hasil is not None else None
        label_spk = getattr(hasil, "label_spk", None) if hasil is not None else None
        return {
            "id_alternatif": data.id_alternatif,
            "kode_tawaran": data.kode_tawaran,
            "umkm_asal": data.umkm_asal,
            "barang": data.barang,
            "kode_supplier": data.kode_supplier,
            "catatan": data.catatan,
            "keputusan_manual": data.keputusan_manual,
            "created_at": data.created_at,
            "nilai_kriteria": nilai_kriteria,
            "peringkat": peringkat,
            "label_spk": label_spk,
        }


class BulkDefaultRequest(BaseModel):
    id_kriteria: int
    nilai_skala: int = Field(ge=1, le=5)
    only_missing: bool = True


class BulkDefaultResponse(BaseModel):
    kode_kriteria: str
    nilai_skala: int
    diisi: int
    dilewati: int


class ImportExcelSummary(BaseModel):
    kriteria_diimpor: int
    alternatif_baru: int
    alternatif_diperbarui: int
    baris_dilewati: int
