"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parents[3]
ENV_FILE = ROOT_DIR / ".env"


class Settings(BaseSettings):
    """Typed application settings with safe defaults and zero hardcoded secrets."""

    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE) if ENV_FILE.exists() else None,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = Field(default="PipelineMind AI")
    app_env: str = Field(default="development")
    debug: bool = Field(default=False)
    api_host: str = Field(default="0.0.0.0")
    api_port: int = Field(default=8000)
    cors_origins: str = Field(default="http://localhost:5173,http://127.0.0.1:5173")

    # Database
    database_url: str = Field(
        default=f"sqlite:///{(ROOT_DIR / 'backend' / 'data' / 'pipelinemind.db').as_posix()}"
    )

    # Upload limits
    max_log_upload_bytes: int = Field(default=2 * 1024 * 1024)  # 2 MB
    allowed_log_extensions: str = Field(default=".log,.txt,.json,.csv")

    # Hindsight Memory
    hindsight_base_url: str = Field(default="http://localhost:8888")
    hindsight_api_key: str = Field(default="")
    hindsight_bank_id: str = Field(default="pipelinemind-incidents")
    hindsight_timeout_seconds: float = Field(default=15.0)

    # LLM Provider
    llm_provider: str = Field(default="openai")
    llm_model: str = Field(default="gpt-4o-mini")
    openai_api_key: str = Field(default="")
    gemini_api_key: str = Field(default="")
    ollama_base_url: str = Field(default="http://localhost:11434")
    llm_allow_heuristic_fallback: bool = Field(default=True)

    # Band AI Collaboration
    band_enabled: bool = Field(default=False)
    band_agent_id: str = Field(default="")
    band_api_key: str = Field(default="")
    band_base_url: str = Field(default="https://app.band.ai")
    band_room_id: str = Field(default="")
    backend_public_url: str = Field(default="http://localhost:8000")

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def allowed_extension_set(self) -> set[str]:
        return {
            ext.strip().lower()
            for ext in self.allowed_log_extensions.split(",")
            if ext.strip()
        }


@lru_cache
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()
