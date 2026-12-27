"""Authentication, user profile, and evaluation token business logic."""

from __future__ import annotations

from datetime import timedelta

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from backend.app.core.security import (
    ensure_utc,
    generate_opaque_token,
    hash_password,
    hash_token,
    utcnow,
    verify_password,
)
from backend.app.database.config import get_settings
from backend.app.models.auth import AuthToken, User
from backend.app.repositories.auth_repo import AuthRepository
from backend.app.schemas.auth import (
    EvalTokenRequest,
    LoginRequest,
    SignupRequest,
    UserProfileResponse,
    UserProfileUpdateRequest,
)


class AuthService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = AuthRepository(db)
        self.settings = get_settings()

    def signup(self, payload: SignupRequest) -> tuple[User, str, AuthToken]:
        if self.repo.get_user_by_email(payload.email) is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists.",
            )
        user = self.repo.create_user_with_profile(
            email=payload.email,
            password_hash=hash_password(payload.password),
            is_eval=False,
            name=payload.name,
            diet=payload.diet,
            allergens=payload.allergens,
            city=payload.city,
            delivery_address=payload.delivery_address,
            delivery_lat=payload.delivery_lat,
            delivery_lng=payload.delivery_lng,
            default_budget=payload.default_budget,
        )
        raw_token = generate_opaque_token()
        expires_at = utcnow() + timedelta(hours=self.settings.token_ttl_hours)
        token_row = self.repo.create_token(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            is_eval=False,
            expires_at=expires_at,
        )
        self.db.commit()
        return user, raw_token, token_row

    def login(self, payload: LoginRequest) -> tuple[User, str, AuthToken]:
        user = self.repo.get_user_by_email(payload.email)
        if user is None or not user.password_hash or not verify_password(payload.password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password.",
            )
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User account is inactive.",
            )
        raw_token = generate_opaque_token()
        expires_at = utcnow() + timedelta(hours=self.settings.token_ttl_hours)
        token_row = self.repo.create_token(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            is_eval=False,
            expires_at=expires_at,
        )
        self.db.commit()
        return user, raw_token, token_row

    def create_eval_token(self, payload: EvalTokenRequest) -> str:
        """Create a fresh isolated evaluation user and return an opaque bearer token."""
        user = self.repo.create_user_with_profile(
            email=None,
            password_hash=None,
            is_eval=True,
            name="Eval User",
            diet=payload.diet,
            allergens=payload.allergens,
            city=payload.city,
            delivery_address=None,
            delivery_lat=None,
            delivery_lng=None,
            default_budget=payload.budget,
        )
        raw_token = generate_opaque_token()
        expires_at = utcnow() + timedelta(hours=self.settings.eval_token_ttl_hours)
        self.repo.create_token(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            is_eval=True,
            expires_at=expires_at,
        )
        self.db.commit()
        return raw_token

    def authenticate_bearer(self, raw_token: str) -> tuple[User, AuthToken]:
        token_row = self.repo.get_token_by_hash(hash_token(raw_token))
        if token_row is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid bearer token.",
            )
        if token_row.revoked_at is not None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Bearer token has been revoked.",
            )
        if ensure_utc(token_row.expires_at) <= utcnow():
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Bearer token has expired.",
            )
        if not token_row.user or not token_row.user.is_active:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User account is inactive.",
            )
        return token_row.user, token_row

    def logout(self, token_row: AuthToken) -> None:
        self.repo.revoke_token(token_row, utcnow())
        self.db.commit()

    def get_profile_response(self, user: User) -> UserProfileResponse:
        p = user.profile
        return UserProfileResponse(
            user_id=user.id,
            email=user.email,
            is_eval=user.is_eval,
            name=p.name,
            delivery_address=p.delivery_address,
            delivery_lat=p.delivery_lat,
            delivery_lng=p.delivery_lng,
            diet=p.diet,  # type: ignore[arg-type]
            allergens=list(p.allergens or []),
            city=p.city,  # type: ignore[arg-type]
            default_budget=p.default_budget,
        )

    def update_profile(self, user: User, payload: UserProfileUpdateRequest) -> UserProfileResponse:
        p = user.profile
        updates = payload.model_dump(exclude_unset=True)
        for field, value in updates.items():
            setattr(p, field, value)
        p.updated_at = utcnow()
        self.db.commit()
        self.db.refresh(p)
        return self.get_profile_response(user)
