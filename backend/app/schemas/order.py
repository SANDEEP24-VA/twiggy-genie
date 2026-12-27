"""Pydantic schemas for order preview, placement, tracking, and cancellation (M2.4)."""

from __future__ import annotations

from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class OrderPreviewRequest(BaseModel):
    delivery_address: str | None = Field(default=None, max_length=500)
    delivery_lat: float | None = Field(default=None, ge=-90.0, le=90.0)
    delivery_lng: float | None = Field(default=None, ge=-180.0, le=180.0)
    max_budget: int | None = Field(default=None, gt=0)


class OrderPreviewItem(BaseModel):
    dish_id: str
    item_name: str
    quantity: int
    unit_price: int
    total_price: int


class OrderPreviewResponse(BaseModel):
    confirmation_id: str
    restaurant_id: str
    cart_version: int
    items: list[OrderPreviewItem]
    final_amount: int
    eta_minutes: int
    delivery_address: str | None
    requires_high_value_confirm: bool
    expires_at: datetime


class PlaceOrderRequest(BaseModel):
    confirmation_id: str = Field(min_length=1, max_length=128)
    recipient_name: str | None = Field(default=None, max_length=120)
    delivery_address: str | None = Field(default=None, max_length=500)
    max_budget: int | None = Field(default=None, gt=0)
    high_value_confirmed: bool = False


class CancelOrderRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=300)


class OrderItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    dish_id: str
    item_name: str
    quantity: int
    unit_price: int
    total_price: int


class OrderEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    status: str
    note: str | None
    created_at: datetime


class OrderRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    restaurant_id: str
    confirmation_id: str
    status: str
    total_price: int
    eta_minutes: int
    delivery_address: str | None
    recipient_name: str | None
    created_at: datetime
    updated_at: datetime
    items: list[OrderItemRead]
    events: list[OrderEventRead]
