"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed runtime settings; credentials are never hardcoded."""

    database_url: str = ""
    data_dir: Path = Path(__file__).resolve().parents[3]
    app_env: str = "development"
    app_host: str = "0.0.0.0"
    app_port: int = 8000
    token_ttl_hours: int = 24
    eval_token_ttl_hours: int = 4
    confirmation_ttl_seconds: int = 600
    avg_travel_speed_kmh: float = 25.0
    mcp_resource_url: str = "http://127.0.0.1:8000/mcp"
    mcp_allowed_hosts: list[str] = [
        "127.0.0.1:*",
        "localhost:*",
        "testserver",
        "testserver:*",
    ]
    mcp_allowed_origins: list[str] = [
        "http://127.0.0.1:*",
        "http://localhost:*",
        "https://127.0.0.1:*",
        "https://localhost:*",
    ]
    groq_api_key: str = ""
    groq_model: str = "openai/gpt-oss-120b"
    groq_timeout_seconds: float = 30.0
    groq_max_retries: int = 2
    mcp_server_url: str = "http://127.0.0.1:8000/mcp"
    agent_max_tool_steps: int = 8
    agent_max_history_messages: int = 20

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @field_validator("database_url", mode="before")
    @classmethod
    def _encode_at_in_password(cls, value: str) -> str:
        """Percent-encode unescaped '@' in the URL password so SQLAlchemy/Alembic parse hostnames correctly."""
        if not value or "://" not in value:
            return value
        scheme, rest = value.split("://", 1)
        authority, sep, path = rest.partition("/")
        if authority.count("@") > 1:
            userinfo, hostport = authority.rsplit("@", 1)
            if ":" in userinfo:
                user, pwd = userinfo.split(":", 1)
                userinfo = f"{user}:{pwd.replace('@', '%40')}"
            authority = f"{userinfo}@{hostport}"
            return f"{scheme}://{authority}{sep}{path}"
        return value


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
