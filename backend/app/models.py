from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('admin', 'penilai', 'pimpinan')", name="ck_users_role"),
    )

    id_user: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(50), nullable=False, unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    nama_lengkap: Mapped[str] = mapped_column(String(100), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())

    penilaian_list: Mapped[list[Penilaian]] = relationship(back_populates="penilai")
    evaluasi_list: Mapped[list[EvaluasiModelML]] = relationship(back_populates="trainer")


class Kriteria(Base):
    __tablename__ = "kriteria"
    __table_args__ = (
        CheckConstraint("jenis IN ('benefit', 'cost')", name="ck_kriteria_jenis"),
        CheckConstraint("bobot > 0", name="ck_kriteria_bobot_positive"),
    )

    id_kriteria: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    kode_kriteria: Mapped[str] = mapped_column(String(10), nullable=False, unique=True, index=True)
    nama_kriteria: Mapped[str] = mapped_column(String(100), nullable=False)
    jenis: Mapped[str] = mapped_column(String(10), nullable=False)
    bobot: Mapped[float] = mapped_column(Float, nullable=False)
    justifikasi: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="1")

    skala_list: Mapped[list[SkalaPenilaian]] = relationship(
        back_populates="kriteria",
        cascade="all, delete-orphan",
        order_by="SkalaPenilaian.nilai_skala",
    )


class SkalaPenilaian(Base):
    __tablename__ = "skala_penilaian"
    __table_args__ = (
        CheckConstraint("nilai_skala BETWEEN 1 AND 5", name="ck_skala_nilai_range"),
        UniqueConstraint("id_kriteria", "nilai_skala", name="uq_skala_kriteria_nilai"),
    )

    id_skala: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    id_kriteria: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("kriteria.id_kriteria", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    nilai_skala: Mapped[int] = mapped_column(Integer, nullable=False)
    keterangan: Mapped[str] = mapped_column(String(150), nullable=False)

    kriteria: Mapped[Kriteria] = relationship(back_populates="skala_list")
    penilaian_list: Mapped[list[Penilaian]] = relationship(back_populates="skala")


class Alternatif(Base):
    __tablename__ = "alternatif"
    __table_args__ = (
        CheckConstraint(
            "keputusan_manual IS NULL OR keputusan_manual IN ('Utama', 'Cadangan', 'Skip')",
            name="ck_alternatif_keputusan_manual",
        ),
    )

    id_alternatif: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    kode_tawaran: Mapped[str] = mapped_column(String(20), nullable=False, unique=True, index=True)
    umkm_asal: Mapped[str | None] = mapped_column(String(30), nullable=True)
    barang: Mapped[str] = mapped_column(String(100), nullable=False)
    kode_supplier: Mapped[str | None] = mapped_column(String(20), nullable=True)
    catatan: Mapped[str | None] = mapped_column(Text, nullable=True)
    keputusan_manual: Mapped[str | None] = mapped_column(String(20), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())

    penilaian_list: Mapped[list[Penilaian]] = relationship(
        back_populates="alternatif",
        cascade="all, delete-orphan",
    )
    hasil_wp: Mapped[HasilWP | None] = relationship(
        back_populates="alternatif",
        cascade="all, delete-orphan",
        uselist=False,
    )


class Penilaian(Base):
    __tablename__ = "penilaian"
    __table_args__ = (
        UniqueConstraint("id_alternatif", "id_skala", name="uq_penilaian_alt_skala"),
    )

    id_penilaian: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    id_alternatif: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("alternatif.id_alternatif", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    id_skala: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("skala_penilaian.id_skala", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    id_penilai: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id_user", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    tanggal_nilai: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())

    alternatif: Mapped[Alternatif] = relationship(back_populates="penilaian_list")
    skala: Mapped[SkalaPenilaian] = relationship(back_populates="penilaian_list")
    penilai: Mapped[User] = relationship(back_populates="penilaian_list")


class HasilWP(Base):
    __tablename__ = "hasil_wp"
    __table_args__ = (
        CheckConstraint("label_spk IN ('Utama', 'Cadangan', 'Skip')", name="ck_hasil_wp_label"),
    )

    id_hasil: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    id_alternatif: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("alternatif.id_alternatif", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    vektor_s: Mapped[float] = mapped_column(Float, nullable=False)
    vektor_v: Mapped[float] = mapped_column(Float, nullable=False)
    peringkat: Mapped[int] = mapped_column(Integer, nullable=False)
    label_spk: Mapped[str] = mapped_column(String(20), nullable=False)
    hitung_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())

    alternatif: Mapped[Alternatif] = relationship(back_populates="hasil_wp")


class EvaluasiModelML(Base):
    __tablename__ = "evaluasi_model_ml"

    id_evaluasi: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    nama_model: Mapped[str] = mapped_column(String(50), nullable=False)
    split_ratio: Mapped[str] = mapped_column(String(10), nullable=False)
    random_state: Mapped[int] = mapped_column(Integer, nullable=False)
    akurasi: Mapped[float] = mapped_column(Float, nullable=False)
    precision_macro: Mapped[float] = mapped_column(Float, nullable=False)
    recall_macro: Mapped[float] = mapped_column(Float, nullable=False)
    f1_macro: Mapped[float] = mapped_column(Float, nullable=False)
    per_class_metrics_json: Mapped[str] = mapped_column(Text, nullable=False)
    confusion_matrix_json: Mapped[str] = mapped_column(Text, nullable=False)
    akurasi_vs_manual: Mapped[float | None] = mapped_column(Float, nullable=True)
    manual_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    feature_codes_json: Mapped[str] = mapped_column(Text, nullable=False)
    is_active_model: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="0")
    trained_by: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id_user", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    trained_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())

    trainer: Mapped[User] = relationship(back_populates="evaluasi_list")
