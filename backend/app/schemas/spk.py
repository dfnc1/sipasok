from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

JenisKriteria = Literal["benefit", "cost"]
LabelSPK = Literal["Utama", "Cadangan", "Skip"]


class SkalaInput(BaseModel):
    nilai_skala: int = Field(ge=1, le=5)
    keterangan: str = Field(min_length=1, max_length=150)

    @field_validator("keterangan")
    @classmethod
    def clean_ket(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Keterangan skala tidak boleh kosong.")
        return cleaned


class SkalaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_skala: int
    id_kriteria: int
    nilai_skala: int
    keterangan: str


class SkalaUpdate(BaseModel):
    keterangan: str = Field(min_length=1, max_length=150)

    @field_validator("keterangan")
    @classmethod
    def clean_ket(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Keterangan skala tidak boleh kosong.")
        return cleaned


class KriteriaCreate(BaseModel):
    kode_kriteria: str = Field(min_length=2, max_length=10)
    nama_kriteria: str = Field(min_length=2, max_length=100)
    jenis: JenisKriteria
    bobot: float = Field(gt=0)
    justifikasi: str | None = None
    is_active: bool = True
    skala: list[SkalaInput] = Field(min_length=5, max_length=5)

    @field_validator("kode_kriteria")
    @classmethod
    def normalize_kode(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if not cleaned or not all(ch.isalnum() or ch in "_-" for ch in cleaned):
            raise ValueError("Kode kriteria hanya boleh huruf dan angka (mis. C7).")
        return cleaned

    @field_validator("skala")
    @classmethod
    def validate_full_scale(cls, items: list[SkalaInput]) -> list[SkalaInput]:
        vals = sorted(item.nilai_skala for item in items)
        if vals != [1, 2, 3, 4, 5]:
            raise ValueError("Skala penilaian harus tepat berisi nilai 1, 2, 3, 4, dan 5.")
        return items


class KriteriaUpdate(BaseModel):
    nama_kriteria: str | None = Field(default=None, min_length=2, max_length=100)
    jenis: JenisKriteria | None = None
    bobot: float | None = Field(default=None, gt=0)
    justifikasi: str | None = None
    is_active: bool | None = None


class KriteriaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_kriteria: int
    kode_kriteria: str
    nama_kriteria: str
    jenis: JenisKriteria
    bobot: float
    justifikasi: str | None
    is_active: bool
    skala_list: list[SkalaOut] = []


class KriteriaNormInfo(BaseModel):
    id_kriteria: int
    kode_kriteria: str
    nama_kriteria: str
    jenis: JenisKriteria
    bobot: float
    bobot_norm: float


class WPItemOut(BaseModel):
    id_alternatif: int
    kode_tawaran: str
    umkm_asal: str | None
    barang: str
    kode_supplier: str | None
    nilai_kriteria: dict[str, int]
    vektor_s: float
    vektor_v: float
    peringkat: int
    label_spk: LabelSPK
    keputusan_manual: LabelSPK | None


class WPHasilResponse(BaseModel):
    kriteria_aktif: list[KriteriaNormInfo]
    ringkasan_label: dict[str, int]
    sum_vektor_v: float
    total_alternatif_terhitung: int
    total_alternatif_belum_lengkap: int
    items: list[WPItemOut]
