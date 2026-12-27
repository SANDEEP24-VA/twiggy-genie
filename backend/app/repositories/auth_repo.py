"""Repository layer for users, profiles, and opaque auth tokens."""

from __future__ import annotations

from datetime import datetime
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.app.models.auth import AuthToken, User, UserProfile


class AuthRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_user_by_email(self, email: str) -> User | None:
        stmt = (
            select(User)
            .options(selectinload(User.profile))
            .where(User.email == email.lower())
        )
        return self.db.scalar(stmt)

    def get_user_by_id(self, user_id: str) -> User | None:
        stmt = select(User).options(selectinload(User.profile)).where(User.id == user_id)
        return self.db.scalar(stmt)

    def create_user_with_profile(
        self,
        *,
        email: str | None,
        password_hash: str | None,
        is_eval: bool,
        name: str,
        diet: str,
        allergens: list[str],
        city: str,
        delivery_address: str | None = None,
        delivery_lat: float | None = None,
        delivery_lng: float | None = None,
        default_budget: int | None = None,
    ) -> User:
        user = User(
            email=email.lower() if email else None,
            password_hash=password_hash,
            is_eval=is_eval,
            is_active=True,
        )
        profile = UserProfile(
            name=name,
            diet=diet,
            allergens=allergens,
            city=city,
            delivery_address=delivery_address,
            delivery_lat=delivery_lat,
            delivery_lng=delivery_lng,
            default_budget=default_budget,
        )
        user.profile = profile
        self.db.add(user)
        self.db.flush()
        return user

    def create_token(
        self,
        *,
        user_id: str,
        token_hash: str,
        is_eval: bool,
        expires_at: datetime,
    ) -> AuthToken:
        token = AuthToken(
            user_id=user_id,
            token_hash=token_hash,
            is_eval=is_eval,
            expires_at=expires_at,
        )
        self.db.add(token)
        self.db.flush()
        return token

    def get_token_by_hash(self, token_hash: str) -> AuthToken | None:
        stmt = (
            select(AuthToken)
            .options(selectinload(AuthToken.user).selectinload(User.profile))
            .where(AuthToken.token_hash == token_hash)
        )
        return self.db.scalar(stmt)

    def revoke_token(self, token: AuthToken, revoked_at: datetime) -> None:
        token.revoked_at = revoked_at
        self.db.flush()
