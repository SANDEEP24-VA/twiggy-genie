"""Pydantic schemas for authentication, user profiles, and /api/eval/token."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

DietType = Literal["veg", "jain", "eggetarian", "nonveg"]
CityType = Literal["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"]


def _normalize_allergens(value: list[str]) -> list[str]:
    cleaned: list[str] = []
    seen: set[str] = set()
    for item in value:
        norm = str(item).strip().lower()
        if not norm:
            raise ValueError("Allergen entries must be non-empty strings.")
        if norm not in seen:
            seen.add(norm)
            cleaned.append(norm)
    return cleaned


class SignupRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=1, max_length=120)
    city: CityType = "Bengaluru"
    diet: DietType = "veg"
    allergens: list[str] = Field(default_factory=list)
    delivery_address: str | None = Field(default=None, max_length=500)
    delivery_lat: float | None = Field(default=None, ge=-90.0, le=90.0)
    delivery_lng: float | None = Field(default=None, ge=-180.0, le=180.0)
    default_budget: int | None = Field(default=None, gt=0)

    @field_validator("allergens")
    @classmethod
    def validate_allergens(cls, v: list[str]) -> list[str]:
        return _normalize_allergens(v)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class AuthTokenResponse(BaseModel):
    token: str
    token_type: str = "bearer"
    expires_at: datetime


class EvalTokenRequest(BaseModel):
    """Exact competition contract for POST /api/eval/token."""

    diet: DietType
    allergens: list[str]
    city: CityType
    budget: int = Field(gt=0)

    @field_validator("allergens")
    @classmethod
    def validate_allergens(cls, v: list[str]) -> list[str]:
        return _normalize_allergens(v)


class EvalTokenResponse(BaseModel):
    """Exact competition contract: only {'token': '...'}."""

    model_config = ConfigDict(extra="forbid")

    token: str


class UserProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: str
    email: str | None
    is_eval: bool
    name: str
    delivery_address: str | None
    delivery_lat: float | None
    delivery_lng: float | None
    diet: DietType
    allergens: list[str]
    city: CityType
    default_budget: int | None


class UserProfileUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    delivery_address: str | None = Field(default=None, max_length=500)
    delivery_lat: float | None = Field(default=None, ge=-90.0, le=90.0)
    delivery_lng: float | None = Field(default=None, ge=-180.0, le=180.0)
    diet: DietType | None = None
    allergens: list[str] | None = None
    city: CityType | None = None
    default_budget: int | None = Field(default=None, gt=0)

    @field_validator("allergens")
    @classmethod
    def validate_allergens(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        return _normalize_allergens(v)
