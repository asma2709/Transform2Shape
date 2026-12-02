import io
import threading
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from PIL import Image, UnidentifiedImageError

from app.config import settings
from app.schemas.responses import JobState


@dataclass
class JobRecord:
    job_id: str
    image_id: str
    status: JobState
    message: str
    output_path: Path
    error: Optional[str] = None


class StorageService:
    """Thread-safe local storage for uploaded images and 3D generation job state."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._images: dict[str, Path] = {}
        self._jobs: dict[str, JobRecord] = {}

    def save_upload(self, file_bytes: bytes, original_filename: str) -> tuple[str, Path]:
        # Verify the uploaded bytes are a real JPG or PNG image
        try:
            with Image.open(io.BytesIO(file_bytes)) as img:
                img_format = (img.format or "").upper()
                img.verify()
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise ValueError("Uploaded file is not a valid JPG or PNG image.") from exc

        if img_format not in {"JPEG", "PNG"}:
            raise ValueError(f"Unsupported image format '{img_format}'. Only JPG and PNG are allowed.")

        ext = ".jpg" if img_format == "JPEG" else ".png"
        image_id = uuid.uuid4().hex
        dest_path = settings.upload_path / f"{image_id}{ext}"
        dest_path.write_bytes(file_bytes)

        with self._lock:
            self._images[image_id] = dest_path

        return image_id, dest_path

    def get_image_path(self, image_id: str) -> Optional[Path]:
        with self._lock:
            cached = self._images.get(image_id)
        if cached and cached.is_file():
            return cached

        # Fallback scan in case the server restarted after upload
        for ext in (".jpg", ".jpeg", ".png"):
            candidate = settings.upload_path / f"{image_id}{ext}"
            if candidate.is_file():
                with self._lock:
                    self._images[image_id] = candidate
                return candidate
        return None

    def create_job(self, image_id: str) -> JobRecord:
        job_id = uuid.uuid4().hex[:16]
        output_path = settings.output_path / f"{job_id}.glb"
        record = JobRecord(
            job_id=job_id,
            image_id=image_id,
            status="queued",
            message="Queued for AI 3D reconstruction.",
            output_path=output_path,
        )
        with self._lock:
            self._jobs[job_id] = record
        return record

    def get_job(self, job_id: str) -> Optional[JobRecord]:
        with self._lock:
            return self._jobs.get(job_id)

    def update_job(
        self,
        job_id: str,
        *,
        status: JobState,
        message: str,
        error: Optional[str] = None,
    ) -> Optional[JobRecord]:
        with self._lock:
            record = self._jobs.get(job_id)
            if record is None:
                return None
            record.status = status
            record.message = message
            record.error = error
            return record


storage_service = StorageService()
