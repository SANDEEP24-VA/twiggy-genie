"""Restaurant discovery and menu API routes (M2.2)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from backend.app.api.deps import get_optional_current_user
from backend.app.database.session import get_db
from backend.app.models.auth import User
from backend.app.schemas.auth import CityType, DietType
from backend.app.schemas.catalog import (
    DishDiscoveryRead,
    RestaurantDiscoveryRead,
    RestaurantMenuResponse,
)
from backend.app.services.catalog_service import CatalogService

router = APIRouter(tags=["catalog"])


@router.get("/api/restaurants", response_model=list[RestaurantDiscoveryRead])
def list_restaurants(
    city: CityType | None = None,
    cuisine: str | None = None,
    min_rating: float | None = Query(default=None, ge=0.0, le=5.0),
    price_band: int | None = Query(default=None, ge=1, le=4),
    available_only: bool = False,
    max_travel_eta: int | None = Query(default=None, gt=0),
    user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> list[RestaurantDiscoveryRead]:
    return CatalogService(db).list_restaurants(
        user=user,
        city=city,
        cuisine=cuisine,
        min_rating=min_rating,
        price_band=price_band,
        available_only=available_only,
        max_travel_eta=max_travel_eta,
    )


@router.get("/api/restaurants/{restaurant_id}", response_model=RestaurantDiscoveryRead)
def get_restaurant(
    restaurant_id: str,
    user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> RestaurantDiscoveryRead:
    return CatalogService(db).get_restaurant(restaurant_id, user=user)


@router.get("/api/restaurants/{restaurant_id}/menu", response_model=RestaurantMenuResponse)
def get_restaurant_menu(
    restaurant_id: str,
    max_price: int | None = Query(default=None, gt=0),
    diet: DietType | None = None,
    jain_friendly: bool | None = None,
    max_spice: int | None = Query(default=None, ge=0, le=5),
    exclude_allergen: list[str] | None = Query(default=None),
    max_eta: int | None = Query(default=None, gt=0),
    user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> RestaurantMenuResponse:
    return CatalogService(db).get_menu(
        restaurant_id,
        user=user,
        max_price=max_price,
        diet=diet,
        jain_friendly=jain_friendly,
        max_spice=max_spice,
        exclude_allergens=exclude_allergen,
        max_eta=max_eta,
    )


@router.get("/api/dishes/{dish_id}", response_model=DishDiscoveryRead)
def get_dish(
    dish_id: str,
    user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> DishDiscoveryRead:
    return CatalogService(db).get_dish(dish_id, user=user)
