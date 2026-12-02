import tempfile
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from app.config import settings
from app.middleware.auth import AuthenticatedUser, get_current_user
from app.schemas.responses import UploadResponse
from app.services.database_service import DatabaseError, database_service
from app.services.image_analysis_service import analyze_image
from app.services.storage_service import StorageError, storage_service

router = APIRouter(prefix="/api", tags=["Upload"])

ALLOWED_MIME_TYPES = {"image/jpeg", "image/png"}
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png"}


@router.post(
    "/upload",
    response_model=UploadResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_image(
    file: UploadFile = File(...),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> UploadResponse:
    filename = Path(file.filename or "upload").name
    extension = Path(filename).suffix.lower()
    content_type = (file.content_type or "").lower()

    if content_type and content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file type. Only JPG and PNG images are allowed.",
        )

    if not content_type and extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file extension. Only .jpg, .jpeg, and .png are allowed.",
        )

    file_bytes = await file.read()
    size_bytes = len(file_bytes)

    if size_bytes == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    if size_bytes > settings.max_upload_size_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Uploaded file exceeds the {settings.max_upload_size_mb} MB limit.",
        )

    try:
        image_id, stored_path = storage_service.save_upload(
            file_bytes,
            filename,
            user_id=current_user.id,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except StorageError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    analysis = None
    try:
        if stored_path.startswith("supabase://"):
            suffix = ".jpg" if stored_path.endswith(".jpg") else ".png"
            with tempfile.TemporaryDirectory() as tmp_dir:
                tmp_path = Path(tmp_dir) / f"analysis{suffix}"
                tmp_path.write_bytes(file_bytes)
                analysis = analyze_image(tmp_path)
        else:
            analysis = analyze_image(Path(stored_path))
    except Exception:
        # Optional analysis must never block 3D generation
        analysis = None

    image_url = f"/api/uploads/{image_id}"
    try:
        project = database_service.create_project(
            user_id=current_user.id,
            project_name=Path(filename).stem or "Untitled 3D Project",
            image_id=image_id,
            image_path=stored_path,
            image_url=image_url,
            analysis=analysis,
        )
    except DatabaseError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    normalized_mime = "image/jpeg" if stored_path.lower().endswith(".jpg") else "image/png"
    return UploadResponse(
        image_id=image_id,
        project_id=project["id"],
        filename=filename,
        content_type=normalized_mime,
        size_bytes=size_bytes,
        image_url=image_url,
        analysis=analysis,
    )
