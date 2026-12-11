from typing import Literal, Optional
from pydantic import BaseModel, Field


JobState = Literal["queued", "processing", "completed", "failed"]
ProjectState = Literal["uploaded", "queued", "processing", "completed", "failed"]


class HealthResponse(BaseModel):
    status: str
    service: str
    ai_model_configured: bool
    ai_model_backend: str
    remote_ai_configured: bool = False
    auth_configured: bool
    database_configured: bool
    persistence_mode: str
    storage_mode: str = "local"


class ChairFeatures(BaseModel):
    chair_type: str
    primary_colour: str
    material: str
    backrest: str
    seat: str
    legs: str
    armrests: str
    overall_shape: str
    approximate_dimensions: str
    design_description: str


class ImageAnalysisResult(BaseModel):
    width: int
    height: int
    aspect_ratio: float
    dominant_colors: list[str] = Field(default_factory=list)
    brightness: str
    image_quality: str = "Good"
    edge_complexity: str
    foreground_coverage_pct: Optional[float] = None
    semantic_recognition_available: bool = False
    is_chair_detected: bool = False
    object_category: Optional[str] = None
    object_name: Optional[str] = None
    confidence: Optional[float] = None
    object_description: str
    chair_features: Optional[ChairFeatures] = None


class UploadResponse(BaseModel):
    image_id: str
    project_id: str
    filename: str
    content_type: str
    size_bytes: int
    image_url: str
    analysis: Optional[ImageAnalysisResult] = None


class GenerateRequest(BaseModel):
    image_id: str
    project_id: Optional[str] = None
    filename: Optional[str] = None


class GenerateResponse(BaseModel):
    job_id: str
    project_id: str
    image_id: str
    status: JobState
    current_stage: str
    message: str


class JobStatusResponse(BaseModel):
    job_id: str
    project_id: str
    image_id: str
    status: JobState
    current_stage: str
    message: str
    error: Optional[str] = None


class ProjectResponse(BaseModel):
    id: str
    user_id: str
    project_name: str
    original_image_id: str
    original_image_url: str
    object_name: Optional[str] = None
    object_description: Optional[str] = None
    dominant_colors: list[str] = Field(default_factory=list)
    generation_status: ProjectState
    latest_job_id: Optional[str] = None
    current_stage: Optional[str] = None
    error_message: Optional[str] = None
    supported_exports: list[str] = Field(default_factory=list)
    created_at: str
    updated_at: str


class ProjectListResponse(BaseModel):
    items: list[ProjectResponse]
    total: int
    page: int
    page_size: int
