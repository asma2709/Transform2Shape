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
