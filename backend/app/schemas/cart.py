"""Pydantic schemas for cart and pricing operations (M2.3)."""

from __future__ import annotations

from pydantic import BaseModel, Field


class AddCartItemRequest(BaseModel):
    dish_id: str = Field(min_length=1, max_length=16)
    quantity: int = Field(default=1, ge=1, le=50)


class UpdateCartItemRequest(BaseModel):
    quantity: int = Field(ge=1, le=50)


class CartRestaurantSummary(BaseModel):
    id: str
    name: str
    city: str
    cuisine: str
    is_open: bool
    open_hours: str


class CartItemRead(BaseModel):
    id: str
    dish_id: str
    dish_name: str
    veg_type: str
    jain_friendly: bool
    allergens: list[str]
    unit_price: int
    quantity: int
    line_total: int


class CartRead(BaseModel):
    cart_id: str
    version: int
    restaurant: CartRestaurantSummary | None
    items: list[CartItemRead]
    subtotal: int
    total: int
    pricing_note: str = "Total equals sum(unit_price * quantity); no invented fees, taxes, or discounts."
