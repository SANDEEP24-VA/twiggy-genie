"""Repository layer for idempotent catalog seeding and queries."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from backend.app.models.catalog import Dish, DishAllergen, Restaurant


class CatalogRepository:
    """Encapsulates database operations for restaurants, dishes, and allergens."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def count_restaurants(self) -> int:
        return self.db.scalar(select(func.count()).select_from(Restaurant)) or 0

    def count_dishes(self) -> int:
        return self.db.scalar(select(func.count()).select_from(Dish)) or 0

    def get_restaurant(self, restaurant_id: str) -> Restaurant | None:
        return self.db.get(Restaurant, restaurant_id)

    def get_dish(self, dish_id: str) -> Dish | None:
        stmt = (
            select(Dish)
            .options(selectinload(Dish.allergen_links), selectinload(Dish.restaurant))
            .where(Dish.id == dish_id)
        )
        return self.db.scalar(stmt)

    def list_restaurants(
        self,
        *,
        city: str | None = None,
        cuisine: str | None = None,
        min_rating: float | None = None,
        price_band: int | None = None,
    ) -> list[Restaurant]:
        stmt = select(Restaurant)
        if city:
            stmt = stmt.where(Restaurant.city == city)
        if cuisine:
            stmt = stmt.where(Restaurant.cuisine.ilike(cuisine))
        if min_rating is not None:
            stmt = stmt.where(Restaurant.rating >= min_rating)
        if price_band is not None:
            stmt = stmt.where(Restaurant.price_band == price_band)
        stmt = stmt.order_by(Restaurant.rating.desc(), Restaurant.id.asc())
        return list(self.db.scalars(stmt).all())

    def list_dishes_for_restaurant(self, restaurant_id: str) -> list[Dish]:
        stmt = (
            select(Dish)
            .options(selectinload(Dish.allergen_links))
            .where(Dish.restaurant_id == restaurant_id)
            .order_by(Dish.id.asc())
        )
        return list(self.db.scalars(stmt).all())

    def upsert_restaurant(self, data: dict) -> Restaurant:
        """Insert or update a restaurant by its original dataset ID."""
        existing = self.db.get(Restaurant, data["id"])
        if existing is None:
            record = Restaurant(**data)
            self.db.add(record)
            return record

        for field in (
            "name",
            "city",
            "cuisine",
            "description",
            "lat",
            "lng",
            "rating",
            "open_hours",
            "is_open",
            "price_band",
        ):
            setattr(existing, field, data[field])
        return existing

    def upsert_dish(self, data: dict) -> Dish:
        """Insert or update a dish and its normalized allergen links idempotently."""
        allergens = sorted({str(a).strip() for a in data.get("allergens", []) if str(a).strip()})
        dish_fields = {
            "id": data["id"],
            "restaurant_id": data["restaurant_id"],
            "name": data["name"],
            "veg_type": data["veg_type"],
            "jain_friendly": bool(data["jain_friendly"]),
            "spice_level": int(data["spice_level"]),
            "price": int(data["price"]),
            "prep_minutes": int(data["prep_minutes"]),
            "rating": float(data["rating"]),
        }

        existing = self.get_dish(data["id"])
        if existing is None:
            record = Dish(**dish_fields)
            record.allergen_links = [
                DishAllergen(dish_id=data["id"], allergen=a) for a in allergens
            ]
            self.db.add(record)
            return record

        for field, value in dish_fields.items():
            if field != "id":
                setattr(existing, field, value)

        current_allergens = {link.allergen for link in existing.allergen_links}
        target_allergens = set(allergens)
        if current_allergens != target_allergens:
            existing.allergen_links.clear()
            self.db.flush()
            for allergen in allergens:
                existing.allergen_links.append(
                    DishAllergen(dish_id=existing.id, allergen=allergen)
                )
        return existing
