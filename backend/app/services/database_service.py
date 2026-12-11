import json
import threading
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

import httpx

from app.config import settings
from app.schemas.responses import ImageAnalysisResult, JobState, ProjectState


class DatabaseError(RuntimeError):
    """Raised when Supabase PostgreSQL operations fail."""


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _parse_content_range_total(header_value: Optional[str], fallback: int) -> int:
    if not header_value or "/" not in header_value:
        return fallback
    total_part = header_value.split("/", 1)[-1].strip()
    if total_part.isdigit():
        return int(total_part)
    return fallback


class DatabaseService:
    """
    Persists projects and generation jobs to Supabase PostgreSQL via PostgREST
    when configured, or falls back to local_db.json in local development mode.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._local_db_path = settings.output_path / "local_db.json"
        self._projects: dict[str, dict[str, Any]] = {}
        self._jobs: dict[str, dict[str, Any]] = {}
        if not settings.is_supabase_db_configured:
            self._load_local_db()

    def _load_local_db(self) -> None:
        if self._local_db_path.is_file():
            try:
                data = json.loads(self._local_db_path.read_text(encoding="utf-8"))
                self._projects = data.get("projects", {})
                self._jobs = data.get("jobs", {})
                self.fail_stale_jobs()
            except (OSError, json.JSONDecodeError):
                self._projects = {}
                self._jobs = {}

    def fail_stale_jobs(self) -> int:
        """Mark any orphaned queued/processing local jobs as failed on startup."""
        updated = 0
        now_iso = _utc_now_iso()
        for job in self._jobs.values():
            if job.get("status") in {"queued", "processing"}:
                job["status"] = "failed"
                job["current_stage"] = "Failed"
                job["error_message"] = (
                    "Server restarted while job was in progress. Please retry."
                )
                job["completed_at"] = now_iso
                job["updated_at"] = now_iso
                updated += 1
                project_id = job.get("project_id")
                if project_id and project_id in self._projects:
                    proj = self._projects[project_id]
                    if proj.get("status") in {"queued", "processing"}:
                        proj["status"] = "failed"
                        proj["error_message"] = job["error_message"]
                        proj["updated_at"] = now_iso
        if updated:
            self._save_local_db()
        return updated

    def _save_local_db(self) -> None:
        payload = {"projects": self._projects, "jobs": self._jobs}
        self._local_db_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    @property
    def persistence_mode(self) -> str:
        return "supabase" if settings.is_supabase_db_configured else "local"

    def _supabase_headers(self, prefer: str = "return=representation") -> dict[str, str]:
        key = settings.supabase_service_role_key.strip()
        return {
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "Prefer": prefer,
        }

    def _rest_url(self, table: str) -> str:
        base = settings.supabase_url.strip().rstrip("/")
        return f"{base}/rest/v1/{table}"

    def _request(
        self,
        method: str,
        table: str,
        *,
        params: Optional[dict[str, str]] = None,
        json_body: Optional[dict[str, Any]] = None,
        prefer: str = "return=representation",
    ) -> httpx.Response:
        try:
            response = httpx.request(
                method=method,
                url=self._rest_url(table),
                headers=self._supabase_headers(prefer=prefer),
                params=params,
                json=json_body,
                timeout=20,
            )
            response.raise_for_status()
            return response
        except httpx.HTTPError as exc:
            raise DatabaseError(f"Supabase database request failed ({method} {table}): {exc}") from exc

    def _attach_latest_job(self, proj: dict[str, Any]) -> dict[str, Any]:
        if "latest_job_id" in proj and proj["latest_job_id"] is not None:
            return proj
        res = self._request(
            "GET",
            "generation_jobs",
            params={
                "project_id": f"eq.{proj['id']}",
                "order": "started_at.desc",
                "limit": "1",
            },
        )
        jobs = res.json()
        if jobs:
            latest = jobs[0]
            proj["latest_job_id"] = latest.get("id")
            proj["current_stage"] = latest.get("current_stage")
        else:
            proj.setdefault("latest_job_id", None)
            proj.setdefault("current_stage", "Image Uploaded")
        return proj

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
        db_row = {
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
            "error_message": None,
            "created_at": now,
            "updated_at": now,
        }

        if settings.is_supabase_db_configured:
            res = self._request("POST", "projects", json_body=db_row)
            rows = res.json()
            created = rows[0] if rows else dict(db_row)
            created["latest_job_id"] = None
            created["current_stage"] = "Image Uploaded"
            return created

        record = {
            **db_row,
            "latest_job_id": None,
            "current_stage": "Image Uploaded",
        }
        with self._lock:
            self._projects[project_id] = record
            self._save_local_db()
        return dict(record)

    def get_project(self, project_id: str, user_id: str) -> Optional[dict[str, Any]]:
        if settings.is_supabase_db_configured:
            res = self._request(
                "GET",
                "projects",
                params={"id": f"eq.{project_id}", "user_id": f"eq.{user_id}"},
            )
            rows = res.json()
            if not rows:
                return None
            return self._attach_latest_job(dict(rows[0]))

        with self._lock:
            local = self._projects.get(project_id)
            if local and local.get("user_id") == user_id:
                return dict(local)
        return None

    def get_project_by_image_id(self, image_id: str, user_id: str) -> Optional[dict[str, Any]]:
        if settings.is_supabase_db_configured:
            res = self._request(
                "GET",
                "projects",
                params={
                    "original_image_id": f"eq.{image_id}",
                    "user_id": f"eq.{user_id}",
                    "order": "created_at.desc",
                    "limit": "1",
                },
            )
            rows = res.json()
            if not rows:
                return None
            return self._attach_latest_job(dict(rows[0]))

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
        if settings.is_supabase_db_configured:
            offset = (page - 1) * page_size
            res = self._request(
                "GET",
                "projects",
                params={
                    "user_id": f"eq.{user_id}",
                    "order": "created_at.desc",
                    "limit": str(page_size),
                    "offset": str(offset),
                },
                prefer="count=exact",
            )
            rows = res.json()
            total = _parse_content_range_total(res.headers.get("content-range"), len(rows))
            enriched = [self._attach_latest_job(dict(r)) for r in rows]
            return enriched, total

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
        if settings.is_supabase_db_configured:
            patch_body = {
                "generation_status": generation_status,
                "error_message": error_message,
                "updated_at": now,
            }
            self._request(
                "PATCH",
                "projects",
                params={"id": f"eq.{project_id}"},
                json_body=patch_body,
            )
            return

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

    def delete_project(self, project_id: str, user_id: str) -> Optional[dict[str, Any]]:
        if settings.is_supabase_db_configured:
            existing = self.get_project(project_id, user_id)
            if not existing:
                return None
            self._request(
                "DELETE",
                "projects",
                params={"id": f"eq.{project_id}", "user_id": f"eq.{user_id}"},
            )
            return existing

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
        db_row = {
            "id": job_id,
            "project_id": project_id,
            "user_id": user_id,
            "status": "queued",
            "current_stage": "Preparing AI Model",
            "progress": None,
            "model_provider": model_provider,
            "output_glb_path": output_glb_path,
            "started_at": now,
            "completed_at": None,
            "error_message": None,
        }

        if settings.is_supabase_db_configured:
            res = self._request("POST", "generation_jobs", json_body=db_row)
            rows = res.json()
            created = rows[0] if rows else dict(db_row)
            created["image_id"] = image_id
            created["message"] = "Queued for AI 3D reconstruction."
            return created

        record = {
            **db_row,
            "image_id": image_id,
            "message": "Queued for AI 3D reconstruction.",
        }
        with self._lock:
            self._jobs[job_id] = record
            self._save_local_db()
        return dict(record)

    def get_job(self, job_id: str, user_id: Optional[str] = None) -> Optional[dict[str, Any]]:
        if settings.is_supabase_db_configured:
            params: dict[str, str] = {"id": f"eq.{job_id}"}
            if user_id is not None:
                params["user_id"] = f"eq.{user_id}"
            res = self._request("GET", "generation_jobs", params=params)
            rows = res.json()
            if not rows:
                return None
            job = dict(rows[0])
            # Hydrate image_id from parent project and default message from status/stage
            proj = self.get_project(job["project_id"], job["user_id"])
            job["image_id"] = proj["original_image_id"] if proj else ""
            job["message"] = job.get("error_message") or job.get("current_stage") or job["status"]
            return job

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
        output_glb_path: Optional[str] = None,
        error_message: Optional[str] = None,
    ) -> None:
        now = _utc_now_iso()
        if settings.is_supabase_db_configured:
            patch_body: dict[str, Any] = {
                "status": status,
                "current_stage": current_stage,
                "error_message": error_message,
            }
            if output_glb_path is not None:
                patch_body["output_glb_path"] = output_glb_path
            if status in {"completed", "failed"}:
                patch_body["completed_at"] = now
            self._request(
                "PATCH",
                "generation_jobs",
                params={"id": f"eq.{job_id}"},
                json_body=patch_body,
            )
            return

        with self._lock:
            job = self._jobs.get(job_id)
            if not job:
                return
            job["status"] = status
            job["current_stage"] = current_stage
            job["message"] = message
            if output_glb_path is not None:
                job["output_glb_path"] = output_glb_path
            job["error_message"] = error_message
            if status in {"completed", "failed"}:
                job["completed_at"] = now
            self._save_local_db()


database_service = DatabaseService()
