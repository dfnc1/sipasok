from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

LabelKelas = Literal["Utama", "Cadangan", "Skip"]


class TrainRequest(BaseModel):
    random_state: int = Field(default=42, ge=0, le=999999)


class ClassMetricOut(BaseModel):
    precision: float
    recall: float
    f1: float
    support: int


class EvaluasiModelOut(BaseModel):
    id_evaluasi: int
    nama_model: str
    split_ratio: str
    random_state: int
    akurasi: float
    precision_macro: float
    recall_macro: float
    f1_macro: float
    per_class_metrics: dict[str, ClassMetricOut]
    confusion_matrix: list[list[int]]
    classes: list[str]
    akurasi_vs_manual: float | None
    manual_count: int
    feature_codes: list[str]
    is_active_model: bool
    trained_at: datetime


class ManualComparisonRow(BaseModel):
    kode_tawaran: str
    umkm_asal: str | None
    barang: str
    label_spk: str
    keputusan_manual: str
    prediksi_model: str
    cocok: bool


class EvaluasiListResponse(BaseModel):
    active_model: EvaluasiModelOut | None
    items: list[EvaluasiModelOut]
    manual_comparison: list[ManualComparisonRow]
    manual_match_count: int
    manual_total_count: int
    manual_accuracy: float | None


class SimulasiNIMRequest(BaseModel):
    nim_last4: str = Field(min_length=4, max_length=4)

    @field_validator("nim_last4")
    @classmethod
    def digits_only(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) != 4 or not cleaned.isdigit():
            raise ValueError("Masukkan tepat 4 digit terakhir NIM (angka).")
        return cleaned


class SimulasiNIMModelResult(BaseModel):
    nama_model: str
    akurasi: float
    precision_macro: float
    recall_macro: float
    f1_macro: float
    per_class_metrics: dict[str, ClassMetricOut]
    confusion_matrix: list[list[int]]
    classes: list[str]


class SimulasiNIMResponse(BaseModel):
    nim_last4: str
    random_state: int
    split_ratio: str
    train_size: int
    test_size: int
    feature_codes: list[str]
    models: list[SimulasiNIMModelResult]


class PredictRequest(BaseModel):
    nilai_kriteria: dict[str, int]

    @field_validator("nilai_kriteria")
    @classmethod
    def validate_values(cls, mapping: dict[str, int]) -> dict[str, int]:
        cleaned: dict[str, int] = {}
        for k, v in mapping.items():
            iv = int(v)
            if not (1 <= iv <= 5):
                raise ValueError(f"Nilai kriteria '{k}' harus di antara 1 sampai 5.")
            cleaned[k.strip().upper()] = iv
        return cleaned


class PredictResponse(BaseModel):
    label_prediksi: LabelKelas
    probabilitas: dict[str, float]
    model_aktif: str
    split_ratio: str
    feature_codes: list[str]
