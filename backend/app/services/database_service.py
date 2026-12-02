import json
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import httpx

from app.config import settings
from app.schemas.responses import ImageAnalysisResult, JobState, ProjectState


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class DatabaseService:
    """
    Persists projects and generation jobs to Supabase PostgreSQL via PostgREST
    when configured, or falls back to a local JSON store in development mode.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._local_db_path = settings.output_path / "local_db.json"
        self._projects: dict[str, dict[str, Any]] = {}
        self._jobs: dict[str, dict[str, Any]] = {}
        self._load_local_db()

    def _load_local_db(self) -> None:
        if self._local_db_path.is_file():
            try:
                data = json.loads(self._local_db_path.read_text(encoding="utf-8"))
                self._projects = data.get("projects", {})
                self._jobs = data.get("jobs", {})
            except (OSError, json.JSONDecodeError):
                self._projects = {}
                self._jobs = {}

    def _save_local_db(self) -> None:
        payload = {"projects": self._projects, "jobs": self._jobs}
        self._local_db_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    @property
    def persistence_mode(self) -> str:
        return "supabase" if settings.is_supabase_db_configured else "local"

    def _supabase_headers(self) -> dict[str, str]:
        key = settings.supabase_service_role_key.strip()
        return {
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        }

    def _rest_url(self, table: str) -> str:
        base = settings.supabase_url.strip().rstrip("/")
        return f"{base}/rest/v1/{table}"

    def create_project(
        self,
        *,
        user_id: str,
        project_name: str,
        image_id: str,
        image_path: str,
        image_url: str,
        analysis: Optional[ImageAnalysisResult] = None,
    ) -> dict[str, Any]:
        now = _utc_now_iso()
        project_id = str(uuid.uuid4())
        record = {
            "id": project_id,
            "user_id": user_id,
            "project_name": project_name,
            "original_image_id": image_id,
            "original_image_path": image_path,
            "original_image_url": image_url,
            "object_name": analysis.object_name if analysis else None,
            "object_description": analysis.object_description if analysis else None,
            "dominant_colors": analysis.dominant_colors if analysis else [],
            "generation_status": "uploaded",
            "latest_job_id": None,
            "current_stage": "Image Uploaded",
            "error_message": None,
            "created_at": now,
            "updated_at": now,
        }

        if settings.is_supabase_db_configured:
            try:
                db_row = {
                    k: v
                    for k, v in record.items()
                    if k not in {"latest_job_id", "current_stage"}
                }
                res = httpx.post(
                    self._rest_url("projects"),
                    headers=self._supabase_headers(),
                    json=db_row,
                    timeout=15,
                )
                res.raise_for_status()
            except httpx.HTTPError:
                pass

        with self._lock:
            self._projects[project_id] = record
            self._save_local_db()
        return dict(record)

    def get_project(self, project_id: str, user_id: str) -> Optional[dict[str, Any]]:
        with self._lock:
            local = self._projects.get(project_id)
            if local and local.get("user_id") == user_id:
                return dict(local)

        if settings.is_supabase_db_configured:
            try:
                res = httpx.get(
                    self._rest_url("projects"),
                    headers=self._supabase_headers(),
                    params={"id": f"eq.{project_id}", "user_id": f"eq.{user_id}"},
                    timeout=15,
                )
                res.raise_for_status()
                rows = res.json()
                if rows:
                    return rows[0]
            except httpx.HTTPError:
                pass
        return None

    def get_project_by_image_id(self, image_id: str, user_id: str) -> Optional[dict[str, Any]]:
        with self._lock:
            for proj in self._projects.values():
                if proj.get("original_image_id") == image_id and proj.get("user_id") == user_id:
                    return dict(proj)
        return None

    def list_projects(
        self,
        *,
        user_id: str,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[dict[str, Any]], int]:
        with self._lock:
            user_projects = [
                dict(p) for p in self._projects.values() if p.get("user_id") == user_id
            ]
        user_projects.sort(key=lambda item: item.get("created_at", ""), reverse=True)
        total = len(user_projects)
        start = (page - 1) * page_size
        end = start + page_size
        return user_projects[start:end], total

    def update_project_status(
        self,
        project_id: str,
        *,
        generation_status: ProjectState,
        current_stage: Optional[str] = None,
        latest_job_id: Optional[str] = None,
        error_message: Optional[str] = None,
    ) -> None:
        now = _utc_now_iso()
        with self._lock:
            proj = self._projects.get(project_id)
            if proj:
                proj["generation_status"] = generation_status
                if current_stage is not None:
                    proj["current_stage"] = current_stage
                if latest_job_id is not None:
                    proj["latest_job_id"] = latest_job_id
                proj["error_message"] = error_message
                proj["updated_at"] = now
                self._save_local_db()

        if settings.is_supabase_db_configured:
            try:
                patch_body = {
                    "generation_status": generation_status,
                    "error_message": error_message,
                    "updated_at": now,
                }
                httpx.patch(
                    self._rest_url("projects"),
                    headers=self._supabase_headers(),
                    params={"id": f"eq.{project_id}"},
                    json=patch_body,
                    timeout=15,
                )
            except httpx.HTTPError:
                pass

    def delete_project(self, project_id: str, user_id: str) -> Optional[dict[str, Any]]:
        with self._lock:
            proj = self._projects.get(project_id)
            if not proj or proj.get("user_id") != user_id:
                return None
            removed = self._projects.pop(project_id)
            job_ids = [
                jid for jid, job in self._jobs.items() if job.get("project_id") == project_id
            ]
            for jid in job_ids:
                self._jobs.pop(jid, None)
            self._save_local_db()

        if settings.is_supabase_db_configured:
            try:
                httpx.delete(
                    self._rest_url("projects"),
                    headers=self._supabase_headers(),
                    params={"id": f"eq.{project_id}", "user_id": f"eq.{user_id}"},
                    timeout=15,
                )
            except httpx.HTTPError:
                pass
        return removed

    def create_job(
        self,
        *,
        job_id: str,
        project_id: str,
        user_id: str,
        image_id: str,
        output_glb_path: str,
        model_provider: str,
    ) -> dict[str, Any]:
        now = _utc_now_iso()
        record = {
            "id": job_id,
            "project_id": project_id,
            "user_id": user_id,
            "image_id": image_id,
            "status": "queued",
            "current_stage": "Preparing AI Model",
            "message": "Queued for AI 3D reconstruction.",
            "model_provider": model_provider,
            "output_glb_path": output_glb_path,
            "started_at": now,
            "completed_at": None,
            "error_message": None,
        }
        with self._lock:
            self._jobs[job_id] = record
            self._save_local_db()
        return dict(record)

    def get_job(self, job_id: str, user_id: Optional[str] = None) -> Optional[dict[str, Any]]:
        with self._lock:
            job = self._jobs.get(job_id)
            if not job:
                return None
            if user_id is not None and job.get("user_id") != user_id:
                return None
            return dict(job)

    def update_job(
        self,
        job_id: str,
        *,
        status: JobState,
        current_stage: str,
        message: str,
        error_message: Optional[str] = None,
    ) -> None:
        now = _utc_now_iso()
        with self._lock:
            job = self._jobs.get(job_id)
            if not job:
                return
            job["status"] = status
            job["current_stage"] = current_stage
            job["message"] = message
            job["error_message"] = error_message
            if status in {"completed", "failed"}:
                job["completed_at"] = now
            self._save_local_db()


database_service = DatabaseService()
