import os
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    host: str = "0.0.0.0"
    port: int = 8000
    frontend_url: str = ""
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,https://transform2shape.vercel.app"
    max_upload_size_mb: int = 10
    upload_dir: str = "uploads"
    output_dir: str = "outputs"
    # "auto" (use supabase if configured, else local), "supabase", or "local"
    storage_backend: str = "auto"

    # Supabase Auth & Database Configuration
    supabase_url: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""
    # "auto" (use Supabase JWT if configured, else local_dev), "supabase", or "local_dev"
    auth_mode: str = "auto"

    # Job Execution Mode: "auto" (sync on Vercel, background elsewhere), "sync", or "background"
    execution_mode: str = "auto"

    # AI Inference Configuration
    # Supported values: "none", "triposr", "remote_triposr"
    ai_model_backend: str = "none"
    ai_device: str = "cuda"

    # Local TripoSR settings (tuned for low-VRAM GPUs such as 4 GB RTX 3050)
    triposr_model_id: str = "stabilityai/TripoSR"
    triposr_repo_path: str = ""
    triposr_chunk_size: int = 4096
    triposr_mc_resolution: int = 192
    triposr_use_fp16: bool = True

    # Remote Cloud GPU TripoSR endpoint (e.g., Google Colab T4 / RunPod / Modal)
    remote_ai_url: str = ""
    remote_ai_api_key: str = ""
    remote_ai_timeout: int = 180

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        origins: list[str] = []
        for raw in (self.cors_origins, self.frontend_url):
            for item in raw.split(","):
                cleaned = item.strip().rstrip("/")
                if cleaned and cleaned != "*" and cleaned not in origins:
                    origins.append(cleaned)
        return origins

    @property
    def max_upload_size_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024

    @property
    def upload_path(self) -> Path:
        p = Path(self.upload_dir)
        if p.is_absolute():
            return p
        if os.environ.get("VERCEL") and self.upload_dir == "uploads":
            return Path("/tmp/transform2shape/uploads")
        return BACKEND_ROOT / p

    @property
    def output_path(self) -> Path:
        p = Path(self.output_dir)
        if p.is_absolute():
            return p
        if os.environ.get("VERCEL") and self.output_dir == "outputs":
            return Path("/tmp/transform2shape/outputs")
        return BACKEND_ROOT / p

    @property
    def is_supabase_auth_configured(self) -> bool:
        return bool(self.supabase_url.strip() and self.supabase_jwt_secret.strip())

    @property
    def is_supabase_db_configured(self) -> bool:
        return bool(self.supabase_url.strip() and self.supabase_service_role_key.strip())

    @property
    def is_supabase_storage_configured(self) -> bool:
        mode = self.storage_backend.strip().lower()
        if mode == "local":
            return False
        return self.is_supabase_db_configured

    @property
    def should_run_sync(self) -> bool:
        mode = self.execution_mode.strip().lower()
        if mode == "sync":
            return True
        if mode == "background":
            return False
        return bool(os.environ.get("VERCEL"))


settings = Settings()
settings.upload_path.mkdir(parents=True, exist_ok=True)
settings.output_path.mkdir(parents=True, exist_ok=True)
