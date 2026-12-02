from pathlib import Path
from typing import Literal

import trimesh
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse

from app.middleware.auth import AuthenticatedUser, get_current_user
from app.services.database_service import database_service
from app.services.storage_service import storage_service

router = APIRouter(prefix="/api", tags=["Models"])


def _get_completed_job_or_raise(job_id: str, user_id: str) -> tuple[dict, Path]:
    job = database_service.get_job(job_id, user_id)
    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Generation job '{job_id}' was not found.",
        )

    job_status = job.get("status")
    if job_status in {"queued", "processing"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"3D model for job '{job_id}' is not ready yet (current status: {job_status}).",
        )

    if job_status == "failed":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=job.get("error_message") or f"3D model generation failed for job '{job_id}'.",
        )

    glb_path = Path(job["output_glb_path"])
    if not glb_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Generated GLB file for job '{job_id}' is missing on disk.",
        )

    return job, glb_path


@router.get("/uploads/{image_id}")
async def get_uploaded_image(
    image_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> FileResponse:
    project = database_service.get_project_by_image_id(image_id, current_user.id)
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Uploaded image '{image_id}' was not found.",
        )

    img_path = storage_service.get_image_path(image_id)
    if img_path is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Image file '{image_id}' is missing on disk.",
        )

    media_type = "image/jpeg" if img_path.suffix.lower() in {".jpg", ".jpeg"} else "image/png"
    return FileResponse(path=img_path, media_type=media_type)


@router.get("/model/{job_id}")
async def get_model(
    job_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> FileResponse:
    _, glb_path = _get_completed_job_or_raise(job_id, current_user.id)
    return FileResponse(
        path=glb_path,
        media_type="model/gltf-binary",
    )


@router.get("/download/{job_id}")
async def download_model(
    job_id: str,
    format: Literal["glb", "obj", "stl"] = Query(default="glb"),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> FileResponse:
    _, glb_path = _get_completed_job_or_raise(job_id, current_user.id)

    if format == "glb":
        return FileResponse(
            path=glb_path,
            media_type="model/gltf-binary",
            filename=f"transform2shape-{job_id}.glb",
        )

    target_path = glb_path.with_suffix(f".{format}")
    if not target_path.is_file():
        try:
            loaded = trimesh.load(str(glb_path), file_type="glb")
            if isinstance(loaded, trimesh.Scene):
                mesh = loaded.dump(concatenate=True)
            else:
                mesh = loaded
            mesh.export(str(target_path), file_type=format)
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to convert generated GLB to {format.upper()}: {exc}",
            ) from exc

    media_type = "text/plain" if format == "obj" else "model/stl"
    return FileResponse(
        path=target_path,
        media_type=media_type,
        filename=f"transform2shape-{job_id}.{format}",
    )
