# Transform2Shape — FastAPI Backend & TripoSR Integration

## 1. Model Selection: TripoSR vs. Stable Fast 3D

- **TripoSR (`stabilityai/TripoSR`) — Selected**:
  - MIT license with ungated Hugging Face weights (`stabilityai/TripoSR`, ~1.7 GB).
  - Outputs a `trimesh.Trimesh` directly (`extract_mesh(..., has_vertex_color=True)`), enabling direct `.glb` export.
  - Supports FP16 + configurable `chunk_size` and CPU fallback.
- **Stable Fast 3D (`stabilityai/stable-fast-3d`) — Deferred**:
  - Requires gated Hugging Face access approval and custom CUDA C++ extensions (`nvdiffrast` / texture baker) that are difficult to compile on Windows, plus ~6–8+ GB VRAM.

---

## 2. Hardware & Environment Requirements

- **Minimum Recommended GPU**: 6–8 GB VRAM (NVIDIA T4 / RTX 3060 / L4) for ~1–3s inference.
- **Local Laptop GPU (RTX 3050 4 GB VRAM, Windows)**:
  - Windows display/WDDM uses ~400–500 MB VRAM, leaving ~3.6 GB free.
  - Local GPU inference with FP16 (`TRIPOSR_USE_FP16=true`, `TRIPOSR_CHUNK_SIZE=4096`, `TRIPOSR_MC_RESOLUTION=192`, `512px` max input) is borderline and may hit `CUDA out of memory` if browser/IDE hardware acceleration is active.
  - **CPU fallback** (`AI_DEVICE=cpu`, 16 GB RAM) avoids OOM but takes ~3–6 minutes per model.
- **Recommended for Hackathon Demo**: **Cloud GPU (`AI_MODEL_BACKEND=remote_triposr`)** using a free **Google Colab T4 (16 GB VRAM)** or RunPod/Modal endpoint.

---

## 3. Environment Variables (`backend/.env`)

Copy `backend/.env.example` to `backend/.env`:

```env
AI_MODEL_BACKEND=none          # "none", "triposr", or "remote_triposr"
AI_DEVICE=cuda                 # "cuda" or "cpu"

# Local TripoSR options
TRIPOSR_MODEL_ID=stabilityai/TripoSR
TRIPOSR_REPO_PATH=             # Path to cloned VAST-AI-Research/TripoSR repo
TRIPOSR_CHUNK_SIZE=4096
TRIPOSR_MC_RESOLUTION=192
TRIPOSR_USE_FP16=true

# Cloud GPU option (when AI_MODEL_BACKEND=remote_triposr)
REMOTE_AI_URL=                 # e.g. https://<your-tunnel-url>/predict
REMOTE_AI_TIMEOUT=180
```

---

## 4. Option A: Cloud GPU Setup (Google Colab T4 16 GB — Recommended)

1. Open a Google Colab notebook with **Runtime → Change runtime type → T4 GPU**.
2. Install TripoSR and a minimal FastAPI/Cloudflare Tunnel (or ngrok) worker:
   ```bash
   git clone https://github.com/VAST-AI-Research/TripoSR.git
   pip install -r TripoSR/requirements.txt
   pip install fastapi uvicorn python-multipart trimesh
   ```
3. Expose a `POST /predict` endpoint on Colab that accepts `file` (`UploadFile`), runs `TSR.from_pretrained("stabilityai/TripoSR", ...)`, exports `meshes[0].export(..., file_type="glb")`, and returns the `.glb` bytes.
4. Set in `backend/.env`:
   ```env
   AI_MODEL_BACKEND=remote_triposr
   REMOTE_AI_URL=https://<your-colab-tunnel-url>/predict
   ```

---

## 5. Option B: Local TripoSR Setup (Windows)

1. Install PyTorch with CUDA 12.x inside `backend\.venv`:
   ```powershell
   cd d:\Transform2Shape\backend
   .\.venv\Scripts\python.exe -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cu124
   ```
2. Clone TripoSR and install its dependencies (requires Visual Studio C++ Build Tools for `torchmcubes` on Windows):
   ```powershell
   git clone https://github.com/VAST-AI-Research/TripoSR.git third_party\TripoSR
   .\.venv\Scripts\python.exe -m pip install -r third_party\TripoSR\requirements.txt
   .\.venv\Scripts\python.exe -m pip install rembg onnxruntime
   ```
3. Set in `backend/.env`:
   ```env
   AI_MODEL_BACKEND=triposr
   AI_DEVICE=cuda
   TRIPOSR_REPO_PATH=third_party/TripoSR
   TRIPOSR_USE_FP16=true
   TRIPOSR_CHUNK_SIZE=4096
   ```
4. On the first `POST /api/generate` call, `huggingface_hub` automatically downloads `stabilityai/TripoSR` weights (~1.7 GB) into your local Hugging Face cache (`~/.cache/huggingface`) and keeps the model cached in memory for subsequent requests.

---

## 6. Running Backend & Tests

```powershell
cd d:\Transform2Shape\backend

# Run backend API server
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Run unit & API tests (mocked inference, no large weights needed)
.\.venv\Scripts\python.exe -m pytest -v
```
