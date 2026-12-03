from contextlib import nullcontext
from pathlib import Path
from types import SimpleNamespace

import pytest
import trimesh
from PIL import Image

from app.config import settings
from app.services import ai_service


def _create_valid_glb_bytes() -> bytes:
    mesh = trimesh.creation.box(extents=(1.0, 1.0, 1.0))
    return mesh.export(file_type="glb")


def test_preprocess_image_resizes_large_image(monkeypatch, tmp_path: Path):
    real_import_module = ai_service.importlib.import_module

    def fake_import(name: str):
        if name == "rembg":
            raise ImportError("skip rembg download in unit test")
        return real_import_module(name)

    monkeypatch.setattr(ai_service.importlib, "import_module", fake_import)
    img_path = tmp_path / "large.png"
    Image.new("RGB", (1024, 512), color=(40, 180, 220)).save(img_path)

    processed = ai_service.preprocess_image(img_path, max_dimension=512)
    assert processed.size == (512, 256)
    assert processed.mode == "RGB"


def test_triposr_singleton_reuses_loaded_model(monkeypatch, tmp_path: Path):
    ai_service.clear_cached_model()
    load_count = {"calls": 0}
    glb_bytes = _create_valid_glb_bytes()

    class FakeRenderer:
        def __init__(self):
            self.chunk_size = None

        def set_chunk_size(self, size: int):
            self.chunk_size = size

    class FakeMesh:
        def export(self, path: str, file_type: str = "glb"):
            Path(path).write_bytes(glb_bytes)

    class FakeTSRModel:
        def __init__(self):
            self.renderer = FakeRenderer()
            self.device = None

        @classmethod
        def from_pretrained(cls, model_id, config_name="config.yaml", weight_name="model.ckpt"):
            load_count["calls"] += 1
            return cls()

        def to(self, device=None, dtype=None):
            self.device = device
            return self

        def eval(self):
            return self

        def __call__(self, images, device=None):
            return ["fake_scene_code"]

        def extract_mesh(self, scene_codes, has_vertex_color=True, resolution=192):
            return [FakeMesh()]

    fake_torch = SimpleNamespace(
        float16="float16",
        cuda=SimpleNamespace(is_available=lambda: False, empty_cache=lambda: None),
        no_grad=lambda: nullcontext(),
        autocast=lambda **kwargs: nullcontext(),
    )

    real_import_module = ai_service.importlib.import_module

    def fake_import_module(name: str):
        if name == "torch":
            return fake_torch
        if name == "rembg":
            raise ImportError("rembg not installed in test")
        return real_import_module(name)

    monkeypatch.setattr(settings, "ai_model_backend", "triposr")
    monkeypatch.setattr(settings, "ai_device", "cpu")
    monkeypatch.setattr(ai_service, "_import_tsr_class", lambda: FakeTSRModel)
    monkeypatch.setattr(ai_service.importlib, "import_module", fake_import_module)

    img_path = tmp_path / "obj.png"
    Image.new("RGB", (128, 128), color=(255, 255, 255)).save(img_path)

    out1 = tmp_path / "out1.glb"
    out2 = tmp_path / "out2.glb"

    ai_service.generate_3d_from_image(img_path, out1)
    ai_service.generate_3d_from_image(img_path, out2)

    assert load_count["calls"] == 1
    assert out1.is_file() and out1.stat().st_size > 0
    assert out2.is_file() and out2.stat().st_size > 0
    ai_service.clear_cached_model()


def test_remote_triposr_inference_saves_and_validates_glb(monkeypatch, tmp_path: Path):
    glb_bytes = _create_valid_glb_bytes()
    real_import_module = ai_service.importlib.import_module

    def fake_import(name: str):
        if name == "rembg":
            raise ImportError("skip rembg download in unit test")
        return real_import_module(name)

    class FakeResponse:
        content = glb_bytes

        def raise_for_status(self):
            return None

    monkeypatch.setattr(ai_service.importlib, "import_module", fake_import)
    monkeypatch.setattr(settings, "ai_model_backend", "remote_triposr")
    monkeypatch.setattr(settings, "remote_ai_url", "https://example-gpu.local/predict")
    monkeypatch.setattr(ai_service.httpx, "post", lambda *args, **kwargs: FakeResponse())

    img_path = tmp_path / "obj.png"
    Image.new("RGB", (128, 128), color=(100, 150, 200)).save(img_path)
    out_glb = tmp_path / "remote.glb"

    result = ai_service.generate_3d_from_image(img_path, out_glb)
    assert result == out_glb
    assert out_glb.is_file()
    assert out_glb.read_bytes() == glb_bytes


