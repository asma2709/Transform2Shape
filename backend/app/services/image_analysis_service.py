import importlib
import threading
from pathlib import Path
from typing import Any, Optional

import cv2
import numpy as np
from PIL import Image

from app.schemas.responses import ImageAnalysisResult

_classifier_lock = threading.Lock()
_cached_classifier: Optional[tuple[Any, Any, list[str]]] = None

FURNITURE_KEYWORDS = {
    "chair",
    "rocking_chair",
    "folding_chair",
    "barber_chair",
    "throne",
    "studio_couch",
    "sofa",
    "bench",
    "table",
    "desk",
    "wardrobe",
    "bookcase",
    "stool",
}


def _rgb_to_hex(rgb: np.ndarray) -> str:
    r, g, b = int(rgb[0]), int(rgb[1]), int(rgb[2])
    return f"#{r:02x}{g:02x}{b:02x}"


def _get_vision_classifier() -> Optional[tuple[Any, Any, list[str]]]:
    """
    Lazily load a lightweight pretrained MobileNetV3-Small classifier from torchvision
    if torch & torchvision are installed (skipped in lightweight serverless deployments).
    """
    global _cached_classifier
    with _classifier_lock:
        if _cached_classifier is not None:
            return _cached_classifier
        try:
            torch = importlib.import_module("torch")
            tv_models = importlib.import_module("torchvision.models")
            weights = tv_models.MobileNet_V3_Small_Weights.DEFAULT
            model = tv_models.mobilenet_v3_small(weights=weights)
            model.eval()
            preprocess = weights.transforms()
            categories = list(weights.meta.get("categories", []))
            _cached_classifier = (torch, (model, preprocess), categories)
            return _cached_classifier
        except Exception:
            return None


def _classify_object(bgr: np.ndarray) -> tuple[bool, Optional[str], Optional[str], Optional[float]]:
    classifier = _get_vision_classifier()
    if classifier is None:
        return False, None, None, None

    torch, (model, preprocess), categories = classifier
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    pil_img = Image.fromarray(rgb)
    tensor = preprocess(pil_img).unsqueeze(0)

    with torch.no_grad():
        logits = model(tensor)
        probs = torch.nn.functional.softmax(logits[0], dim=0)
        top_prob, top_idx = torch.max(probs, dim=0)

    idx = int(top_idx.item())
    confidence = round(float(top_prob.item()) * 100.0, 1)
    raw_label = categories[idx] if idx < len(categories) else "object"
    normalized = raw_label.lower().replace(" ", "_")

    if "chair" in normalized or normalized in {"throne", "rocking_chair", "folding_chair", "barber_chair"}:
        return True, "Furniture", "Chair", confidence
    if any(kw in normalized for kw in FURNITURE_KEYWORDS):
        return True, "Furniture", raw_label.title(), confidence

    return True, "General Object", raw_label.title(), confidence


def analyze_image(image_path: Path, run_classifier: bool = True) -> ImageAnalysisResult:
    """
    Perform OpenCV visual analysis (dimensions, dominant colors, brightness,
    sharpness quality, foreground coverage) plus optional pretrained MobileNetV3
    semantic object recognition when torch/torchvision are available.
    """
    bgr = cv2.imread(str(image_path), cv2.IMREAD_COLOR)
    if bgr is None:
        raise ValueError(f"Unable to read image for analysis: {image_path}")

    height, width = bgr.shape[:2]
    aspect_ratio = round(width / max(height, 1), 2)

    # Dominant colors via k-means clustering on a 64x64 thumbnail
    thumb = cv2.resize(bgr, (64, 64), interpolation=cv2.INTER_AREA)
    rgb_pixels = cv2.cvtColor(thumb, cv2.COLOR_BGR2RGB).reshape(-1, 3).astype(np.float32)

    k = 3
    criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 15, 1.0)
    _, labels, centers = cv2.kmeans(
        rgb_pixels, k, None, criteria, 3, cv2.KMEANS_PP_CENTERS
    )
    counts = np.bincount(labels.flatten(), minlength=k)
    sorted_indices = np.argsort(-counts)
    dominant_colors = [_rgb_to_hex(centers[idx]) for idx in sorted_indices]

    # Brightness assessment
    gray = cv2.cvtColor(thumb, cv2.COLOR_BGR2GRAY)
    mean_luminance = float(np.mean(gray))
    if mean_luminance < 75:
        brightness = "Dark"
    elif mean_luminance > 185:
        brightness = "Bright"
    else:
        brightness = "Balanced"

    # Sharpness / Image Quality via Laplacian variance
    full_gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    lap_var = float(cv2.Laplacian(full_gray, cv2.CV_64F).var())
    if lap_var >= 150:
        image_quality = "High (Sharp)"
    elif lap_var >= 45:
        image_quality = "Good"
    else:
        image_quality = "Low (Soft/Blurry)"

    # Edge complexity & basic foreground segmentation estimate
    edges = cv2.Canny(gray, 80, 180)
    edge_ratio = float(np.count_nonzero(edges)) / float(edges.size)
    if edge_ratio < 0.05:
        edge_complexity = "Simple Silhouette"
    elif edge_ratio < 0.14:
        edge_complexity = "Moderate Detail"
    else:
        edge_complexity = "High Surface Detail"

    semantic_available = False
    object_category = None
    object_name = None
    confidence = None

    if run_classifier:
        try:
            semantic_available, object_category, object_name, confidence = _classify_object(bgr)
        except Exception:
            semantic_available = False

    if semantic_available and object_name:
        description = (
            f"Detected {object_category}: {object_name} ({confidence}% confidence). "
            f"{width}×{height}px, {brightness.lower()} lighting, {image_quality.lower()} quality."
        )
    else:
        description = (
            f"{width}×{height}px image with {brightness.lower()} lighting, "
            f"{image_quality.lower()} quality, and {edge_complexity.lower()} "
            "(OpenCV visual analysis; semantic AI object recognizer unavailable)."
        )

    return ImageAnalysisResult(
        width=width,
        height=height,
        aspect_ratio=aspect_ratio,
        dominant_colors=dominant_colors,
        brightness=brightness,
        image_quality=image_quality,
        edge_complexity=edge_complexity,
        semantic_recognition_available=semantic_available,
        object_category=object_category,
        object_name=object_name,
        confidence=confidence,
        object_description=description,
    )
