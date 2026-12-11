import io
import threading
import uuid
from pathlib import Path
from typing import Optional

import httpx
from PIL import Image, UnidentifiedImageError

from app.config import settings


class StorageError(RuntimeError):
    """Raised when Supabase Storage upload, download, or delete fails."""


class StorageService:
    """
    Manages uploaded 2D images and generated 3D models using Supabase Storage
    (`uploads` and `models` buckets) when configured, or local disk in dev mode.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._images: dict[str, Path] = {}

    @property
    def storage_mode(self) -> str:
        return "supabase" if settings.is_supabase_storage_configured else "local"

    def _storage_headers(self, content_type: Optional[str] = None) -> dict[str, str]:
        key = settings.supabase_service_role_key.strip()
        headers = {
            "apikey": key,
            "Authorization": f"Bearer {key}",
        }
        if content_type:
            headers["Content-Type"] = content_type
        return headers

    def _storage_base_url(self) -> str:
        return f"{settings.supabase_url.strip().rstrip('/')}/storage/v1"

    def _upload_to_supabase(
        self,
        *,
        bucket: str,
        object_path: str,
        data: bytes,
        content_type: str,
    ) -> str:
        url = f"{self._storage_base_url()}/object/{bucket}/{object_path}"
        headers = {
            **self._storage_headers(content_type=content_type),
            "x-upsert": "true",
        }
        try:
            res = httpx.post(url, headers=headers, content=data, timeout=60)
            res.raise_for_status()
        except httpx.HTTPError as exc:
            raise StorageError(
                f"Failed to upload object to Supabase Storage ({bucket}/{object_path}): {exc}"
            ) from exc
        return f"supabase://{bucket}/{object_path}"

    def _download_from_supabase(self, supabase_uri: str) -> bytes:
        without_scheme = supabase_uri[len("supabase://") :]
        bucket, object_path = without_scheme.split("/", 1)
        url = f"{self._storage_base_url()}/object/authenticated/{bucket}/{object_path}"
        try:
            res = httpx.get(url, headers=self._storage_headers(), timeout=60)
            res.raise_for_status()
            return res.content
        except httpx.HTTPError as exc:
            raise StorageError(
                f"Failed to download object from Supabase Storage ({bucket}/{object_path}): {exc}"
            ) from exc

    def _delete_from_supabase(self, supabase_uri: str) -> None:
        without_scheme = supabase_uri[len("supabase://") :]
        bucket, object_path = without_scheme.split("/", 1)
        url = f"{self._storage_base_url()}/object/{bucket}/{object_path}"
        try:
            res = httpx.delete(url, headers=self._storage_headers(), timeout=30)
            if res.status_code not in (200, 204, 404):
                res.raise_for_status()
        except httpx.HTTPError:
            pass

    def save_upload(
        self,
        file_bytes: bytes,
        original_filename: str,
        user_id: str = "local",
    ) -> tuple[str, str]:
        try:
            with Image.open(io.BytesIO(file_bytes)) as img:
                img_format = (img.format or "").upper()
                img.verify()
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise ValueError("Uploaded file is not a valid JPG or PNG image.") from exc

        if img_format not in {"JPEG", "PNG"}:
            raise ValueError(
                f"Unsupported image format '{img_format}'. Only JPG and PNG are allowed."
            )

        ext = ".jpg" if img_format == "JPEG" else ".png"
        content_type = "image/jpeg" if img_format == "JPEG" else "image/png"
        image_id = uuid.uuid4().hex

        if settings.is_supabase_storage_configured:
            object_path = f"{user_id}/{image_id}{ext}"
            uri = self._upload_to_supabase(
                bucket="uploads",
                object_path=object_path,
                data=file_bytes,
                content_type=content_type,
            )
            return image_id, uri

        dest_path = settings.upload_path / f"{image_id}{ext}"
        dest_path.parent.mkdir(parents=True, exist_ok=True)
        dest_path.write_bytes(file_bytes)
        with self._lock:
            self._images[image_id] = dest_path
        return image_id, str(dest_path)

    def get_image_path(self, image_id: str) -> Optional[Path]:
        with self._lock:
            cached = self._images.get(image_id)
        if cached and cached.is_file():
            return cached

        for ext in (".jpg", ".jpeg", ".png"):
            candidate = settings.upload_path / f"{image_id}{ext}"
            if candidate.is_file():
                with self._lock:
                    self._images[image_id] = candidate
                return candidate
        return None

    def get_image_bytes(
        self,
        *,
        image_id: str,
        stored_path: Optional[str] = None,
    ) -> tuple[bytes, str]:
        if stored_path and stored_path.startswith("supabase://"):
            data = self._download_from_supabase(stored_path)
            media_type = (
                "image/jpeg"
                if stored_path.lower().endswith((".jpg", ".jpeg"))
                else "image/png"
            )
            return data, media_type

        local_path = Path(stored_path) if stored_path else self.get_image_path(image_id)
        if local_path is None or not local_path.is_file():
            local_path = self.get_image_path(image_id)
        if local_path is None or not local_path.is_file():
            raise FileNotFoundError(f"Uploaded image '{image_id}' is missing.")
        media_type = (
            "image/jpeg" if local_path.suffix.lower() in {".jpg", ".jpeg"} else "image/png"
        )
        return local_path.read_bytes(), media_type

    def save_generated_model(self, *, job_id: str, user_id: str, glb_bytes: bytes) -> str:
        if settings.is_supabase_storage_configured:
            object_path = f"{user_id}/{job_id}.glb"
            return self._upload_to_supabase(
                bucket="models",
                object_path=object_path,
                data=glb_bytes,
                content_type="model/gltf-binary",
            )

        dest_path = settings.output_path / f"{job_id}.glb"
        dest_path.parent.mkdir(parents=True, exist_ok=True)
        dest_path.write_bytes(glb_bytes)
        return str(dest_path)

    def get_model_bytes(self, stored_path: str) -> bytes:
        if stored_path.startswith("supabase://"):
            return self._download_from_supabase(stored_path)

        path = Path(stored_path)
        if not path.is_file():
            raise FileNotFoundError("Generated GLB file is missing.")
        return path.read_bytes()

    def delete_stored_object(self, stored_path: Optional[str]) -> None:
        if not stored_path:
            return
        if stored_path.startswith("supabase://"):
            self._delete_from_supabase(stored_path)
            return
        path = Path(stored_path)
        if path.is_file():
            path.unlink(missing_ok=True)


storage_service = StorageService()
