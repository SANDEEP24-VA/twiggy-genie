"""FastAPI application entrypoint with integrated Streamable HTTP MCP server at /mcp."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from backend.app.api.routes_agent import router as agent_router
from backend.app.api.routes_auth import router as auth_router
from backend.app.api.routes_cart import router as cart_router
from backend.app.api.routes_catalog import router as catalog_router
from backend.app.api.routes_orders import router as orders_router
from backend.app.database.session import get_db
from backend.app.mcp.server import create_mcp_asgi_app, mcp_server
from backend.app.repositories.catalog_repo import CatalogRepository
from backend.app.schemas.catalog import HealthResponse


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Manage MCP Streamable HTTP session manager lifecycle cleanly."""
    async with mcp_server.session_manager.run():
        yield


app = FastAPI(
    title="Twiggy Genie API",
    version="0.4.0",
    description="AI-powered food commerce platform & MCP server for INDIA AI Open Round 2.",
    lifespan=lifespan,
)

app.include_router(auth_router)
app.include_router(catalog_router)
app.include_router(cart_router)
app.include_router(orders_router)
app.include_router(agent_router)


@app.get("/health", response_model=HealthResponse, tags=["system"])
def health_check(db: Session = Depends(get_db)) -> HealthResponse:
    """Verify API and PostgreSQL connectivity along with seeded catalog counts."""
    try:
        db.execute(text("SELECT 1"))
        repo = CatalogRepository(db)
        return HealthResponse(
            status="ok",
            database="connected",
            restaurants_count=repo.count_restaurants(),
            dishes_count=repo.count_dishes(),
        )
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database unavailable: {exc}") from exc


# Mount the Streamable HTTP MCP app at "/" with streamable_http_path="/mcp" after REST routes
# so /mcp works without 307 redirects and /health + /api/* remain unaffected.
app.mount("/", create_mcp_asgi_app())
