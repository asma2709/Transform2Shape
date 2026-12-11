import importlib
import threading
from pathlib import Path
from typing import Any, Optional

import cv2
import numpy as np
from PIL import Image

from app.schemas.responses import ChairFeatures, ImageAnalysisResult

_classifier_lock = threading.Lock()
_cached_classifier: Optional[tuple[Any, Any, list[str]]] = None

CHAIR_KEYWORDS = {
    "chair",
    "rocking_chair",
    "folding_chair",
    "barber_chair",
    "throne",
    "armchair",
    "stool",
}

FURNITURE_KEYWORDS = CHAIR_KEYWORDS | {
    "studio_couch",
    "sofa",
    "bench",
    "table",
    "dining_table",
    "desk",
    "wardrobe",
    "bookcase",
}


def _rgb_to_hex(rgb: np.ndarray) -> str:
    r, g, b = int(rgb[0]), int(rgb[1]), int(rgb[2])
    return f"#{r:02x}{g:02x}{b:02x}"


def _describe_rgb_color(rgb: np.ndarray) -> str:
    r, g, b = int(rgb[0]), int(rgb[1]), int(rgb[2])
    max_c, min_c = max(r, g, b), min(r, g, b)
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    sat = (max_c - min_c) / max(max_c, 1)

    if lum < 45:
        return "Charcoal / Black"
    if lum > 215 and sat < 0.15:
        return "White / Off-White"
    if sat < 0.18:
        return "Neutral Gray" if lum < 140 else "Light Gray"
    if r > g > b and (r - b) > 25:
        if lum < 120:
            return "Warm Walnut / Dark Brown"
        return "Natural Wood / Tan"
    if b >= r and b >= g:
        return "Navy / Blue"
    if g >= r and g >= b:
        return "Olive / Green"
    return "Warm Neutral"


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
        top_probs, top_idxs = torch.topk(probs, k=5)

    # Check top-5 predictions for a chair/seating match first, otherwise report top-1 honestly
    for prob_t, idx_t in zip(top_probs, top_idxs):
        idx = int(idx_t.item())
        label = categories[idx] if idx < len(categories) else "object"
        normalized = label.lower().replace(" ", "_")
        if any(kw in normalized for kw in CHAIR_KEYWORDS):
            return True, "Furniture", "Chair", round(float(prob_t.item()) * 100.0, 1)

    top_idx = int(top_idxs[0].item())
    top_conf = round(float(top_probs[0].item()) * 100.0, 1)
    top_label = categories[top_idx] if top_idx < len(categories) else "object"
    normalized_top = top_label.lower().replace(" ", "_")

    if any(kw in normalized_top for kw in FURNITURE_KEYWORDS):
        return True, "Furniture", top_label.title(), top_conf

    return True, "General Object", top_label.title(), top_conf


