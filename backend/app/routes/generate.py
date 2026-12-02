import asyncio
import tempfile
import uuid
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status

from app.config import settings
from app.middleware.auth import AuthenticatedUser, get_current_user
from app.schemas.responses import GenerateRequest, GenerateResponse, JobStatusResponse
from app.services.ai_service import ModelNotConfiguredError, generate_3d_from_image
from app.services.database_service import DatabaseError, database_service
from app.services.storage_service import storage_service

router = APIRouter(prefix="/api", tags=["Generation"])


async def _run_generation_task(
    job_id: str,
    project_id: str,
    user_id: str,
    image_id: str,
    stored_image_path: str,
) -> None:
    database_service.update_job(
        job_id,
        status="processing",
        current_stage="Generating 3D Geometry",
        message="Running pretrained AI 3D reconstruction...",
    )
    database_service.update_project_status(
        project_id,
        generation_status="processing",
        current_stage="Generating 3D Geometry",
        latest_job_id=job_id,
    )

    try:
        image_bytes, media_type = storage_service.get_image_bytes(
            image_id=image_id,
            stored_path=stored_image_path,
        )
        suffix = ".jpg" if media_type == "image/jpeg" else ".png"

        with tempfile.TemporaryDirectory() as tmp_dir:
            tmp_root = Path(tmp_dir)
            tmp_input = tmp_root / f"input{suffix}"
            tmp_output = tmp_root / f"{job_id}.glb"
            tmp_input.write_bytes(image_bytes)

            # Execute synchronous AI inference in a worker thread to keep FastAPI responsive
            await asyncio.to_thread(generate_3d_from_image, tmp_input, tmp_output)
            glb_bytes = tmp_output.read_bytes()

        stored_model_path = storage_service.save_generated_model(
            job_id=job_id,
            user_id=user_id,
            glb_bytes=glb_bytes,
        )
    except ModelNotConfiguredError as exc:
        database_service.update_job(
            job_id,
            status="failed",
            current_stage="Preparing AI Model",
            message="AI model is not configured.",
            error_message=str(exc),
        )
        database_service.update_project_status(
            project_id,
            generation_status="failed",
            current_stage="Preparing AI Model",
            latest_job_id=job_id,
            error_message=str(exc),
        )
    except Exception as exc:
        database_service.update_job(
            job_id,
            status="failed",
            current_stage="Generating 3D Geometry",
            message="3D reconstruction failed.",
            error_message=str(exc),
        )
        database_service.update_project_status(
            project_id,
            generation_status="failed",
            current_stage="Generating 3D Geometry",
            latest_job_id=job_id,
            error_message=str(exc),
        )
    else:
        database_service.update_job(
            job_id,
            status="completed",
            current_stage="Completed",
            message="3D model reconstructed and ready.",
            output_glb_path=stored_model_path,
        )
        database_service.update_project_status(
            project_id,
            generation_status="completed",
            current_stage="Completed",
            latest_job_id=job_id,
        )


@router.post(
    "/generate",
    response_model=GenerateResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def start_generation(
    payload: GenerateRequest,
    background_tasks: BackgroundTasks,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> GenerateResponse:
    try:
        project = None
        if payload.project_id:
            project = database_service.get_project(payload.project_id, current_user.id)
        if project is None:
            project = database_service.get_project_by_image_id(payload.image_id, current_user.id)
    except DatabaseError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    stored_image_path = project.get("original_image_path") if project else None
    if not stored_image_path:
        local_path = storage_service.get_image_path(payload.image_id)
        if local_path is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Uploaded image '{payload.image_id}' was not found.",
            )
        stored_image_path = str(local_path)

    if project is None:
        project = database_service.create_project(
            user_id=current_user.id,
            project_name=Path(payload.filename or "Untitled 3D Project").stem,
            image_id=payload.image_id,
            image_path=stored_image_path,
            image_url=f"/api/uploads/{payload.image_id}",
        )

    # Prevent duplicate concurrent generation for the same project
    if project.get("generation_status") in {"queued", "processing"} and project.get("latest_job_id"):
        existing_job = database_service.get_job(project["latest_job_id"], current_user.id)
        if existing_job and existing_job.get("status") in {"queued", "processing"}:
            return GenerateResponse(
                job_id=existing_job["id"],
                project_id=project["id"],
                image_id=payload.image_id,
                status=existing_job["status"],
                current_stage=existing_job["current_stage"],
                message="A 3D generation job is already in progress for this project.",
            )

    job_id = uuid.uuid4().hex[:16]
    initial_output_ref = (
        f"supabase://models/{current_user.id}/{job_id}.glb"
        if settings.is_supabase_storage_configured
        else str(settings.output_path / f"{job_id}.glb")
    )

    job = database_service.create_job(
        job_id=job_id,
        project_id=project["id"],
        user_id=current_user.id,
        image_id=payload.image_id,
        output_glb_path=initial_output_ref,
        model_provider=settings.ai_model_backend,
    )
    database_service.update_project_status(
        project["id"],
        generation_status="queued",
        current_stage="Preparing AI Model",
        latest_job_id=job_id,
    )

    if settings.should_run_sync:
        await _run_generation_task(
            job_id,
            project["id"],
            current_user.id,
            payload.image_id,
            stored_image_path,
        )
        updated_job = database_service.get_job(job_id, current_user.id) or job
        return GenerateResponse(
            job_id=job_id,
            project_id=project["id"],
            image_id=payload.image_id,
            status=updated_job["status"],
            current_stage=updated_job["current_stage"],
            message=updated_job.get("error_message") or updated_job["message"],
        )

    background_tasks.add_task(
        _run_generation_task,
        job_id,
        project["id"],
        current_user.id,
        payload.image_id,
        stored_image_path,
    )

    return GenerateResponse(
        job_id=job_id,
        project_id=project["id"],
        image_id=payload.image_id,
        status=job["status"],
        current_stage=job["current_stage"],
        message=job["message"],
    )


@router.get("/status/{job_id}", response_model=JobStatusResponse)
async def get_generation_status(
    job_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> JobStatusResponse:
    job = database_service.get_job(job_id, current_user.id)
    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Generation job '{job_id}' was not found.",
        )

    return JobStatusResponse(
        job_id=job["id"],
        project_id=job["project_id"],
        image_id=job["image_id"],
        status=job["status"],
        current_stage=job["current_stage"],
        message=job["message"],
        error=job.get("error_message"),
    )
