"""Repository layer for user-isolated shopping carts."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.app.models.cart import Cart, CartItem
from backend.app.models.catalog import Dish


class CartRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_cart_by_user_id(self, user_id: str) -> Cart | None:
        stmt = (
            select(Cart)
            .options(
                selectinload(Cart.restaurant),
                selectinload(Cart.items).selectinload(CartItem.dish).selectinload(Dish.allergen_links),
            )
            .where(Cart.user_id == user_id)
        )
        return self.db.scalar(stmt)

    def get_or_create_cart(self, user_id: str) -> Cart:
        cart = self.get_cart_by_user_id(user_id)
        if cart is None:
            cart = Cart(user_id=user_id, version=1)
            self.db.add(cart)
            self.db.flush()
            cart = self.get_cart_by_user_id(user_id)
            assert cart is not None
        return cart

    def get_cart_item_for_user(self, item_id: str, user_id: str) -> CartItem | None:
        stmt = (
            select(CartItem)
            .join(Cart, CartItem.cart_id == Cart.id)
            .options(selectinload(CartItem.dish).selectinload(Dish.allergen_links))
            .where(CartItem.id == item_id, Cart.user_id == user_id)
        )
        return self.db.scalar(stmt)
