from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routes import auth, generate, models, projects, upload
from app.schemas.responses import HealthResponse
from app.services.ai_service import is_ai_model_configured
from app.services.database_service import database_service
from app.services.storage_service import storage_service

app = FastAPI(
    title="Transform2Shape API",
    description="FastAPI backend for AI-powered 2D image to 3D GLB model generation.",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=r"^https://transform2shape(-[a-z0-9-]+)?\.vercel\.app$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

app.include_router(auth.router)
app.include_router(upload.router)
app.include_router(generate.router)
app.include_router(models.router)
app.include_router(projects.router)


@app.get("/api/health", response_model=HealthResponse, tags=["Health"])
async def health_check() -> HealthResponse:
    backend = settings.ai_model_backend.strip().lower()
    return HealthResponse(
        status="ok",
        service="transform2shape-backend",
        ai_model_configured=is_ai_model_configured(),
        ai_model_backend=settings.ai_model_backend,
        remote_ai_configured=backend == "remote_triposr" and bool(settings.remote_ai_url.strip()),
        auth_configured=settings.is_supabase_auth_configured,
        database_configured=settings.is_supabase_db_configured,
        persistence_mode=database_service.persistence_mode,
        storage_mode=storage_service.storage_mode,
    )