def test_generate_raises_when_backend_not_configured(monkeypatch, tmp_path: Path):
    monkeypatch.setattr(settings, "ai_model_backend", "none")
    img_path = tmp_path / "obj.png"
    Image.new("RGB", (64, 64), color=(0, 0, 0)).save(img_path)

    with pytest.raises(ai_service.ModelNotConfiguredError):
        ai_service.generate_3d_from_image(img_path, tmp_path / "never.glb")


def _skip_rembg(monkeypatch):
    real_import_module = ai_service.importlib.import_module

    def fake_import(name: str):
        if name == "rembg":
            raise ImportError("skip rembg download in unit test")
        return real_import_module(name)

    monkeypatch.setattr(ai_service.importlib, "import_module", fake_import)


def test_remote_triposr_sends_api_key_header(monkeypatch, tmp_path: Path):
    _skip_rembg(monkeypatch)
    glb_bytes = _create_valid_glb_bytes()
    captured_headers = {}

    class FakeResponse:
        content = glb_bytes

        def raise_for_status(self):
            return None

    def fake_post(url, headers=None, files=None, timeout=None):
        captured_headers.update(headers or {})
        return FakeResponse()

    monkeypatch.setattr(settings, "ai_model_backend", "remote_triposr")
    monkeypatch.setattr(settings, "remote_ai_url", "https://example-gpu.local/predict")
    monkeypatch.setattr(settings, "remote_ai_api_key", "secret-gpu-key")
    monkeypatch.setattr(ai_service.httpx, "post", fake_post)

    img_path = tmp_path / "obj.png"
    Image.new("RGB", (128, 128), color=(100, 150, 200)).save(img_path)
    out_glb = tmp_path / "authed.glb"

    ai_service.generate_3d_from_image(img_path, out_glb)
    assert captured_headers.get("X-API-Key") == "secret-gpu-key"
    assert out_glb.read_bytes() == glb_bytes


def test_remote_triposr_rejects_invalid_glb_response(monkeypatch, tmp_path: Path):
    _skip_rembg(monkeypatch)

    class FakeResponse:
        content = b"<html>not a glb</html>"

        def raise_for_status(self):
            return None

    monkeypatch.setattr(settings, "ai_model_backend", "remote_triposr")
    monkeypatch.setattr(settings, "remote_ai_url", "https://example-gpu.local/predict")
    monkeypatch.setattr(ai_service.httpx, "post", lambda *args, **kwargs: FakeResponse())

    img_path = tmp_path / "obj.png"
    Image.new("RGB", (64, 64), color=(10, 20, 30)).save(img_path)
    out_glb = tmp_path / "invalid.glb"

    with pytest.raises(RuntimeError, match="valid binary GLB"):
        ai_service.generate_3d_from_image(img_path, out_glb)
    assert not out_glb.exists()


def test_remote_triposr_handles_unavailable_worker(monkeypatch, tmp_path: Path):
    _skip_rembg(monkeypatch)

    def fake_post(*args, **kwargs):
        raise ai_service.httpx.ConnectError("Connection refused")

    monkeypatch.setattr(settings, "ai_model_backend", "remote_triposr")
    monkeypatch.setattr(settings, "remote_ai_url", "https://offline-gpu.local/predict")
    monkeypatch.setattr(ai_service.httpx, "post", fake_post)

    img_path = tmp_path / "obj.png"
    Image.new("RGB", (64, 64), color=(10, 20, 30)).save(img_path)

    with pytest.raises(RuntimeError, match="Cannot reach remote Cloud GPU TripoSR worker"):
        ai_service.generate_3d_from_image(img_path, tmp_path / "out.glb")


def test_remote_triposr_handles_timeout(monkeypatch, tmp_path: Path):
    _skip_rembg(monkeypatch)

    def fake_post(*args, **kwargs):
        raise ai_service.httpx.ReadTimeout("Timed out")

    monkeypatch.setattr(settings, "ai_model_backend", "remote_triposr")
    monkeypatch.setattr(settings, "remote_ai_url", "https://slow-gpu.local/predict")
    monkeypatch.setattr(settings, "remote_ai_timeout", 30)
    monkeypatch.setattr(ai_service.httpx, "post", fake_post)

    img_path = tmp_path / "obj.png"
    Image.new("RGB", (64, 64), color=(10, 20, 30)).save(img_path)

    with pytest.raises(RuntimeError, match="timed out after 30s"):
        ai_service.generate_3d_from_image(img_path, tmp_path / "out.glb")


