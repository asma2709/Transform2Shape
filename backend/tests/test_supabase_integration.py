import io
from pathlib import Path

import trimesh
from fastapi.testclient import TestClient
from PIL import Image

from app.config import settings
from app.main import app
from app.routes import generate as generate_route
from app.services.database_service import database_service
from app.services.storage_service import storage_service

client = TestClient(app)


def _make_png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=(14, 165, 233)).save(buf, format="PNG")
    return buf.getvalue()


def _make_glb_bytes() -> bytes:
    return trimesh.creation.box(extents=(1.0, 1.0, 1.0)).export(file_type="glb")


def test_supabase_database_and_storage_end_to_end(monkeypatch):
    """
    Simulate Supabase PostgREST + Storage HTTP APIs to verify zero reliance on
    local_db.json or local disk when Supabase is configured.
    """
    pg_tables = {"projects": {}, "generation_jobs": {}}
    storage_buckets = {"uploads": {}, "models": {}}

    class FakeHttpResponse:
        def __init__(self, status_code=200, json_data=None, content=b"", headers=None):
            self.status_code = status_code
            self._json = json_data
            self.content = content
            self.headers = headers or {}

        def json(self):
            return self._json

        def raise_for_status(self):
            if self.status_code >= 400:
                raise RuntimeError(f"HTTP {self.status_code}")

    def fake_db_request(method, url, headers=None, params=None, json=None, timeout=20):
        table = url.rstrip("/").split("/")[-1]
        params = params or {}
        if method == "POST":
            row = dict(json)
            pg_tables[table][row["id"]] = row
            return FakeHttpResponse(201, [row])
        if method == "GET":
            rows = list(pg_tables[table].values())
            for k, v in params.items():
                if isinstance(v, str) and v.startswith("eq."):
                    val = v[3:]
                    rows = [r for r in rows if str(r.get(k)) == val]
            return FakeHttpResponse(
                200,
                rows,
                headers={"content-range": f"0-{max(len(rows)-1, 0)}/{len(rows)}"},
            )
        if method == "PATCH":
            target_id = params.get("id", "")[3:]
            row = pg_tables[table].get(target_id)
            if row:
                row.update(json)
            return FakeHttpResponse(200, [row] if row else [])
        if method == "DELETE":
            target_id = params.get("id", "")[3:]
            removed = pg_tables[table].pop(target_id, None)
            return FakeHttpResponse(200, [removed] if removed else [])
        return FakeHttpResponse(404, [])

    def fake_storage_post(url, headers=None, content=b"", timeout=60):
        # /storage/v1/object/{bucket}/{object_path}
        after = url.split("/storage/v1/object/", 1)[1]
        bucket, obj_path = after.split("/", 1)
        storage_buckets[bucket][obj_path] = content
        return FakeHttpResponse(200, {"Key": f"{bucket}/{obj_path}"})

    def fake_storage_get(url, headers=None, timeout=60):
        after = url.split("/storage/v1/object/authenticated/", 1)[1]
        bucket, obj_path = after.split("/", 1)
        data = storage_buckets[bucket].get(obj_path)
        if data is None:
            return FakeHttpResponse(404)
        return FakeHttpResponse(200, content=data)

    def fake_storage_delete(url, headers=None, timeout=30):
        after = url.split("/storage/v1/object/", 1)[1]
        bucket, obj_path = after.split("/", 1)
        storage_buckets[bucket].pop(obj_path, None)
        return FakeHttpResponse(200, {})

    monkeypatch.setattr(settings, "supabase_url", "https://demo.supabase.co")
    monkeypatch.setattr(settings, "supabase_service_role_key", "service-role-key")
    monkeypatch.setattr(settings, "storage_backend", "supabase")
    monkeypatch.setattr(settings, "execution_mode", "sync")
    monkeypatch.setattr(settings, "auth_mode", "local_dev")

    monkeypatch.setattr("app.services.database_service.httpx.request", fake_db_request)
    monkeypatch.setattr("app.services.storage_service.httpx.post", fake_storage_post)
    monkeypatch.setattr("app.services.storage_service.httpx.get", fake_storage_get)
    monkeypatch.setattr("app.services.storage_service.httpx.delete", fake_storage_delete)

    glb_bytes = _make_glb_bytes()

    def fake_inference(image_path: Path, output_glb_path: Path) -> Path:
        output_glb_path.write_bytes(glb_bytes)
        return output_glb_path

    monkeypatch.setattr(generate_route, "generate_3d_from_image", fake_inference)

    # 1. Upload image -> stored in Supabase Storage `uploads` bucket & `projects` table
    up_res = client.post(
        "/api/upload",
        files={"file": ("cloud-item.png", _make_png_bytes(), "image/png")},
    )
    assert up_res.status_code == 201
    up_data = up_res.json()
    assert len(storage_buckets["uploads"]) == 1
    assert up_data["project_id"] in pg_tables["projects"]

    # 2. Generate synchronously (Vercel serverless mode) -> saved in `models` bucket
    gen_res = client.post(
        "/api/generate",
        json={"image_id": up_data["image_id"], "project_id": up_data["project_id"]},
    )
    assert gen_res.status_code == 202
    gen_data = gen_res.json()
    assert gen_data["status"] == "completed"
    assert gen_data["current_stage"] == "Completed"
    assert len(storage_buckets["models"]) == 1
    assert gen_data["job_id"] in pg_tables["generation_jobs"]

    # 3. Retrieve model & image from Supabase Storage
    model_res = client.get(f"/api/model/{gen_data['job_id']}")
    assert model_res.status_code == 200
    assert model_res.content == glb_bytes

    img_res = client.get(f"/api/uploads/{up_data['image_id']}")
    assert img_res.status_code == 200

    # 4. List & delete project -> cleans up Supabase DB and Storage
    list_res = client.get("/api/projects")
    assert list_res.status_code == 200
    assert list_res.json()["total"] == 1

    del_res = client.delete(f"/api/projects/{up_data['project_id']}")
    assert del_res.status_code == 204
    assert len(pg_tables["projects"]) == 0
    assert len(storage_buckets["uploads"]) == 0
    assert len(storage_buckets["models"]) == 0
