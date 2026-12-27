"""Pydantic schemas for POST /api/agent/chat (M5)."""

from __future__ import annotations

from typing import Any
from pydantic import BaseModel, Field


class AgentChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    conversation_id: str | None = Field(default=None, max_length=36)


class ToolTraceEntry(BaseModel):
    tool_name: str
    status: str  # 'ok' | 'error' | 'blocked'
    summary: str
    data: dict[str, Any] = Field(default_factory=dict)


class PendingActionSummary(BaseModel):
    type: str
    stage: str
    restaurant_id: str | None = None
    cart_version: int | None = None
    final_amount: int | None = None
    eta_minutes: int | None = None
    requires_high_value_confirm: bool = False


class AgentChatResponse(BaseModel):
    conversation_id: str
    reply: str
    tool_trace: list[ToolTraceEntry] = Field(default_factory=list)
    pending_action: PendingActionSummary | None = None