def _extract_foreground_mask(bgr_small: np.ndarray) -> np.ndarray:
    """
    Estimate foreground mask using border-color distance + morphological cleanup.
    """
    h, w = bgr_small.shape[:2]
    border_pixels = np.concatenate(
        [
            bgr_small[: max(2, h // 15), :, :].reshape(-1, 3),
            bgr_small[-max(2, h // 15) :, :, :].reshape(-1, 3),
            bgr_small[:, : max(2, w // 15), :].reshape(-1, 3),
            bgr_small[:, -max(2, w // 15) :, :].reshape(-1, 3),
        ],
        axis=0,
    )
    bg_median = np.median(border_pixels, axis=0)
    dist = np.linalg.norm(bgr_small.astype(np.float32) - bg_median.astype(np.float32), axis=2)
    mask = (dist > 24.0).astype(np.uint8) * 255

    kernel = np.ones((3, 3), np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel, iterations=1)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel, iterations=2)
    return mask


def _count_visible_legs(fg_mask: np.ndarray, y1: int, y2: int) -> int:
    """Count distinct vertical leg segments in the lower portion of the foreground mask."""
    if y2 <= y1:
        return 0
    best_count = 0
    for frac in (0.35, 0.55, 0.75):
        row_y = min(fg_mask.shape[0] - 1, int(y1 + (y2 - y1) * frac))
        row = fg_mask[row_y, :] > 0
        # Count contiguous True runs of width >= 2 px
        runs = 0
        run_len = 0
        for val in row:
            if val:
                run_len += 1
            else:
                if run_len >= 2:
                    runs += 1
                run_len = 0
        if run_len >= 2:
            runs += 1
        best_count = max(best_count, runs)
    return best_count


def _analyze_chair_features(
    bgr: np.ndarray,
    fg_mask: np.ndarray,
    fg_colors_rgb: list[np.ndarray],
    object_name: Optional[str],
) -> ChairFeatures:
    """
    Extract honest visual chair features from the segmented foreground region.
    Uncertain or occluded properties are explicitly marked as estimated/unknown.
    """
    h, w = fg_mask.shape[:2]
    ys, xs = np.where(fg_mask > 0)
    if len(xs) < 20 or len(ys) < 20:
        return ChairFeatures(
            chair_type="Chair (visual foreground segmentation inconclusive)",
            primary_colour=_describe_rgb_color(fg_colors_rgb[0]) if fg_colors_rgb else "Unknown",
            material="Unknown from 2D image alone",
            backrest="Not clearly isolated (unknown)",
            seat="Not clearly isolated (unknown)",
            legs="Not clearly isolated (unknown)",
            armrests="Uncertain from current angle",
            overall_shape="Unknown",
            approximate_dimensions="Cannot estimate reliably without foreground bounds",
            design_description="Foreground object could not be cleanly separated from background for detailed structural analysis.",
        )

    x_min, x_max = int(xs.min()), int(xs.max())
    y_min, y_max = int(ys.min()), int(ys.max())
    fg_w = max(1, x_max - x_min + 1)
    fg_h = max(1, y_max - y_min + 1)
    fg_aspect = round(fg_w / fg_h, 2)

    # Primary colour from dominant foreground cluster
    primary_rgb = fg_colors_rgb[0]
    primary_color_name = _describe_rgb_color(primary_rgb)
    primary_hex = _rgb_to_hex(primary_rgb)
    primary_colour = f"{primary_color_name} ({primary_hex})"

    # Inspect seat region (middle 42%-60% of foreground height)
    seat_y1 = y_min + int(fg_h * 0.42)
    seat_y2 = y_min + int(fg_h * 0.60)
    seat_mask = fg_mask[seat_y1:seat_y2, x_min : x_max + 1] > 0
    seat_rgb_pixels = cv2.cvtColor(bgr[seat_y1:seat_y2, x_min : x_max + 1], cv2.COLOR_BGR2RGB)[seat_mask]
    if len(seat_rgb_pixels) > 10:
        seat_median = np.median(seat_rgb_pixels, axis=0)
        seat_color = _describe_rgb_color(seat_median)
    else:
        seat_color = primary_color_name

    # Inspect leg count in lower 35% of foreground
    legs_y1 = y_min + int(fg_h * 0.65)
    leg_count = _count_visible_legs(fg_mask, legs_y1, y_max)
    if leg_count >= 4:
        legs_desc = f"4 visible slender legs (detected in lower silhouette)"
    elif leg_count == 3:
        legs_desc = "3 visible legs (4th leg likely occluded from this angle, estimated)"
    elif leg_count == 2:
        legs_desc = "2 visible leg supports from current side/front angle (estimated)"
    elif leg_count == 1:
        legs_desc = "1 central pedestal / base support visible (estimated)"
    else:
        legs_desc = "Uncertain / occluded in lower region"

    # Check backrest curvature & height (top 35% of foreground)
    back_y2 = y_min + int(fg_h * 0.35)
    back_mask = fg_mask[y_min:back_y2, x_min : x_max + 1] > 0
    back_width_ratio = (
        float(np.max(np.sum(back_mask, axis=1))) / float(fg_w) if back_mask.size else 0.0
    )
    if back_width_ratio > 0.65:
        backrest_desc = "Wide curved wrap-around backrest (estimated from upper contour)"
    else:
        backrest_desc = "Narrow / upright backrest (estimated from upper contour)"

    # Armrests heuristic: compare mid-upper width (28%-45%) vs seat width
    arm_y1 = y_min + int(fg_h * 0.25)
    arm_y2 = y_min + int(fg_h * 0.45)
    arm_mask = fg_mask[arm_y1:arm_y2, x_min : x_max + 1] > 0
    arm_row_spans = []
    for r_idx in range(arm_mask.shape[0]):
        cols = np.where(arm_mask[r_idx])[0]
        if len(cols) > 0:
            arm_row_spans.append(int(cols[-1] - cols[0] + 1))
    max_arm_span = max(arm_row_spans) if arm_row_spans else 0
    has_armrests = max_arm_span >= int(fg_w * 0.85) and back_width_ratio > 0.60
    armrests_desc = (
        "Present — integrated curved side armrests (estimated)"
        if has_armrests
        else "Absent or not clearly separated (estimated)"
    )

    # Material inference from color warmth + seat contrast
    is_wood_tone = "Wood" in primary_color_name or "Walnut" in primary_color_name
    if is_wood_tone and ("Black" in seat_color or "Charcoal" in seat_color):
        material_desc = "Wood frame with dark leather/upholstered seat (estimated)"
        seat_desc = f"Contoured cushioned seat in {seat_color.lower()} (estimated)"
    elif is_wood_tone:
        material_desc = "Solid or bent wood (estimated from warm grain tones)"
        seat_desc = f"Wood-toned seat surface ({seat_color.lower()}, estimated)"
    else:
        material_desc = f"Composite / metal / upholstered finish ({primary_color_name.lower()}, estimated)"
        seat_desc = f"{seat_color} seat surface (estimated)"

    chair_type = (
        "Modern Dining / Accent Armchair (estimated)"
        if has_armrests
        else "Dining / Side Chair (estimated)"
    )
    overall_shape = (
        "Modern minimalist with curved organic frame (estimated)"
        if has_armrests
        else "Clean minimal silhouette (estimated)"
    )
    approx_dims = (
        f"Foreground aspect ~{fg_aspect}:1 (W:H); typical range ~50–60 cm W × 75–85 cm H "
        "(estimated — exact scale requires depth calibration)"
    )
    design_desc = (
        f"{'An armchair' if has_armrests else 'A chair'} featuring a {primary_color_name.lower()} "
        f"finish, {backrest_desc.split(' (')[0].lower()}, {seat_desc.split(' (')[0].lower()}, "
        f"and {legs_desc.split(' (')[0].lower()}."
    )

    return ChairFeatures(
        chair_type=chair_type,
        primary_colour=primary_colour,
        material=material_desc,
        backrest=backrest_desc,
        seat=seat_desc,
        legs=legs_desc,
        armrests=armrests_desc,
        overall_shape=overall_shape,
        approximate_dimensions=approx_dims,
        design_description=design_desc,
    )


def analyze_image(image_path: Path, run_classifier: bool = True) -> ImageAnalysisResult:
    """
    Perform OpenCV visual analysis (dimensions, foreground segmentation, dominant colors,
    brightness, sharpness quality, and structured chair features) plus optional pretrained
    MobileNetV3 semantic object recognition.
    """
    bgr = cv2.imread(str(image_path), cv2.IMREAD_COLOR)
    if bgr is None:
        raise ValueError(f"Unable to read image for analysis: {image_path}")

    height, width = bgr.shape[:2]
    aspect_ratio = round(width / max(height, 1), 2)

    # Downscale for fast OpenCV analysis & foreground segmentation
    thumb = cv2.resize(bgr, (128, 128), interpolation=cv2.INTER_AREA)
    fg_mask = _extract_foreground_mask(thumb)
    fg_coverage = round(float(np.count_nonzero(fg_mask)) / float(fg_mask.size) * 100.0, 1)

    thumb_rgb = cv2.cvtColor(thumb, cv2.COLOR_BGR2RGB)
    fg_pixels = thumb_rgb[fg_mask > 0]
    if len(fg_pixels) < 30:
        fg_pixels = thumb_rgb.reshape(-1, 3)

    # Dominant foreground colors via k-means clustering
    k = min(3, len(fg_pixels))
    criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 15, 1.0)
    _, labels, centers = cv2.kmeans(
        fg_pixels.astype(np.float32), k, None, criteria, 3, cv2.KMEANS_PP_CENTERS
    )
    counts = np.bincount(labels.flatten(), minlength=k)
    sorted_indices = np.argsort(-counts)
    fg_centers_sorted = [centers[idx] for idx in sorted_indices]
    dominant_colors = [_rgb_to_hex(c) for c in fg_centers_sorted]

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

    # Edge complexity via Canny edge ratio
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

    chair_features = _analyze_chair_features(thumb, fg_mask, fg_centers_sorted, object_name)

    if semantic_available and object_name:
        description = (
            f"AI Recognition: {object_category} — {object_name} ({confidence}% confidence). "
            f"OpenCV Analysis: {width}×{height}px, {brightness.lower()} lighting, "
            f"{image_quality.lower()} quality, {fg_coverage}% foreground object coverage."
        )
    else:
        description = (
            f"OpenCV Visual Analysis: {width}×{height}px, {brightness.lower()} lighting, "
            f"{image_quality.lower()} quality, {fg_coverage}% foreground object coverage "
            "(semantic AI object recognizer unavailable)."
        )

    is_chair = bool(
        semantic_available
        and (
            (object_name or "").lower() == "chair"
            or (object_category or "").lower() == "furniture"
        )
    )

    return ImageAnalysisResult(
        width=width,
        height=height,
        aspect_ratio=aspect_ratio,
        dominant_colors=dominant_colors,
        brightness=brightness,
        image_quality=image_quality,
        edge_complexity=edge_complexity,
        foreground_coverage_pct=fg_coverage,
        semantic_recognition_available=semantic_available,
        is_chair_detected=is_chair,
        object_category=object_category,
        object_name=object_name,
        confidence=confidence,
        object_description=description,
        chair_features=chair_features,
    )
