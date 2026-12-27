"""Order preview, atomic placement, cancellation, and deterministic lifecycle simulator."""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import update
from sqlalchemy.orm import Session

from backend.app.core.security import ensure_utc, utcnow
from backend.app.database.config import get_settings
from backend.app.models.auth import User
from backend.app.models.order import Order, OrderConfirmation, OrderEvent, OrderItem
from backend.app.repositories.cart_repo import CartRepository
from backend.app.repositories.order_repo import OrderRepository
from backend.app.schemas.order import (
    CancelOrderRequest,
    OrderPreviewItem,
    OrderPreviewRequest,
    OrderPreviewResponse,
    OrderRead,
    PlaceOrderRequest,
)
from backend.app.services.geo import (
    calculate_travel_minutes,
    is_restaurant_available,
    resolve_reference_coordinates,
)
from backend.app.services.safety_engine import check_budget, check_dish_compatibility

ORDER_LIFECYCLE = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]
CANCELLABLE_STATUSES = frozenset({"PLACED", "ACCEPTED"})


class OrderService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.cart_repo = CartRepository(db)
        self.order_repo = OrderRepository(db)
        self.settings = get_settings()

    def preview_order(
        self,
        user: User,
        payload: OrderPreviewRequest,
        *,
        now_ist: datetime | None = None,
    ) -> OrderPreviewResponse:
        cart = self.cart_repo.get_cart_by_user_id(user.id)
        if cart is None or not cart.items or cart.restaurant is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot preview order with an empty cart.",
            )

        rest = cart.restaurant
        if not is_restaurant_available(rest.is_open, rest.open_hours, now_ist):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Restaurant {rest.name} ({rest.id}) is currently closed.",
            )

        snapshot: list[dict] = []
        preview_items: list[OrderPreviewItem] = []
        final_amount = 0
        max_prep = 0

        for item in cart.items:
            dish = item.dish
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
            line_total = dish.price * item.quantity
            final_amount += line_total
            max_prep = max(max_prep, dish.prep_minutes)
            entry = {
                "dish_id": dish.id,
                "item_name": dish.name,
                "quantity": item.quantity,
                "unit_price": dish.price,
                "total_price": line_total,
            }
            snapshot.append(entry)
            preview_items.append(OrderPreviewItem(**entry))

        budget_check = check_budget(
            total_amount=final_amount,
            default_budget=user.profile.default_budget,
            active_max_budget=payload.max_budget,
        )
        if not budget_check.within_budget:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail={
                    "code": "BUDGET_EXCEEDED",
                    "total_amount": final_amount,
                    "budget": budget_check.effective_budget,
                    "reason": budget_check.reason,
                },
            )

        lat = payload.delivery_lat if payload.delivery_lat is not None else user.profile.delivery_lat
        lng = payload.delivery_lng if payload.delivery_lng is not None else user.profile.delivery_lng
        ref_lat, ref_lng = resolve_reference_coordinates(
            city=user.profile.city,
            delivery_lat=lat,
            delivery_lng=lng,
        )
        travel = calculate_travel_minutes(
            rest.lat,
            rest.lng,
            ref_lat,
            ref_lng,
            speed_kmh=self.settings.avg_travel_speed_kmh,
        )
        eta_minutes = max_prep + travel
        delivery_address = (
            payload.delivery_address
            if payload.delivery_address is not None
            else user.profile.delivery_address
        )

        confirmation_id = secrets.token_urlsafe(32)
        expires_at = utcnow() + timedelta(seconds=self.settings.confirmation_ttl_seconds)
        conf = OrderConfirmation(
            confirmation_id=confirmation_id,
            user_id=user.id,
            restaurant_id=rest.id,
            cart_id=cart.id,
            cart_version=cart.version,
            cart_snapshot=snapshot,
            final_amount=final_amount,
            eta_minutes=eta_minutes,
            delivery_address=delivery_address,
            delivery_lat=lat,
            delivery_lng=lng,
            requires_high_value_confirm=final_amount > 2000,
            expires_at=expires_at,
        )
        self.db.add(conf)
        self.db.commit()

        return OrderPreviewResponse(
            confirmation_id=confirmation_id,
            restaurant_id=rest.id,
            cart_version=cart.version,
            items=preview_items,
            final_amount=final_amount,
            eta_minutes=eta_minutes,
            delivery_address=delivery_address,
            requires_high_value_confirm=conf.requires_high_value_confirm,
            expires_at=expires_at,
        )

    def place_order(
        self,
        user: User,
        payload: PlaceOrderRequest,
        *,
        now_ist: datetime | None = None,
    ) -> OrderRead:
        conf = self.order_repo.get_confirmation(payload.confirmation_id, for_update=True)
        if conf is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Invalid confirmation_id.",
            )
        if conf.user_id != user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Confirmation does not belong to the authenticated user.",
            )
        if conf.consumed_at is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Confirmation has already been used.",
            )
        if ensure_utc(conf.expires_at) <= utcnow():
            raise HTTPException(
                status_code=status.HTTP_410_GONE,
                detail="Confirmation has expired. Please preview your order again.",
            )
        if conf.requires_high_value_confirm and not payload.high_value_confirmed:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Orders above ₹2,000 require explicit high_value_confirmed=true.",
            )
        if payload.delivery_address is not None and payload.delivery_address != conf.delivery_address:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Delivery address changed after preview. Please preview your order again.",
            )
        if (
            payload.delivery_address is None
            and ensure_utc(user.profile.updated_at) > ensure_utc(conf.created_at)
            and user.profile.delivery_address != conf.delivery_address
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="User delivery address changed after preview. Please preview your order again.",
            )

        cart = self.cart_repo.get_cart_by_user_id(user.id)
        if cart is None or cart.id != conf.cart_id or not cart.items or cart.restaurant is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cart is empty or no longer matches the previewed order.",
            )
        if cart.version != conf.cart_version:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cart was modified after preview. Please preview your order again.",
            )

        recalculated_total = 0
        current_snapshot: list[dict] = []
        for item in cart.items:
            if item.dish is None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Dish {item.dish_id} is no longer available.",
                )
            line_total = item.dish.price * item.quantity
            recalculated_total += line_total
            current_snapshot.append(
                {
                    "dish_id": item.dish_id,
                    "item_name": item.dish.name,
                    "quantity": item.quantity,
                    "unit_price": item.dish.price,
                    "total_price": line_total,
                }
            )
        if current_snapshot != conf.cart_snapshot or recalculated_total != conf.final_amount:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cart contents or dish prices changed after preview. Please preview again.",
            )

        budget_check = check_budget(
            total_amount=recalculated_total,
            default_budget=user.profile.default_budget,
            active_max_budget=payload.max_budget,
        )
        if not budget_check.within_budget:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail={
                    "code": "BUDGET_EXCEEDED",
                    "total_amount": recalculated_total,
                    "budget": budget_check.effective_budget,
                    "reason": budget_check.reason,
                },
            )

        if not is_restaurant_available(cart.restaurant.is_open, cart.restaurant.open_hours, now_ist):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Restaurant {cart.restaurant.name} ({cart.restaurant.id}) is currently closed.",
            )

        for item in cart.items:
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

        # Atomic single-use claim guards against concurrent placement races (e.g. SQLite/Postgres).
        now = utcnow()
        claim_stmt = (
            update(OrderConfirmation)
            .where(
                OrderConfirmation.confirmation_id == conf.confirmation_id,
                OrderConfirmation.consumed_at.is_(None),
            )
            .values(consumed_at=now)
        )
        res = self.db.execute(claim_stmt)
        if res.rowcount != 1:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Confirmation has already been consumed.",
            )

        order = Order(
            user_id=user.id,
            restaurant_id=conf.restaurant_id,
            confirmation_id=conf.confirmation_id,
            status="PLACED",
            total_price=conf.final_amount,
            eta_minutes=conf.eta_minutes,
            delivery_address=conf.delivery_address,
            recipient_name=payload.recipient_name or user.profile.name,
            created_at=now,
            updated_at=now,
        )
        for entry in conf.cart_snapshot:
            order.items.append(
                OrderItem(
                    dish_id=entry["dish_id"],
                    item_name=entry["item_name"],
                    quantity=entry["quantity"],
                    unit_price=entry["unit_price"],
                    total_price=entry["total_price"],
                )
            )
        order.events.append(OrderEvent(status="PLACED", note="Order placed via verified confirmation."))
        self.db.add(order)

        # Clear cart in the same transaction
        for cart_item in list(cart.items):
            self.db.delete(cart_item)
        cart.restaurant_id = None
        cart.version += 1
        cart.updated_at = now

        self.db.commit()
        created = self.order_repo.get_order_for_user(order.id, user.id)
        assert created is not None
        return OrderRead.model_validate(created)

    def list_orders(self, user: User) -> list[OrderRead]:
        orders = self.order_repo.list_orders_for_user(user.id)
        return [OrderRead.model_validate(o) for o in orders]

    def get_order(self, user: User, order_id: str) -> OrderRead:
        order = self.order_repo.get_order_for_user(order_id, user.id)
        if order is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Order {order_id} not found.",
            )
        return OrderRead.model_validate(order)

    def cancel_order(
        self, user: User, order_id: str, payload: CancelOrderRequest | None = None
    ) -> OrderRead:
        order = self.order_repo.get_order_for_user(order_id, user.id)
        if order is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Order {order_id} not found.",
            )
        if order.status not in CANCELLABLE_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Order in status '{order.status}' cannot be cancelled.",
            )
        now = utcnow()
        order.status = "CANCELLED"
        order.updated_at = now
        reason = payload.reason if payload and payload.reason else "Cancelled by user."
        order.events.append(OrderEvent(status="CANCELLED", note=reason, created_at=now))
        self.db.commit()
        refreshed = self.order_repo.get_order_for_user(order.id, user.id)
        assert refreshed is not None
        return OrderRead.model_validate(refreshed)


class OrderSimulatorService:
    """Deterministic order lifecycle simulator with manual tick support."""

    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = OrderRepository(db)

    def tick(self, order_id: str, *, note: str | None = None) -> OrderRead:
        order = self.repo.get_order_by_id(order_id)
        if order is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Order {order_id} not found.",
            )
        if order.status == "CANCELLED":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cancelled orders cannot advance.",
            )
        if order.status == "DELIVERED":
            return OrderRead.model_validate(order)

        idx = ORDER_LIFECYCLE.index(order.status)
        next_status = ORDER_LIFECYCLE[idx + 1]
        now = utcnow()
        order.status = next_status
        order.updated_at = now
        order.events.append(
            OrderEvent(
                status=next_status,
                note=note or f"Simulator transitioned order to {next_status}.",
                created_at=now,
            )
        )
        self.db.commit()
        refreshed = self.repo.get_order_by_id(order.id)
        assert refreshed is not None
        return OrderRead.model_validate(refreshed)
