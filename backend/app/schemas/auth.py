from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

RoleType = Literal["admin", "penilai", "pimpinan"]


class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_user: int
    username: str
    nama_lengkap: str
    role: RoleType
    created_at: datetime


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=1, max_length=72)


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=8, max_length=72)
    nama_lengkap: str = Field(min_length=2, max_length=100)
    role: RoleType

    @field_validator("username")
    @classmethod
    def normalize_username(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not cleaned or not all(ch.isalnum() or ch in "._-" for ch in cleaned):
            raise ValueError(
                "Username hanya boleh huruf, angka, titik, garis bawah, atau strip."
            )
        return cleaned

    @field_validator("nama_lengkap")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Nama lengkap minimal 2 karakter.")
        return cleaned


class UserUpdate(BaseModel):
    nama_lengkap: str | None = Field(default=None, min_length=2, max_length=100)
    role: RoleType | None = None
    password: str | None = Field(default=None, min_length=8, max_length=72)

    @field_validator("nama_lengkap")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Nama lengkap minimal 2 karakter.")
        return cleaned
