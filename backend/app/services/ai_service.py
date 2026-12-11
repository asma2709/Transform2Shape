import importlib
import os
import sys
import threading
from pathlib import Path
from typing import Any, Optional

import cv2
import httpx
import numpy as np
import trimesh
from PIL import Image

from app.config import settings


class ModelNotConfiguredError(RuntimeError):
    """Raised when no pretrained 3D reconstruction model or endpoint is configured."""


_model_lock = threading.Lock()
_inference_lock = threading.Lock()
_cached_triposr_model: Optional[Any] = None
_cached_triposr_device: Optional[str] = None


def _refresh_ai_settings_if_needed() -> None:
    """
    If backend/.env was updated while uvicorn was running without a process restart,
    re-read Settings when ai_model_backend is still 'none'.
    """
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    if settings.ai_model_backend.strip().lower() == "none":
        fresh = type(settings)()
        if fresh.ai_model_backend.strip().lower() != "none":
            settings.ai_model_backend = fresh.ai_model_backend
            settings.ai_device = fresh.ai_device
            settings.triposr_repo_path = fresh.triposr_repo_path
            settings.triposr_chunk_size = fresh.triposr_chunk_size
            settings.triposr_mc_resolution = fresh.triposr_mc_resolution
            settings.triposr_use_fp16 = fresh.triposr_use_fp16
            settings.remote_ai_url = fresh.remote_ai_url
            settings.remote_ai_timeout = fresh.remote_ai_timeout


def is_ai_model_configured() -> bool:
    """Return True only when TripoSR (local) or remote_triposr (Cloud GPU) is configured."""
    _refresh_ai_settings_if_needed()
    backend = settings.ai_model_backend.strip().lower()
    if backend == "triposr":
        return True
    if backend == "remote_triposr":
        return bool(settings.remote_ai_url.strip())
    return False


def clear_cached_model() -> None:
    """Clear the cached singleton model (useful in tests)."""
    global _cached_triposr_model, _cached_triposr_device
    with _model_lock:
        _cached_triposr_model = None
        _cached_triposr_device = None


def _center_foreground_on_square(
    rgba: Image.Image,
    target_size: int = 512,
    foreground_ratio: float = 0.85,
) -> Image.Image:
    """
    Crop tightly around the chair's non-transparent foreground and center it
    onto a neutral 50% gray square canvas, matching TripoSR's training framing.
    """
    alpha = np.array(rgba.getchannel("A"))
    ys, xs = np.where(alpha > 16)
    if len(xs) > 20 and len(ys) > 20:
        rgba = rgba.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))

    cw, ch = rgba.size
    max_fg = max(1, int(round(target_size * foreground_ratio)))
    scale = min(max_fg / max(cw, 1), max_fg / max(ch, 1))
    new_w = max(1, int(round(cw * scale)))
    new_h = max(1, int(round(ch * scale)))
    resized = rgba.resize((new_w, new_h), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (target_size, target_size), (127, 127, 127, 255))
    offset_x = (target_size - new_w) // 2
    offset_y = (target_size - new_h) // 2
    canvas.paste(resized, (offset_x, offset_y), resized)
    return canvas.convert("RGB")


