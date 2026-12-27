"""Discovery and menu service with ETA, Asia/Kolkata hours, and dietary/allergen filters."""

from __future__ import annotations

from datetime import datetime

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from backend.app.database.config import get_settings
from backend.app.models.auth import User
from backend.app.models.catalog import Dish, Restaurant
from backend.app.repositories.catalog_repo import CatalogRepository
from backend.app.schemas.catalog import (
    DishDiscoveryRead,
    RestaurantDiscoveryRead,
    RestaurantMenuResponse,
)
from backend.app.services.geo import (
    calculate_travel_minutes,
    is_restaurant_available,
    resolve_reference_coordinates,
)
from backend.app.services.safety_engine import check_dish_compatibility


class CatalogService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = CatalogRepository(db)
        self.settings = get_settings()

    def _user_coords_for_city(self, user: User | None, city: str) -> tuple[float, float] | None:
        if user is not None and user.profile is not None:
            if user.profile.delivery_lat is not None and user.profile.delivery_lng is not None:
                return user.profile.delivery_lat, user.profile.delivery_lng
            target_city = city or user.profile.city
            return resolve_reference_coordinates(city=target_city)
        if city:
            return resolve_reference_coordinates(city=city)
        return None

    def _to_restaurant_read(
        self,
        r: Restaurant,
        *,
        user: User | None,
        now_ist: datetime | None = None,
    ) -> RestaurantDiscoveryRead:
        coords = self._user_coords_for_city(user, r.city)
        travel = (
            calculate_travel_minutes(
                r.lat,
                r.lng,
                coords[0],
                coords[1],
                speed_kmh=self.settings.avg_travel_speed_kmh,
            )
            if coords
            else None
        )
        return RestaurantDiscoveryRead(
            id=r.id,
            name=r.name,
            city=r.city,
            cuisine=r.cuisine,
            description=r.description,
            lat=r.lat,
            lng=r.lng,
            rating=r.rating,
            open_hours=r.open_hours,
            is_open=r.is_open,
            price_band=r.price_band,
            currently_available=is_restaurant_available(r.is_open, r.open_hours, now_ist),
            estimated_travel_minutes=travel,
        )

    def list_restaurants(
        self,
        *,
        user: User | None,
        city: str | None = None,
        cuisine: str | None = None,
        min_rating: float | None = None,
        price_band: int | None = None,
        available_only: bool = False,
        max_travel_eta: int | None = None,
        now_ist: datetime | None = None,
    ) -> list[RestaurantDiscoveryRead]:
        rows = self.repo.list_restaurants(
            city=city,
            cuisine=cuisine,
            min_rating=min_rating,
            price_band=price_band,
        )
        results: list[RestaurantDiscoveryRead] = []
        for r in rows:
            item = self._to_restaurant_read(r, user=user, now_ist=now_ist)
            if available_only and not item.currently_available:
                continue
            if max_travel_eta is not None and (
                item.estimated_travel_minutes is None
                or item.estimated_travel_minutes > max_travel_eta
            ):
                continue
            results.append(item)
        return results

    def get_restaurant(
        self, restaurant_id: str, *, user: User | None, now_ist: datetime | None = None
    ) -> RestaurantDiscoveryRead:
        r = self.repo.get_restaurant(restaurant_id)
        if r is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Restaurant {restaurant_id} not found.",
            )
        return self._to_restaurant_read(r, user=user, now_ist=now_ist)

    def _to_dish_read(
        self,
        d: Dish,
        *,
        travel_minutes: int | None,
        diet: str | None,
        exclude_allergens: list[str],
    ) -> DishDiscoveryRead:
        eta = (d.prep_minutes + travel_minutes) if travel_minutes is not None else None
        is_compat: bool | None = None
        reasons: list[str] = []
        if diet is not None:
            compat = check_dish_compatibility(
                diet=diet,
                user_allergens=exclude_allergens,
                dish_veg_type=d.veg_type,
                dish_jain_friendly=d.jain_friendly,
                dish_allergens=d.allergens,
            )
            is_compat = compat.compatible
            reasons = compat.reasons
        elif exclude_allergens:
            compat = check_dish_compatibility(
                diet="nonveg",
                user_allergens=exclude_allergens,
                dish_veg_type=d.veg_type,
                dish_jain_friendly=d.jain_friendly,
                dish_allergens=d.allergens,
            )
            is_compat = compat.compatible
            reasons = compat.reasons

        return DishDiscoveryRead(
            id=d.id,
            restaurant_id=d.restaurant_id,
            name=d.name,
            veg_type=d.veg_type,
            jain_friendly=d.jain_friendly,
            spice_level=d.spice_level,
            allergens=d.allergens,
            price=d.price,
            prep_minutes=d.prep_minutes,
            rating=d.rating,
            estimated_travel_minutes=travel_minutes,
            estimated_eta_minutes=eta,
            is_compatible=is_compat,
            compatibility_reasons=reasons,
        )

    def get_menu(
        self,
        restaurant_id: str,
        *,
        user: User | None,
        max_price: int | None = None,
        diet: str | None = None,
        jain_friendly: bool | None = None,
        max_spice: int | None = None,
        exclude_allergens: list[str] | None = None,
        max_eta: int | None = None,
        now_ist: datetime | None = None,
    ) -> RestaurantMenuResponse:
        rest_read = self.get_restaurant(restaurant_id, user=user, now_ist=now_ist)
        dishes = self.repo.list_dishes_for_restaurant(restaurant_id)

        eff_diet = diet or (user.profile.diet if user and user.profile else None)
        eff_allergens = list(
            exclude_allergens
            if exclude_allergens is not None
            else (user.profile.allergens if user and user.profile else [])
        )

        filtered: list[DishDiscoveryRead] = []
        for d in dishes:
            if max_price is not None and d.price > max_price:
                continue
            if jain_friendly is True and not d.jain_friendly:
                continue
            if max_spice is not None and d.spice_level > max_spice:
                continue
            dish_read = self._to_dish_read(
                d,
                travel_minutes=rest_read.estimated_travel_minutes,
                diet=eff_diet,
                exclude_allergens=eff_allergens,
            )
            if (eff_diet is not None or eff_allergens) and dish_read.is_compatible is False:
                continue
            if max_eta is not None and (
                dish_read.estimated_eta_minutes is None
                or dish_read.estimated_eta_minutes > max_eta
            ):
                continue
            filtered.append(dish_read)

        return RestaurantMenuResponse(restaurant=rest_read, dishes=filtered)

    def get_dish(self, dish_id: str, *, user: User | None) -> DishDiscoveryRead:
        d = self.repo.get_dish(dish_id)
        if d is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Dish {dish_id} not found.",
            )
        coords = self._user_coords_for_city(user, d.restaurant.city)
        travel = (
            calculate_travel_minutes(
                d.restaurant.lat,
                d.restaurant.lng,
                coords[0],
                coords[1],
                speed_kmh=self.settings.avg_travel_speed_kmh,
            )
            if coords
            else None
        )
        eff_diet = user.profile.diet if user and user.profile else None
        eff_allergens = list(user.profile.allergens) if user and user.profile else []
        return self._to_dish_read(
            d,
            travel_minutes=travel,
            diet=eff_diet,
            exclude_allergens=eff_allergens,
        )
