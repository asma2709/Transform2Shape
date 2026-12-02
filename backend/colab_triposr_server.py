"""
Ready-to-run TripoSR Cloud GPU Inference Server for Google Colab (T4 16 GB GPU).

Usage in Google Colab (Runtime -> Change runtime type -> T4 GPU):
    !git clone https://github.com/VAST-AI-Research/TripoSR.git
    !pip install -q -r TripoSR/requirements.txt fastapi uvicorn python-multipart trimesh rembg onnxruntime
    !wget -q https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -O cloudflared && chmod +x cloudflared

Then run this script and expose port 8001 with `./cloudflared tunnel --url http://localhost:8001`.
Copy the printed `https://*.trycloudflare.com` URL into `backend/.env`:
    AI_MODEL_BACKEND=remote_triposr
    REMOTE_AI_URL=https://<your-tunnel-url>/predict
"""

import io
import sys
import tempfile
from pathlib import Path

import torch
import uvicorn
from fastapi import FastAPI, File, UploadFile
from fastapi.responses import Response
from PIL import Image

sys.path.insert(0, "TripoSR")
from tsr.system import TSR  # noqa: E402

app = FastAPI(title="Transform2Shape Colab TripoSR Worker")

device = "cuda" if torch.cuda.is_available() else "cpu"
model = TSR.from_pretrained(
    "stabilityai/TripoSR",
    config_name="config.yaml",
    weight_name="model.ckpt",
)
model.renderer.set_chunk_size(8192)
model.to(device)
model.eval()


@app.post("/predict")
async def predict(file: UploadFile = File(...)) -> Response:
    image_bytes = await file.read()
    pil_image = Image.open(io.BytesIO(image_bytes)).convert("RGB")

    with torch.no_grad():
        scene_codes = model([pil_image], device=device)
        meshes = model.extract_mesh(scene_codes, has_vertex_color=True, resolution=256)

    with tempfile.NamedTemporaryFile(suffix=".glb") as tmp:
        meshes[0].export(tmp.name, file_type="glb")
        glb_bytes = Path(tmp.name).read_bytes()

    return Response(content=glb_bytes, media_type="model/gltf-binary")


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8001)
