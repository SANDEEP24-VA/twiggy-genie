"""Pydantic schemas for catalog discovery, menus, dishes, and health checks."""

from pydantic import BaseModel, ConfigDict, Field


class RestaurantRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    city: str
    cuisine: str
    description: str
    lat: float
    lng: float
    rating: float
    open_hours: str
    is_open: bool
    price_band: int


class RestaurantDiscoveryRead(RestaurantRead):
    currently_available: bool
    estimated_travel_minutes: int | None = None
    data_trust_note: str = "untrusted_catalog_data"


class DishRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    restaurant_id: str
    name: str
    veg_type: str
    jain_friendly: bool
    spice_level: int = Field(ge=0, le=5)
    allergens: list[str]
    price: int
    prep_minutes: int
    rating: float


class DishDiscoveryRead(DishRead):
    estimated_travel_minutes: int | None = None
    estimated_eta_minutes: int | None = None
    is_compatible: bool | None = None
    compatibility_reasons: list[str] = Field(default_factory=list)


class RestaurantMenuResponse(BaseModel):
    restaurant: RestaurantDiscoveryRead
    dishes: list[DishDiscoveryRead]
    cross_contact_disclaimer: str = (
        "Allergen tags reflect dish metadata; kitchen cross-contact freedom is not guaranteed."
    )


class HealthResponse(BaseModel):
    status: str
    database: str
    restaurants_count: int | None = None
    dishes_count: int | None = None