def preprocess_image(image_path: Path, max_dimension: int = 512) -> Image.Image:
    """
    Chair-focused preprocessing pipeline using OpenCV, Pillow, and rembg:
    1. Load and validate RGB image via OpenCV.
    2. Resize longest edge to `max_dimension`.
    3. Remove background via `rembg` (if installed) and center the chair on a
       512x512 neutral 50% gray canvas for optimal TripoSR reconstruction.
    """
    bgr = cv2.imread(str(image_path), cv2.IMREAD_COLOR)
    if bgr is None:
        raise ValueError(f"Failed to read uploaded image at {image_path}")

    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    if rgb.size == 0 or not isinstance(rgb, np.ndarray):
        raise ValueError("Preprocessed image array is empty.")

    h, w = rgb.shape[:2]
    longest = max(h, w)
    if longest > max_dimension:
        scale = max_dimension / float(longest)
        new_w = max(1, int(round(w * scale)))
        new_h = max(1, int(round(h * scale)))
        rgb = cv2.resize(rgb, (new_w, new_h), interpolation=cv2.INTER_AREA)

    pil_image = Image.fromarray(rgb)

    try:
        rembg_module = importlib.import_module("rembg")
        session = rembg_module.new_session("u2netp")
        rgba = rembg_module.remove(pil_image, session=session)
        if isinstance(rgba, Image.Image) and rgba.mode == "RGBA":
            return _center_foreground_on_square(rgba, target_size=max_dimension)
    except ImportError:
        pass
    except Exception:
        # Fallback to OpenCV border-distance foreground mask if ONNXRuntime runs out of memory
        h_s, w_s = rgb.shape[:2]
        bgr_s = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
        border = np.concatenate(
            [
                bgr_s[: max(2, h_s // 15), :, :].reshape(-1, 3),
                bgr_s[-max(2, h_s // 15) :, :, :].reshape(-1, 3),
                bgr_s[:, : max(2, w_s // 15), :].reshape(-1, 3),
                bgr_s[:, -max(2, w_s // 15) :, :].reshape(-1, 3),
            ],
            axis=0,
        )
        bg_med = np.median(border, axis=0)
        dist = np.linalg.norm(bgr_s.astype(np.float32) - bg_med.astype(np.float32), axis=2)
        mask = (dist > 24.0).astype(np.uint8) * 255
        rgba_arr = np.dstack([rgb, mask])
        return _center_foreground_on_square(
            Image.fromarray(rgba_arr, mode="RGBA"),
            target_size=max_dimension,
        )

    return pil_image


def _ensure_torchmcubes_shim() -> None:
    """
    Provide a pure-Python marching_cubes fallback using scikit-image when
    `torchmcubes` is not installed (e.g. Windows without MSVC Build Tools).
    """
    if "torchmcubes" in sys.modules:
        return
    try:
        importlib.import_module("torchmcubes")
        return
    except ImportError:
        pass

    import types
    import torch
    from skimage.measure import marching_cubes as sk_marching_cubes

    shim = types.ModuleType("torchmcubes")

    def marching_cubes(volume: torch.Tensor, level: float = 0.0):
        vol_np = volume.detach().cpu().numpy()
        verts, faces, _, _ = sk_marching_cubes(vol_np, level=float(level))
        # TripoSR's MarchingCubeHelper swaps [2, 1, 0], so pre-swap to preserve (x, y, z)
        verts = np.ascontiguousarray(verts[:, [2, 1, 0]], dtype=np.float32)
        faces = np.ascontiguousarray(faces, dtype=np.int64)
        return torch.from_numpy(verts).to(volume.device), torch.from_numpy(faces).to(volume.device)

    shim.marching_cubes = marching_cubes
    sys.modules["torchmcubes"] = shim


def _import_tsr_class() -> Any:
    """Import TripoSR's `TSR` class from installed package or TRIPOSR_REPO_PATH."""
    _ensure_torchmcubes_shim()

    repo_path = settings.triposr_repo_path.strip()
    if repo_path:
        candidate = Path(repo_path)
        if not candidate.is_absolute():
            candidate = Path(__file__).resolve().parent.parent.parent / candidate
        resolved = str(candidate.resolve())
        if resolved not in sys.path:
            sys.path.insert(0, resolved)

    try:
        tsr_system = importlib.import_module("tsr.system")
        return tsr_system.TSR
    except ImportError as exc:
        raise ModelNotConfiguredError(
            "TripoSR (`tsr`) is not installed. Clone VAST-AI-Research/TripoSR, "
            "set TRIPOSR_REPO_PATH in backend/.env, and install PyTorch + TripoSR dependencies."
        ) from exc


def _resolve_device(torch_module: Any) -> str:
    requested = settings.ai_device.strip().lower()
    if requested.startswith("cuda") and torch_module.cuda.is_available():
        return requested
    return "cpu"


def _get_triposr_model() -> tuple[Any, str, Any]:
    """
    Load pretrained TripoSR weights once and cache the model instance for reuse
    across all subsequent generation requests.
    """
    global _cached_triposr_model, _cached_triposr_device

    try:
        torch_module = importlib.import_module("torch")
    except ImportError as exc:
        raise ModelNotConfiguredError(
            "PyTorch (`torch`) is not installed in backend/.venv. "
            "Install PyTorch before enabling local TripoSR inference."
        ) from exc

    with _model_lock:
        if _cached_triposr_model is not None and _cached_triposr_device is not None:
            return _cached_triposr_model, _cached_triposr_device, torch_module

        TSR = _import_tsr_class()
        device = _resolve_device(torch_module)

        model = TSR.from_pretrained(
            settings.triposr_model_id,
            config_name="config.yaml",
            weight_name="model.ckpt",
        )
        model.renderer.set_chunk_size(settings.triposr_chunk_size)

        if device.startswith("cuda") and settings.triposr_use_fp16:
            model.to(device=device, dtype=torch_module.float16)
        else:
            model.to(device=device)

        model.eval()
        _cached_triposr_model = model
        _cached_triposr_device = device
        return model, device, torch_module


def _run_triposr_inference(pil_image: Image.Image, output_glb_path: Path) -> None:
    """
    Run local TripoSR inference using the cached singleton model and export
    a textured (vertex-colored) GLB mesh to `output_glb_path`.
    """
    model, device, torch_module = _get_triposr_model()

    with _inference_lock:
        try:
            with torch_module.no_grad():
                if device.startswith("cuda") and settings.triposr_use_fp16:
                    with torch_module.autocast(device_type="cuda", dtype=torch_module.float16):
                        scene_codes = model([pil_image], device=device)
                else:
                    scene_codes = model([pil_image], device=device)

                meshes = model.extract_mesh(
                    scene_codes,
                    has_vertex_color=True,
                    resolution=settings.triposr_mc_resolution,
                )

            if not meshes:
                raise RuntimeError("TripoSR returned no 3D meshes.")

            meshes[0].export(str(output_glb_path), file_type="glb")
        except RuntimeError as exc:
            if "out of memory" in str(exc).lower():
                raise RuntimeError(
                    "GPU ran out of VRAM during TripoSR inference (4 GB VRAM limit). "
                    "Close GPU-heavy apps, set AI_DEVICE=cpu, or switch to AI_MODEL_BACKEND=remote_triposr."
                ) from exc
            raise
        finally:
            if device.startswith("cuda") and torch_module.cuda.is_available():
                torch_module.cuda.empty_cache()


def _run_remote_triposr_inference(image_path: Path, output_glb_path: Path) -> None:
    """
    Send the preprocessed image to a remote Cloud GPU TripoSR endpoint
    (e.g., Google Colab T4 + Cloudflare Tunnel) and save the returned GLB file.
    """
    endpoint = settings.remote_ai_url.strip()
    if not endpoint:
        raise ModelNotConfiguredError(
            "REMOTE_AI_URL is not set. Configure your Cloud GPU TripoSR endpoint URL in backend/.env."
        )

    pil_image = preprocess_image(image_path)
    temp_png_path = output_glb_path.with_suffix(".input.png")
    pil_image.save(temp_png_path, format="PNG")

    headers: dict[str, str] = {}
    api_key = settings.remote_ai_api_key.strip()
    if api_key:
        headers["X-API-Key"] = api_key

    try:
        with temp_png_path.open("rb") as img_file:
            response = httpx.post(
                endpoint,
                headers=headers,
                files={"file": ("input.png", img_file, "image/png")},
                timeout=settings.remote_ai_timeout,
            )
        response.raise_for_status()

        glb_bytes = response.content
        if not glb_bytes:
            raise RuntimeError("Remote AI endpoint returned an empty response.")
        if not glb_bytes.startswith(b"glTF"):
            raise RuntimeError(
                "Remote AI endpoint did not return a valid binary GLB file (missing glTF header)."
            )

        output_glb_path.write_bytes(glb_bytes)
    except httpx.TimeoutException as exc:
        raise RuntimeError(
            f"Remote Cloud GPU TripoSR request timed out after {settings.remote_ai_timeout}s."
        ) from exc
    except httpx.HTTPStatusError as exc:
        status_code = exc.response.status_code
        if status_code in (401, 403):
            raise RuntimeError(
                "Remote Cloud GPU TripoSR worker rejected authentication (check REMOTE_AI_API_KEY)."
            ) from exc
        raise RuntimeError(
            f"Remote Cloud GPU TripoSR worker returned HTTP {status_code}: {exc.response.text[:200]}"
        ) from exc
    except httpx.RequestError as exc:
        raise RuntimeError(
            f"Cannot reach remote Cloud GPU TripoSR worker at {endpoint}. "
            "Ensure Google Colab and Cloudflare Tunnel are running."
        ) from exc
    finally:
        if temp_png_path.is_file():
            temp_png_path.unlink(missing_ok=True)


def validate_generated_glb(glb_path: Path) -> None:
    """
    Verify the generated GLB file exists, is a valid binary glTF (`b'glTF'`),
    and contains non-empty 3D mesh geometry (vertices and faces) via Trimesh.
    """
    if not glb_path.is_file() or glb_path.stat().st_size == 0:
        raise RuntimeError("AI inference finished without producing a valid GLB file.")

    with glb_path.open("rb") as f:
        header = f.read(4)
    if header != b"glTF":
        raise RuntimeError("Generated output does not have a valid binary glTF header.")

    loaded = trimesh.load(str(glb_path), file_type="glb")
    if loaded is None:
        raise RuntimeError("Generated GLB file could not be parsed by Trimesh.")

    mesh = loaded.to_geometry() if isinstance(loaded, trimesh.Scene) else loaded
    if not hasattr(mesh, "vertices") or len(mesh.vertices) < 4:
        raise RuntimeError("Generated GLB contains insufficient 3D vertex geometry.")
    if not hasattr(mesh, "faces") or len(mesh.faces) < 4:
        raise RuntimeError("Generated GLB contains insufficient 3D face geometry.")


def generate_3d_from_image(image_path: Path, output_glb_path: Path) -> Path:
    """
    Main entry point called by the background worker to reconstruct a 3D GLB model
    from a 2D object image. Never creates fake or placeholder 3D models.
    """
    if not is_ai_model_configured():
        backend_mode = settings.ai_model_backend.strip().lower()
        if backend_mode == "remote_triposr" and not settings.remote_ai_url.strip():
            raise ModelNotConfiguredError(
                "Remote AI 3D reconstruction endpoint is not configured yet. "
                "Set REMOTE_AI_URL in your backend environment variables (Render or backend/.env) "
                "to your active Cloud GPU TripoSR /predict URL."
            )
        raise ModelNotConfiguredError(
            "AI 3D reconstruction model is not configured yet. "
            "For shared cloud deployment, set AI_MODEL_BACKEND=remote_triposr and REMOTE_AI_URL "
            "on your Render backend (or AI_MODEL_BACKEND=triposr in backend/.env for local inference)."
        )

    backend = settings.ai_model_backend.strip().lower()

    output_glb_path.parent.mkdir(parents=True, exist_ok=True)

    if backend == "triposr":
        pil_image = preprocess_image(image_path)
        _run_triposr_inference(pil_image, output_glb_path)
    elif backend == "remote_triposr":
        _run_remote_triposr_inference(image_path, output_glb_path)

    validate_generated_glb(output_glb_path)
    return output_glb_path
