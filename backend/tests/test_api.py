import io
from pathlib import Path

import jwt
import trimesh
from fastapi.testclient import TestClient
from PIL import Image

from app.config import settings
from app.main import app
from app.routes import generate as generate_route
from app.services.database_service import database_service
from app.services.storage_service import storage_service

client = TestClient(app)


def _make_image_bytes(fmt: str = "PNG") -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (64, 64), color=(12, 165, 233))
    img.save(buf, format=fmt)
    return buf.getvalue()


def _make_valid_glb_bytes() -> bytes:
    mesh = trimesh.creation.box(extents=(1.0, 1.0, 1.0))
    return mesh.export(file_type="glb")


def test_health_endpoint(monkeypatch):
    monkeypatch.setattr(settings, "ai_model_backend", "none")
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["service"] == "transform2shape-backend"
    assert data["ai_model_configured"] is False
    assert data["persistence_mode"] == "local"


def test_upload_valid_png_and_jpg_with_analysis():
    png_bytes = _make_image_bytes("PNG")
    res_png = client.post(
        "/api/upload",
        files={"file": ("sample.png", png_bytes, "image/png")},
    )
    assert res_png.status_code == 201
    png_data = res_png.json()
    assert png_data["image_id"]
    assert png_data["project_id"]
    assert png_data["content_type"] == "image/png"
    assert png_data["analysis"]["width"] == 64
    assert png_data["analysis"]["height"] == 64
    assert len(png_data["analysis"]["dominant_colors"]) == 3

    jpg_bytes = _make_image_bytes("JPEG")
    res_jpg = client.post(
        "/api/upload",
        files={"file": ("sample.jpg", jpg_bytes, "image/jpeg")},
    )
    assert res_jpg.status_code == 201
    jpg_data = res_jpg.json()

    # Cleanup
    for item in (png_data, jpg_data):
        client.delete(f"/api/projects/{item['project_id']}")


