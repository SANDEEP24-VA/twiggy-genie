"""Repository layer for order confirmations, orders, items, and events."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.app.models.order import Order, OrderConfirmation


class OrderRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_confirmation(self, confirmation_id: str, *, for_update: bool = False) -> OrderConfirmation | None:
        stmt = select(OrderConfirmation).where(
            OrderConfirmation.confirmation_id == confirmation_id
        )
        if for_update:
            stmt = stmt.with_for_update()
        return self.db.scalar(stmt)

    def get_order_for_user(self, order_id: str, user_id: str) -> Order | None:
        stmt = (
            select(Order)
            .options(selectinload(Order.items), selectinload(Order.events))
            .where(Order.id == order_id, Order.user_id == user_id)
        )
        return self.db.scalar(stmt)

    def get_order_by_id(self, order_id: str) -> Order | None:
        stmt = (
            select(Order)
            .options(selectinload(Order.items), selectinload(Order.events))
            .where(Order.id == order_id)
        )
        return self.db.scalar(stmt)

    def list_orders_for_user(self, user_id: str) -> list[Order]:
        stmt = (
            select(Order)
            .options(selectinload(Order.items), selectinload(Order.events))
            .where(Order.user_id == user_id)
            .order_by(Order.created_at.desc())
        )
        return list(self.db.scalars(stmt).all())
