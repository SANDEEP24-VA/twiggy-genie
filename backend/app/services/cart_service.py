"""Cart and pricing business service with deterministic dietary & allergen guardrails."""

from __future__ import annotations

from datetime import datetime

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from backend.app.core.security import utcnow
from backend.app.models.auth import User
from backend.app.models.cart import Cart, CartItem
from backend.app.repositories.cart_repo import CartRepository
from backend.app.repositories.catalog_repo import CatalogRepository
from backend.app.schemas.cart import (
    AddCartItemRequest,
    CartItemRead,
    CartRead,
    CartRestaurantSummary,
    UpdateCartItemRequest,
)
from backend.app.services.geo import is_restaurant_available
from backend.app.services.safety_engine import check_dish_compatibility


class CartService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.cart_repo = CartRepository(db)
        self.catalog_repo = CatalogRepository(db)

    def _serialize_cart(self, cart: Cart) -> CartRead:
        items_out: list[CartItemRead] = []
        subtotal = 0
        for item in cart.items:
            line_total = item.dish.price * item.quantity
            subtotal += line_total
            items_out.append(
                CartItemRead(
                    id=item.id,
                    dish_id=item.dish_id,
                    dish_name=item.dish.name,
                    veg_type=item.dish.veg_type,
                    jain_friendly=item.dish.jain_friendly,
                    allergens=item.dish.allergens,
                    unit_price=item.dish.price,
                    quantity=item.quantity,
                    line_total=line_total,
                )
            )
        rest_summary = (
            CartRestaurantSummary(
                id=cart.restaurant.id,
                name=cart.restaurant.name,
                city=cart.restaurant.city,
                cuisine=cart.restaurant.cuisine,
                is_open=cart.restaurant.is_open,
                open_hours=cart.restaurant.open_hours,
            )
            if cart.restaurant is not None
            else None
        )
        return CartRead(
            cart_id=cart.id,
            version=cart.version,
            restaurant=rest_summary,
            items=items_out,
            subtotal=subtotal,
            total=subtotal,
        )

    def get_cart(self, user: User) -> CartRead:
        cart = self.cart_repo.get_or_create_cart(user.id)
        self.db.commit()
        return self._serialize_cart(cart)

    def add_item(
        self,
        user: User,
        payload: AddCartItemRequest,
        *,
        now_ist: datetime | None = None,
    ) -> CartRead:
        dish = self.catalog_repo.get_dish(payload.dish_id)
        if dish is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Dish {payload.dish_id} not found.",
            )

        if not is_restaurant_available(dish.restaurant.is_open, dish.restaurant.open_hours, now_ist):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Restaurant {dish.restaurant.name} ({dish.restaurant.id}) is currently closed.",
            )

        compat = check_dish_compatibility(
            diet=user.profile.diet,
            user_allergens=list(user.profile.allergens or []),
            dish_veg_type=dish.veg_type,
            dish_jain_friendly=dish.jain_friendly,
            dish_allergens=dish.allergens,
        )
        if not compat.compatible:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail={
                    "code": "DIETARY_OR_ALLERGEN_CONFLICT",
                    "dish_id": dish.id,
                    "reasons": compat.reasons,
                },
            )

        cart = self.cart_repo.get_or_create_cart(user.id)
        if cart.restaurant_id is not None and cart.restaurant_id != dish.restaurant_id and cart.items:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Cart already contains items from restaurant {cart.restaurant_id}. "
                    "Clear your cart before ordering from another restaurant."
                ),
            )

        cart.restaurant_id = dish.restaurant_id
        existing_item = next((i for i in cart.items if i.dish_id == dish.id), None)
        if existing_item is not None:
            new_qty = existing_item.quantity + payload.quantity
            if new_qty > 50:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="Maximum quantity per dish is 50.",
                )
            existing_item.quantity = new_qty
        else:
            cart.items.append(CartItem(cart_id=cart.id, dish_id=dish.id, quantity=payload.quantity))

        cart.version += 1
        cart.updated_at = utcnow()
        self.db.commit()
        self.db.expire_all()
        refreshed = self.cart_repo.get_or_create_cart(user.id)
        return self._serialize_cart(refreshed)

    def update_item(
        self,
        user: User,
        item_id: str,
        payload: UpdateCartItemRequest,
    ) -> CartRead:
        item = self.cart_repo.get_cart_item_for_user(item_id, user.id)
        if item is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Cart item {item_id} not found.",
            )
        compat = check_dish_compatibility(
            diet=user.profile.diet,
            user_allergens=list(user.profile.allergens or []),
            dish_veg_type=item.dish.veg_type,
            dish_jain_friendly=item.dish.jain_friendly,
            dish_allergens=item.dish.allergens,
        )
        if not compat.compatible:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail={
                    "code": "DIETARY_OR_ALLERGEN_CONFLICT",
                    "dish_id": item.dish_id,
                    "reasons": compat.reasons,
                },
            )
        item.quantity = payload.quantity
        cart = self.cart_repo.get_or_create_cart(user.id)
        cart.version += 1
        cart.updated_at = utcnow()
        self.db.commit()
        self.db.expire_all()
        refreshed = self.cart_repo.get_or_create_cart(user.id)
        return self._serialize_cart(refreshed)

    def remove_item(self, user: User, item_id: str) -> CartRead:
        item = self.cart_repo.get_cart_item_for_user(item_id, user.id)
        if item is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Cart item {item_id} not found.",
            )
        cart = self.cart_repo.get_or_create_cart(user.id)
        cart.items = [i for i in cart.items if i.id != item_id]
        self.db.delete(item)
        self.db.flush()
        if not cart.items:
            cart.restaurant_id = None
        cart.version += 1
        cart.updated_at = utcnow()
        self.db.commit()
        self.db.expire_all()
        refreshed = self.cart_repo.get_or_create_cart(user.id)
        return self._serialize_cart(refreshed)
