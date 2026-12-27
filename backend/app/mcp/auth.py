"""SDK-compatible Bearer TokenVerifier backed by M2 auth_tokens (SHA-256)."""

from __future__ import annotations

import anyio
from fastapi import HTTPException
from mcp.server.auth.middleware.auth_context import get_access_token
from mcp.server.auth.provider import AccessToken, TokenVerifier

from backend.app.core.security import ensure_utc
from backend.app.database.session import get_session_factory
from backend.app.services.auth_service import AuthService


class TwiggyTokenVerifier(TokenVerifier):
    """Verify opaque bearer tokens against PostgreSQL auth_tokens without blocking the event loop."""

    def _verify_sync(self, token: str) -> AccessToken | None:
        if not token or not token.strip():
            return None
        session_factory = get_session_factory()
        with session_factory() as db:
            try:
                user, token_row = AuthService(db).authenticate_bearer(token)
            except HTTPException:
                return None
            return AccessToken(
                token=token,
                client_id=user.id,
                scopes=["mcp:tools"],
                expires_at=int(ensure_utc(token_row.expires_at).timestamp()),
                subject=user.id,
            )

    async def verify_token(self, token: str) -> AccessToken | None:
        return await anyio.to_thread.run_sync(self._verify_sync, token)


def get_authenticated_user_id() -> str:
    """Read request-scoped authenticated user_id from MCP SDK auth_context_var."""
    access_token = get_access_token()
    if access_token is None or not access_token.subject:
        raise PermissionError("authentication_error: Missing or unauthenticated MCP request context.")
    return access_token.subject
