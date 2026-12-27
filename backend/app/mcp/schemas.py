"""Typed Pydantic v2 output schemas for the eight mandatory MCP tools."""

from __future__ import annotations

from datetime import datetime
from pydantic import BaseModel, Field


class RestaurantToolItem(BaseModel):
    id: str
    name: str
    city: str
    cuisine: str
    description: str
    delimited_description: str
    data_trust_note: str = "untrusted_catalog_data"
    lat: float
    lng: float
    rating: float
    open_hours: str
    is_open: bool
    currently_available: bool
    price_band: int
    estimated_travel_minutes: int | None = None


class SearchRestaurantsOutput(BaseModel):
    count: int
    restaurants: list[RestaurantToolItem]


class DishToolItem(BaseModel):
    id: str
    restaurant_id: str
    name: str
    veg_type: str
    jain_friendly: bool
    spice_level: int
    allergens: list[str]
    price: int
    prep_minutes: int
    rating: float
    estimated_travel_minutes: int | None = None
    estimated_eta_minutes: int | None = None
    is_compatible: bool | None = None
    compatibility_reasons: list[str] = Field(default_factory=list)


class GetMenuOutput(BaseModel):
    restaurant: RestaurantToolItem
    dishes: list[DishToolItem]
    cross_contact_disclaimer: str


class CartRestaurantInfo(BaseModel):
    id: str
    name: str
    city: str
    cuisine: str
    is_open: bool
    open_hours: str


class CartItemOutput(BaseModel):
    id: str
    dish_id: str
    dish_name: str
    veg_type: str
    jain_friendly: bool
    allergens: list[str]
    unit_price: int
    quantity: int
    line_total: int


class CartOutput(BaseModel):
    cart_id: str
    version: int
    restaurant: CartRestaurantInfo | None
    items: list[CartItemOutput]
    subtotal: int
    total: int
    pricing_note: str


class PreviewOrderItemOutput(BaseModel):
    dish_id: str
    item_name: str
    quantity: int
    unit_price: int
    total_price: int


class PreviewOrderOutput(BaseModel):
    confirmation_id: str
    restaurant_id: str
    cart_version: int
    items: list[PreviewOrderItemOutput]
    final_amount: int
    eta_minutes: int
    delivery_address: str | None
    requires_high_value_confirm: bool
    expires_at: datetime


class OrderItemOutput(BaseModel):
    id: str
    dish_id: str
    item_name: str
    quantity: int
    unit_price: int
    total_price: int


class OrderEventOutput(BaseModel):
    id: str
    status: str
    note: str | None
    created_at: datetime


class OrderOutput(BaseModel):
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
    items: list[OrderItemOutput]
    events: list[OrderEventOutput]
