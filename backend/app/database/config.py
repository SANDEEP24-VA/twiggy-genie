"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from pydantic import field_validator, model_validator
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
    public_api_host: str = ""
    public_frontend_host: str = ""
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
    agent_llm_provider: str = "groq"
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "qwen3:4b-instruct-2507-q4_K_M"
    ollama_timeout_seconds: float = 180.0
    ollama_num_ctx: int = 4096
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
    def _normalize_database_url(cls, value: str) -> str:
        """Normalize postgres:// or postgresql:// to postgresql+psycopg:// and encode '@' in passwords."""
        if not value or "://" not in value:
            return value
        scheme, rest = value.split("://", 1)
        if scheme in ("postgres", "postgresql"):
            scheme = "postgresql+psycopg"
        authority, sep, path = rest.partition("/")
        if authority.count("@") > 1:
            userinfo, hostport = authority.rsplit("@", 1)
            if ":" in userinfo:
                user, pwd = userinfo.split(":", 1)
                userinfo = f"{user}:{pwd.replace('@', '%40')}"
            authority = f"{userinfo}@{hostport}"
        return f"{scheme}://{authority}{sep}{path}"

    @model_validator(mode="after")
    def _apply_public_hosts_to_mcp(self) -> "Settings":
        """Derive MCP allowed_hosts, allowed_origins, and resource URL from public host env vars."""
        api_host = (self.public_api_host or "").strip().removeprefix("https://").removeprefix("http://").rstrip("/")
        fe_host = (self.public_frontend_host or "").strip().removeprefix("https://").removeprefix("http://").rstrip("/")

        if api_host:
            for candidate in (api_host, f"{api_host}:*"):
                if candidate not in self.mcp_allowed_hosts:
                    self.mcp_allowed_hosts.append(candidate)
            api_origin = f"https://{api_host}"
            if api_origin not in self.mcp_allowed_origins:
                self.mcp_allowed_origins.append(api_origin)
            if self.mcp_resource_url == "http://127.0.0.1:8000/mcp":
                self.mcp_resource_url = f"https://{api_host}/mcp"

        if fe_host:
            fe_origin = f"https://{fe_host}"
            if fe_origin not in self.mcp_allowed_origins:
                self.mcp_allowed_origins.append(fe_origin)

        return self


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
