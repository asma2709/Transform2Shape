import io
from typing import Literal

import trimesh
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from app.middleware.auth import AuthenticatedUser, get_current_user
from app.services.database_service import database_service
from app.services.storage_service import StorageError, storage_service

router = APIRouter(prefix="/api", tags=["Models"])


def _get_completed_job_bytes_or_raise(job_id: str, user_id: str) -> tuple[dict, bytes]:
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

    try:
        glb_bytes = storage_service.get_model_bytes(job["output_glb_path"])
    except (FileNotFoundError, StorageError) as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    return job, glb_bytes


@router.get("/uploads/{image_id}")
async def get_uploaded_image(
    image_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    project = database_service.get_project_by_image_id(image_id, current_user.id)
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Uploaded image '{image_id}' was not found.",
        )

    try:
        img_bytes, media_type = storage_service.get_image_bytes(
            image_id=image_id,
            stored_path=project.get("original_image_path"),
        )
    except (FileNotFoundError, StorageError) as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    return Response(content=img_bytes, media_type=media_type)


@router.get("/model/{job_id}")
async def get_model(
    job_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    _, glb_bytes = _get_completed_job_bytes_or_raise(job_id, current_user.id)
    return Response(
        content=glb_bytes,
        media_type="model/gltf-binary",
    )


@router.get("/download/{job_id}")
async def download_model(
    job_id: str,
    format: Literal["glb", "obj", "stl"] = Query(default="glb"),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    _, glb_bytes = _get_completed_job_bytes_or_raise(job_id, current_user.id)

    if format == "glb":
        return Response(
            content=glb_bytes,
            media_type="model/gltf-binary",
            headers={
                "Content-Disposition": f'attachment; filename="transform2shape-{job_id}.glb"'
            },
        )

    try:
        loaded = trimesh.load(io.BytesIO(glb_bytes), file_type="glb")
        if isinstance(loaded, trimesh.Scene):
            mesh = loaded.to_geometry()
        else:
            mesh = loaded
        exported = mesh.export(file_type=format)
        if isinstance(exported, str):
            exported_bytes = exported.encode("utf-8")
        else:
            exported_bytes = exported
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to convert generated GLB to {format.upper()}: {exc}",
        ) from exc

    media_type = "text/plain" if format == "obj" else "model/stl"
    return Response(
        content=exported_bytes,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="transform2shape-{job_id}.{format}"'
        },
    )