def test_remote_triposr_handles_http_5xx_and_auth_errors(monkeypatch, tmp_path: Path):
    _skip_rembg(monkeypatch)

    def make_status_error(code: int, text: str):
        req = ai_service.httpx.Request("POST", "https://gpu.local/predict")
        resp = ai_service.httpx.Response(code, text=text, request=req)
        return ai_service.httpx.HTTPStatusError("err", request=req, response=resp)

    monkeypatch.setattr(settings, "ai_model_backend", "remote_triposr")
    monkeypatch.setattr(settings, "remote_ai_url", "https://gpu.local/predict")

    img_path = tmp_path / "obj.png"
    Image.new("RGB", (64, 64), color=(10, 20, 30)).save(img_path)

    def fake_502(*args, **kwargs):
        raise make_status_error(502, "Bad Gateway")

    monkeypatch.setattr(ai_service.httpx, "post", fake_502)
    with pytest.raises(RuntimeError, match="HTTP 502"):
        ai_service.generate_3d_from_image(img_path, tmp_path / "out.glb")

    def fake_401(*args, **kwargs):
        raise make_status_error(401, "Unauthorized")

    monkeypatch.setattr(ai_service.httpx, "post", fake_401)
    with pytest.raises(RuntimeError, match="rejected authentication"):
        ai_service.generate_3d_from_image(img_path, tmp_path / "out.glb")


def test_remote_triposr_raises_when_url_missing(monkeypatch, tmp_path: Path):
    monkeypatch.setattr(settings, "ai_model_backend", "remote_triposr")
    monkeypatch.setattr(settings, "remote_ai_url", "")

    img_path = tmp_path / "obj.png"
    Image.new("RGB", (64, 64), color=(10, 20, 30)).save(img_path)

    with pytest.raises(ai_service.ModelNotConfiguredError):
        ai_service.generate_3d_from_image(img_path, tmp_path / "out.glb")

    with pytest.raises(ai_service.ModelNotConfiguredError, match="REMOTE_AI_URL"):
        ai_service._run_remote_triposr_inference(img_path, tmp_path / "out.glb")


def test_colab_worker_health_and_api_key_auth(monkeypatch, tmp_path: Path):
    import importlib
    import sys
    import types
    from fastapi.testclient import TestClient

    glb_bytes = _create_valid_glb_bytes()

    class FakeMesh:
        def export(self, path: str, file_type: str = "glb"):
            Path(path).write_bytes(glb_bytes)

    class FakeRenderer:
        def set_chunk_size(self, size: int):
            pass

    class FakeTSR:
        def __init__(self):
            self.renderer = FakeRenderer()

        @classmethod
        def from_pretrained(cls, *args, **kwargs):
            return cls()

        def to(self, device=None):
            return self

        def eval(self):
            return self

        def __call__(self, images, device=None):
            return ["scene"]

        def extract_mesh(self, scene_codes, has_vertex_color=True, resolution=256):
            return [FakeMesh()]

    fake_tsr_pkg = types.ModuleType("tsr")
    fake_tsr_sys = types.ModuleType("tsr.system")
    fake_tsr_sys.TSR = FakeTSR
    monkeypatch.setitem(sys.modules, "tsr", fake_tsr_pkg)
    monkeypatch.setitem(sys.modules, "tsr.system", fake_tsr_sys)
    monkeypatch.setenv("REMOTE_AI_API_KEY", "colab-secret")

    import colab_triposr_server
    importlib.reload(colab_triposr_server)
    monkeypatch.setattr(colab_triposr_server, "rembg", None)

    worker_client = TestClient(colab_triposr_server.app)

    health_res = worker_client.get("/health")
    assert health_res.status_code == 200
    assert health_res.json()["status"] == "ok"
    assert health_res.json()["api_key_required"] is True

    buf = tmp_path / "chair.png"
    Image.new("RGB", (64, 64), color=(120, 80, 50)).save(buf)
    img_bytes = buf.read_bytes()

    # Missing or wrong API key -> 401
    assert (
        worker_client.post("/predict", files={"file": ("c.png", img_bytes, "image/png")}).status_code
        == 401
    )
    assert (
        worker_client.post(
            "/predict",
            headers={"X-API-Key": "wrong"},
            files={"file": ("c.png", img_bytes, "image/png")},
        ).status_code
        == 401
    )

    # Valid API key -> 200 GLB
    ok_res = worker_client.post(
        "/predict",
        headers={"X-API-Key": "colab-secret"},
        files={"file": ("c.png", img_bytes, "image/png")},
    )
    assert ok_res.status_code == 200
    assert ok_res.content == glb_bytes
