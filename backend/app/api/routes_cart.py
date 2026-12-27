"""Cart API routes (M2.3)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from backend.app.api.deps import get_current_user
from backend.app.database.session import get_db
from backend.app.models.auth import User
from backend.app.schemas.cart import AddCartItemRequest, CartRead, UpdateCartItemRequest
from backend.app.services.cart_service import CartService

router = APIRouter(prefix="/api/cart", tags=["cart"])


@router.get("", response_model=CartRead)
def get_cart(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartRead:
    return CartService(db).get_cart(user)


@router.post("/items", response_model=CartRead, status_code=status.HTTP_201_CREATED)
def add_cart_item(
    payload: AddCartItemRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartRead:
    return CartService(db).add_item(user, payload)


@router.patch("/items/{item_id}", response_model=CartRead)
def update_cart_item(
    item_id: str,
    payload: UpdateCartItemRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartRead:
    return CartService(db).update_item(user, item_id, payload)


@router.delete("/items/{item_id}", response_model=CartRead)
def delete_cart_item(
    item_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartRead:
    return CartService(db).remove_item(user, item_id)
