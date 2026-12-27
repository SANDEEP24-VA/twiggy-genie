"""Authenticated AI Agent chat endpoint (M5)."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from backend.app.api.deps import get_bearer_and_user
from backend.app.database.session import get_db
from backend.app.models.auth import User
from backend.app.schemas.agent import AgentChatRequest, AgentChatResponse
from backend.app.services.agent_service import AgentService

router = APIRouter(prefix="/api/agent", tags=["agent"])


@router.post("/chat", response_model=AgentChatResponse)
async def agent_chat(
    payload: AgentChatRequest,
    auth_info: tuple[User, str] = Depends(get_bearer_and_user),
    db: Session = Depends(get_db),
) -> AgentChatResponse:
    user, raw_token = auth_info
    return await AgentService(db).chat(
        user=user,
        bearer_token=raw_token,
        payload=payload,
    )
