"""Authentication, profile, and evaluation token routes (M2.1)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from backend.app.api.deps import get_auth_context, get_current_user
from backend.app.database.session import get_db
from backend.app.models.auth import AuthToken, User
from backend.app.schemas.auth import (
    AuthTokenResponse,
    EvalTokenRequest,
    EvalTokenResponse,
    LoginRequest,
    SignupRequest,
    UserProfileResponse,
    UserProfileUpdateRequest,
)
from backend.app.services.auth_service import AuthService

router = APIRouter(tags=["auth"])


@router.post("/api/auth/signup", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest, db: Session = Depends(get_db)) -> AuthTokenResponse:
    _, raw_token, token_row = AuthService(db).signup(payload)
    return AuthTokenResponse(token=raw_token, expires_at=token_row.expires_at)


@router.post("/api/auth/login", response_model=AuthTokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> AuthTokenResponse:
    _, raw_token, token_row = AuthService(db).login(payload)
    return AuthTokenResponse(token=raw_token, expires_at=token_row.expires_at)


@router.post("/api/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    auth_ctx: tuple[User, AuthToken] = Depends(get_auth_context),
    db: Session = Depends(get_db),
) -> None:
    _, token_row = auth_ctx
    AuthService(db).logout(token_row)


@router.post("/api/eval/token", response_model=EvalTokenResponse)
def create_eval_token(payload: EvalTokenRequest, db: Session = Depends(get_db)) -> EvalTokenResponse:
    raw_token = AuthService(db).create_eval_token(payload)
    return EvalTokenResponse(token=raw_token)


@router.get("/api/me", response_model=UserProfileResponse)
def get_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserProfileResponse:
    return AuthService(db).get_profile_response(current_user)


@router.patch("/api/me", response_model=UserProfileResponse)
def update_me(
    payload: UserProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserProfileResponse:
    return AuthService(db).update_profile(current_user, payload)