def test_upload_rejects_invalid_and_empty_files():
    res_txt = client.post(
        "/api/upload",
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert res_txt.status_code == 400

    res_corrupt = client.post(
        "/api/upload",
        files={"file": ("fake.png", b"not-an-image", "image/png")},
    )
    assert res_corrupt.status_code == 400

    res_empty = client.post(
        "/api/upload",
        files={"file": ("empty.png", b"", "image/png")},
    )
    assert res_empty.status_code == 400


def test_generate_missing_image_returns_404():
    res = client.post("/api/generate", json={"image_id": "nonexistent_id"})
    assert res.status_code == 404


def test_generate_without_ai_model_reports_failed_honestly(monkeypatch):
    monkeypatch.setattr(settings, "ai_model_backend", "none")
    png_bytes = _make_image_bytes("PNG")
    upload_res = client.post(
        "/api/upload",
        files={"file": ("chair.png", png_bytes, "image/png")},
    )
    assert upload_res.status_code == 201
    upload_data = upload_res.json()

    gen_res = client.post(
        "/api/generate",
        json={
            "image_id": upload_data["image_id"],
            "project_id": upload_data["project_id"],
            "filename": "chair.png",
        },
    )
    assert gen_res.status_code == 202
    job_id = gen_res.json()["job_id"]

    status_res = client.get(f"/api/status/{job_id}")
    assert status_res.status_code == 200
    status_data = status_res.json()
    assert status_data["status"] == "failed"
    assert "not configured" in status_data["error"].lower()

    model_res = client.get(f"/api/model/{job_id}")
    assert model_res.status_code == 422

    client.delete(f"/api/projects/{upload_data['project_id']}")


def test_full_flow_projects_and_exports_with_mocked_inference(monkeypatch):
    png_bytes = _make_image_bytes("PNG")
    upload_res = client.post(
        "/api/upload",
        files={"file": ("lamp.png", png_bytes, "image/png")},
    )
    assert upload_res.status_code == 201
    upload_data = upload_res.json()
    image_id = upload_data["image_id"]
    project_id = upload_data["project_id"]

    glb_bytes = _make_valid_glb_bytes()

    def fake_inference(image_path: Path, output_glb_path: Path) -> Path:
        output_glb_path.write_bytes(glb_bytes)
        return output_glb_path

    monkeypatch.setattr(generate_route, "generate_3d_from_image", fake_inference)

    gen_res = client.post(
        "/api/generate",
        json={"image_id": image_id, "project_id": project_id},
    )
    assert gen_res.status_code == 202
    job_id = gen_res.json()["job_id"]

    status_res = client.get(f"/api/status/{job_id}")
    assert status_res.status_code == 200
    assert status_res.json()["status"] == "completed"
    assert status_res.json()["current_stage"] == "Completed"

    # Model & Export (GLB, OBJ, STL)
    model_res = client.get(f"/api/model/{job_id}")
    assert model_res.status_code == 200
    assert model_res.content == glb_bytes

    dl_glb = client.get(f"/api/download/{job_id}?format=glb")
    assert dl_glb.status_code == 200
    assert f"transform2shape-{job_id}.glb" in dl_glb.headers.get("content-disposition", "")

    dl_obj = client.get(f"/api/download/{job_id}?format=obj")
    assert dl_obj.status_code == 200
    assert f"transform2shape-{job_id}.obj" in dl_obj.headers.get("content-disposition", "")

    dl_stl = client.get(f"/api/download/{job_id}?format=stl")
    assert dl_stl.status_code == 200
    assert f"transform2shape-{job_id}.stl" in dl_stl.headers.get("content-disposition", "")

    # Projects list, detail, analysis, image, and delete
    list_res = client.get("/api/projects")
    assert list_res.status_code == 200
    assert any(item["id"] == project_id for item in list_res.json()["items"])

    detail_res = client.get(f"/api/projects/{project_id}")
    assert detail_res.status_code == 200
    assert detail_res.json()["generation_status"] == "completed"

    analysis_res = client.get(f"/api/projects/{project_id}/analysis")
    assert analysis_res.status_code == 200

    img_res = client.get(f"/api/uploads/{image_id}")
    assert img_res.status_code == 200

    del_res = client.delete(f"/api/projects/{project_id}")
    assert del_res.status_code == 204
    assert client.get(f"/api/projects/{project_id}").status_code == 404


def test_supabase_jwt_auth_and_ownership_isolation(monkeypatch):
    secret = "test-jwt-secret-for-unit-tests-only-32bytes"
    monkeypatch.setattr(settings, "auth_mode", "supabase")
    monkeypatch.setattr(settings, "supabase_url", "https://example.supabase.co")
    monkeypatch.setattr(settings, "supabase_jwt_secret", secret)

    # Unauthenticated request rejected
    unauth = client.get("/api/projects")
    assert unauth.status_code == 401

    token_user_a = jwt.encode(
        {"sub": "user-a-uuid", "email": "a@example.com", "aud": "authenticated"},
        secret,
        algorithm="HS256",
    )
    token_user_b = jwt.encode(
        {"sub": "user-b-uuid", "email": "b@example.com", "aud": "authenticated"},
        secret,
        algorithm="HS256",
    )

    png_bytes = _make_image_bytes("PNG")
    up_res = client.post(
        "/api/upload",
        headers={"Authorization": f"Bearer {token_user_a}"},
        files={"file": ("private.png", png_bytes, "image/png")},
    )
    assert up_res.status_code == 201
    proj_id = up_res.json()["project_id"]

    # User B cannot access or delete User A's project
    assert (
        client.get(
            f"/api/projects/{proj_id}",
            headers={"Authorization": f"Bearer {token_user_b}"},
        ).status_code
        == 404
    )
    assert (
        client.delete(
            f"/api/projects/{proj_id}",
            headers={"Authorization": f"Bearer {token_user_b}"},
        ).status_code
        == 404
    )

    # User A can delete their own project
    assert (
        client.delete(
            f"/api/projects/{proj_id}",
            headers={"Authorization": f"Bearer {token_user_a}"},
        ).status_code
        == 204
    )


def test_unknown_job_status_returns_404():
    res = client.get("/api/status/does_not_exist")
    assert res.status_code == 404


def test_local_auth_signup_login_profile_and_isolation(tmp_path, monkeypatch):
    from app.services.auth_service import local_auth_service

    monkeypatch.setattr(local_auth_service, "_users_path", tmp_path / "users.json")
    monkeypatch.setattr(local_auth_service, "_users", {})

    # Signup user
    signup_res = client.post(
        "/api/auth/signup",
        json={
            "full_name": "Jane Doe",
            "email": "jane@example.com",
            "password": "password123",
        },
    )
    assert signup_res.status_code == 201
    signup_data = signup_res.json()
    assert signup_data["access_token"]
    assert signup_data["user"]["email"] == "jane@example.com"

    # Duplicate email rejected
    dup_res = client.post(
        "/api/auth/signup",
        json={
            "full_name": "Jane Two",
            "email": "jane@example.com",
            "password": "password123",
        },
    )
    assert dup_res.status_code == 409

    # Wrong password rejected
    bad_login = client.post(
        "/api/auth/login",
        json={"email": "jane@example.com", "password": "wrongpassword"},
    )
    assert bad_login.status_code == 401

    # Valid login succeeds
    login_res = client.post(
        "/api/auth/login",
        json={"email": "jane@example.com", "password": "password123"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["access_token"]

    # /api/auth/me & /api/auth/profile work with Bearer token
    me_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 200
    assert me_res.json()["user"]["email"] == "jane@example.com"

    prof_res = client.patch(
        "/api/auth/profile",
        headers={"Authorization": f"Bearer {token}"},
        json={"full_name": "Jane Updated"},
    )
    assert prof_res.status_code == 200
    assert prof_res.json()["user"]["user_metadata"]["full_name"] == "Jane Updated"


def test_cors_allows_configured_frontend_url():
    import importlib
    import os
    from app import config as config_mod
    from app import main as main_mod

    prev_frontend = os.environ.get("FRONTEND_URL")
    os.environ["FRONTEND_URL"] = "https://transform2shape-icpvrqpol-asma2709s-projects.vercel.app/"
    try:
        importlib.reload(config_mod)
        importlib.reload(main_mod)
        cors_client = TestClient(main_mod.app)
        res = cors_client.get(
            "/api/health",
            headers={"Origin": "https://transform2shape-icpvrqpol-asma2709s-projects.vercel.app"},
        )
        assert res.status_code == 200
        assert (
            res.headers.get("access-control-allow-origin")
            == "https://transform2shape-icpvrqpol-asma2709s-projects.vercel.app"
        )
    finally:
        if prev_frontend is None:
            os.environ.pop("FRONTEND_URL", None)
        else:
            os.environ["FRONTEND_URL"] = prev_frontend
        importlib.reload(config_mod)
        importlib.reload(main_mod)

