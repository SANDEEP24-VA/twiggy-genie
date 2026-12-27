"""FastAPI authentication dependencies."""

from __future__ import annotations

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from backend.app.database.session import get_db
from backend.app.models.auth import AuthToken, User
from backend.app.services.auth_service import AuthService

_bearer_scheme = HTTPBearer(auto_error=False)


def get_auth_context(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
) -> tuple[User, AuthToken]:
    """Authenticate Authorization: Bearer <token> and return (user, token_row)."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer authentication token.",
        )
    return AuthService(db).authenticate_bearer(credentials.credentials)


def get_current_user(
    auth_ctx: tuple[User, AuthToken] = Depends(get_auth_context),
) -> User:
    """Return the authenticated User derived exclusively from the bearer token."""
    return auth_ctx[0]


def get_bearer_and_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
) -> tuple[User, str]:
    """Authenticate Bearer token and return (user, raw_bearer_token) per request."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer authentication token.",
        )
    user, _ = AuthService(db).authenticate_bearer(credentials.credentials)
    return user, credentials.credentials


def get_optional_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    """Authenticate Bearer token if provided; return None when anonymous."""
    if credentials is None:
        return None
    if credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authorization header.",
        )
    user, _ = AuthService(db).authenticate_bearer(credentials.credentials)
    return user
