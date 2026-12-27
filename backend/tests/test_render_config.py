"""Unit tests for Render deployment configuration: DATABASE_URL normalization & MCP host security."""

from __future__ import annotations

from backend.app.database.config import Settings


def test_database_url_normalization_for_psycopg3() -> None:
    s1 = Settings(database_url="postgres://user:p%40ss@db.render.internal:5432/twiggy_genie?sslmode=require")
    assert s1.database_url == "postgresql+psycopg://user:p%40ss@db.render.internal:5432/twiggy_genie?sslmode=require"

    s2 = Settings(database_url="postgresql://user:raw@pass@host:5432/twiggy_genie")
    assert s2.database_url == "postgresql+psycopg://user:raw%40pass@host:5432/twiggy_genie"

    # Preserve explicit dialects and SQLite URLs
    s3 = Settings(database_url="postgresql+psycopg://user:pass@localhost:5432/db")
    assert s3.database_url == "postgresql+psycopg://user:pass@localhost:5432/db"

    s4 = Settings(database_url="sqlite:///./test.db")
    assert s4.database_url == "sqlite:///./test.db"


def test_mcp_allowed_hosts_and_origins_built_from_public_hosts() -> None:
    s = Settings(
        public_api_host="twiggy-genie-api.onrender.com",
        public_frontend_host="twiggy-genie-web.onrender.com",
    )
    assert "twiggy-genie-api.onrender.com" in s.mcp_allowed_hosts
    assert "twiggy-genie-api.onrender.com:*" in s.mcp_allowed_hosts
    assert "127.0.0.1:*" in s.mcp_allowed_hosts
    assert "https://twiggy-genie-api.onrender.com" in s.mcp_allowed_origins
    assert "https://twiggy-genie-web.onrender.com" in s.mcp_allowed_origins
    assert s.mcp_resource_url == "https://twiggy-genie-api.onrender.com/mcp"
    assert "*" not in s.mcp_allowed_hosts
