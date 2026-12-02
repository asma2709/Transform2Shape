from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.middleware.auth import AuthenticatedUser, get_current_user
from app.schemas.responses import ProjectListResponse, ProjectResponse
from app.services.database_service import database_service
from app.services.image_analysis_service import analyze_image
from app.services.storage_service import storage_service

router = APIRouter(prefix="/api/projects", tags=["Projects"])


def _to_project_response(proj: dict) -> ProjectResponse:
    is_completed = proj.get("generation_status") == "completed"
    return ProjectResponse(
        id=proj["id"],
        user_id=proj["user_id"],
        project_name=proj["project_name"],
        original_image_id=proj["original_image_id"],
        original_image_url=proj["original_image_url"],
        object_name=proj.get("object_name"),
        object_description=proj.get("object_description"),
        dominant_colors=proj.get("dominant_colors") or [],
        generation_status=proj["generation_status"],
        latest_job_id=proj.get("latest_job_id"),
        current_stage=proj.get("current_stage"),
        error_message=proj.get("error_message"),
        supported_exports=["glb", "obj", "stl"] if is_completed else [],
        created_at=proj["created_at"],
        updated_at=proj["updated_at"],
    )


@router.get("", response_model=ProjectListResponse)
async def list_projects(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ProjectListResponse:
    items, total = database_service.list_projects(
        user_id=current_user.id,
        page=page,
        page_size=page_size,
    )
    return ProjectListResponse(
        items=[_to_project_response(p) for p in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{project_id}", response_model=ProjectResponse)
async def get_project(
    project_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ProjectResponse:
    proj = database_service.get_project(project_id, current_user.id)
    if proj is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' was not found.",
        )
    return _to_project_response(proj)


@router.get("/{project_id}/analysis")
async def get_project_analysis(
    project_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    proj = database_service.get_project(project_id, current_user.id)
    if proj is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' was not found.",
        )

    img_path = storage_service.get_image_path(proj["original_image_id"])
    if img_path is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Original uploaded image is not available for analysis.",
        )

    return analyze_image(img_path)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_project(
    project_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> None:
    removed = database_service.delete_project(project_id, current_user.id)
    if removed is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' was not found.",
        )

    # Clean up local uploaded image and generated model files if present
    img_path = storage_service.get_image_path(removed["original_image_id"])
    if img_path and img_path.is_file():
        img_path.unlink(missing_ok=True)

    job_id = removed.get("latest_job_id")
    if job_id:
        for ext in (".glb", ".obj", ".stl"):
            candidate = Path(removed.get("original_image_path", "")).parent.parent / "outputs" / f"{job_id}{ext}"
            if candidate.is_file():
                candidate.unlink(missing_ok=True)
