"""
Ready-to-run TripoSR Cloud GPU Inference Server for Google Colab (T4 16 GB GPU).

Usage in Google Colab (Runtime -> Change runtime type -> T4 GPU):
    !git clone https://github.com/VAST-AI-Research/TripoSR.git
    !pip install -q -r TripoSR/requirements.txt fastapi uvicorn python-multipart trimesh rembg onnxruntime
    !wget -q https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -O cloudflared && chmod +x cloudflared

Optional API key protection:
    %env REMOTE_AI_API_KEY=your-shared-secret

Then run this script and expose port 8001 with `./cloudflared tunnel --url http://localhost:8001`.
Copy the printed `https://*.trycloudflare.com` URL into Render Environment Variables:
    AI_MODEL_BACKEND=remote_triposr
    REMOTE_AI_URL=https://<your-tunnel-url>/predict
    REMOTE_AI_API_KEY=your-shared-secret
"""

import hmac
import io
import os
import sys
import tempfile
from pathlib import Path
from typing import Optional

import torch
import uvicorn
from fastapi import FastAPI, File, Header, HTTPException, UploadFile, status
from fastapi.responses import Response
from PIL import Image

try:
    import rembg
except ImportError:
    rembg = None

sys.path.insert(0, "TripoSR")
from tsr.system import TSR  # noqa: E402

app = FastAPI(title="Transform2Shape Colab TripoSR Worker")

API_KEY = os.environ.get("REMOTE_AI_API_KEY", "").strip()
device = "cuda" if torch.cuda.is_available() else "cpu"

model = TSR.from_pretrained(
    "stabilityai/TripoSR",
    config_name="config.yaml",
    weight_name="model.ckpt",
)
model.renderer.set_chunk_size(8192)
model.to(device)
model.eval()


def _preprocess_for_triposr(
    pil_image: Image.Image,
    max_dim: int = 512,
    foreground_ratio: float = 0.85,
) -> Image.Image:
    rgb = pil_image.convert("RGB")
    w, h = rgb.size
    longest = max(w, h)
    if longest > max_dim:
        scale = max_dim / float(longest)
        rgb = rgb.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.Resampling.LANCZOS)

    if rembg is not None:
        rgba = rembg.remove(rgb)
        if isinstance(rgba, Image.Image) and rgba.mode == "RGBA":
            import numpy as np

            alpha = np.array(rgba.getchannel("A"))
            ys, xs = np.where(alpha > 16)
            if len(xs) > 20 and len(ys) > 20:
                rgba = rgba.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))
            cw, ch = rgba.size
            max_fg = max(1, int(round(max_dim * foreground_ratio)))
            fg_scale = min(max_fg / max(cw, 1), max_fg / max(ch, 1))
            nw = max(1, int(round(cw * fg_scale)))
            nh = max(1, int(round(ch * fg_scale)))
            resized = rgba.resize((nw, nh), Image.Resampling.LANCZOS)
            bg = Image.new("RGBA", (max_dim, max_dim), (127, 127, 127, 255))
            bg.paste(resized, ((max_dim - nw) // 2, (max_dim - nh) // 2), resized)
            return bg.convert("RGB")
    return rgb


def _verify_api_key(x_api_key: Optional[str]) -> None:
    if not API_KEY:
        return
    if not x_api_key or not hmac.compare_digest(x_api_key.strip(), API_KEY):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-API-Key header.",
        )


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "service": "transform2shape-colab-triposr",
        "device": device,
        "cuda_available": torch.cuda.is_available(),
        "rembg_available": rembg is not None,
        "api_key_required": bool(API_KEY),
    }


@app.post("/predict")
async def predict(
    file: UploadFile = File(...),
    x_api_key: Optional[str] = Header(default=None),
) -> Response:
    _verify_api_key(x_api_key)

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty image file.")

    try:
        pil_image = _preprocess_for_triposr(Image.open(io.BytesIO(image_bytes)))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid input image: {exc}",
        ) from exc

    with torch.no_grad():
        scene_codes = model([pil_image], device=device)
        meshes = model.extract_mesh(scene_codes, has_vertex_color=True, resolution=256)

    if not meshes:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="TripoSR returned no 3D meshes.",
        )

    with tempfile.TemporaryDirectory() as tmp_dir:
        out_path = Path(tmp_dir) / "output.glb"
        meshes[0].export(str(out_path), file_type="glb")
        glb_bytes = out_path.read_bytes()

    if not glb_bytes.startswith(b"glTF"):
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Exported file is not a valid binary GLB.",
        )

    return Response(content=glb_bytes, media_type="model/gltf-binary")


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8001)
