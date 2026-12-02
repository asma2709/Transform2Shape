from pathlib import Path

import cv2
import numpy as np

from app.schemas.responses import ImageAnalysisResult


def _rgb_to_hex(rgb: np.ndarray) -> str:
    r, g, b = int(rgb[0]), int(rgb[1]), int(rgb[2])
    return f"#{r:02x}{g:02x}{b:02x}"


def analyze_image(image_path: Path) -> ImageAnalysisResult:
    """
    Perform real OpenCV-based visual analysis (dimensions, dominant colors,
    brightness, edge complexity). Does not claim semantic object recognition
    unless a dedicated vision classifier is connected.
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

    # Edge complexity via Canny edge ratio
    edges = cv2.Canny(gray, 80, 180)
    edge_ratio = float(np.count_nonzero(edges)) / float(edges.size)
    if edge_ratio < 0.05:
        edge_complexity = "Simple Silhouette"
    elif edge_ratio < 0.14:
        edge_complexity = "Moderate Detail"
    else:
        edge_complexity = "High Surface Detail"

    return ImageAnalysisResult(
        width=width,
        height=height,
        aspect_ratio=aspect_ratio,
        dominant_colors=dominant_colors,
        brightness=brightness,
        edge_complexity=edge_complexity,
        semantic_recognition_available=False,
        object_name=None,
        object_description=(
            f"{width}×{height}px image with {brightness.lower()} lighting and "
            f"{edge_complexity.lower()} (OpenCV visual analysis; semantic AI labeler not configured)."
        ),
    )
