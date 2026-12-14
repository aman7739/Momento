"""
Face Detection and Embedding Pipeline for FaceFind Worker (Day 17 / C-ML-04 / C-ENG-05 / FM-004)
Executes InsightFace Buffalo_L model suite on CPU, normalizes 512-d embeddings,
converts bounding boxes to {x, y, w, h}, and evaluates quality gates.
"""
from typing import List, Dict, Any, Optional, Tuple
import math
from app.config import settings
from app.models import get_face_app, initialize_model, is_model_initialized

try:
    import structlog
    logger = structlog.get_logger(__name__)
except ImportError:
    import logging
    logger = logging.getLogger(__name__)


class BoundingBox:
    def __init__(self, x: int, y: int, w: int, h: int):
        self.x = int(x)
        self.y = int(y)
        self.w = int(w)
        self.h = int(h)

    def to_dict(self) -> Dict[str, int]:
        return {"x": self.x, "y": self.y, "w": self.w, "h": self.h}


class DetectedFace:
    """
    Structured representation of a detected face matching DATA.md 1.5 schema.
    """
    def __init__(
        self,
        bbox: Dict[str, int],
        embedding: List[float],
        quality_score: float,
        matchable: bool,
        model_version: str = settings.MODEL_VERSION
    ):
        self.bbox = bbox
        self.embedding = embedding
        self.quality_score = round(float(quality_score), 4)
        self.matchable = matchable
        self.model_version = model_version

    def to_dict(self) -> Dict[str, Any]:
        return {
            "bbox": self.bbox,
            "embedding": self.embedding,
            "quality_score": self.quality_score,
            "matchable": self.matchable,
            "model_version": self.model_version
        }


def convert_bbox(raw_bbox: Any) -> Dict[str, int]:
    """
    Converts raw InsightFace [x1, y1, x2, y2] bounding box to standard {x, y, w, h} format.
    """
    if isinstance(raw_bbox, dict):
        return {
            "x": int(round(raw_bbox.get("x", 0))),
            "y": int(round(raw_bbox.get("y", 0))),
            "w": int(round(raw_bbox.get("w", 0))),
            "h": int(round(raw_bbox.get("h", 0)))
        }

    if hasattr(raw_bbox, "__iter__"):
        coords = list(raw_bbox)
        if len(coords) >= 4:
            x1, y1, x2, y2 = coords[0], coords[1], coords[2], coords[3]
            x = int(round(x1))
            y = int(round(y1))
            w = int(round(max(0.0, x2 - x1)))
            h = int(round(max(0.0, y2 - y1)))
            return {"x": x, "y": y, "w": w, "h": h}

    return {"x": 0, "y": 0, "w": 0, "h": 0}


def evaluate_quality(
    bbox: Dict[str, int],
    det_score: float,
    min_dim: int = 64,
    score_threshold: Optional[float] = None
) -> Tuple[float, bool]:
    """
    Quality gate evaluation per C-ML-04:
    - Minimum bounding box dimension: width >= 64px and height >= 64px
    - Minimum detection confidence score >= 0.50
    - If criteria are not met, mark matchable = False (NOT silently dropped)
    - Returns (quality_score, matchable)
    """
    min_score = score_threshold if score_threshold is not None else settings.DETECTION_SCORE_THRESHOLD
    clamped_score = max(0.0, min(1.0, float(det_score)))

    # Quality Gate checks
    is_dimension_valid = bbox["w"] >= min_dim and bbox["h"] >= min_dim
    is_score_valid = clamped_score >= min_score

    matchable = bool(is_dimension_valid and is_score_valid)
    return clamped_score, matchable


def normalize_l2(vector: List[float]) -> List[float]:
    """
    Normalizes embedding vector to unit length in Euclidean (L2) space for cosine similarity.
    """
    norm = math.sqrt(sum(v * v for v in vector))
    if norm < 1e-12:
        return vector
    return [round(v / norm, 6) for v in vector]


def decode_image_bytes(image_bytes: bytes) -> Any:
    """
    Decodes raw image bytes into a numpy array (RGB) for InsightFace inference.
    Falls back gracefully if cv2/PIL are not in the current environment.
    """
    if not image_bytes:
        raise ValueError("Image bytes are empty")

    try:
        import numpy as np
        # Try OpenCV
        try:
            import cv2
            np_arr = np.frombuffer(image_bytes, np.uint8)
            img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
            if img is not None:
                return cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
        except ImportError:
            pass

        # Try Camera RAW / Pillow (includes pillow-heif registration via app.imaging)
        try:
            from app.imaging import open_pil_image
            image = open_pil_image(image_bytes).convert("RGB")
            return np.array(image)
        except ImportError:
            pass
        except Exception as decode_err:
            from app.models import MockFaceAnalysis
            if not isinstance(get_face_app(), MockFaceAnalysis):
                raise decode_err

        # Lightweight dummy array for local dev/testing
        return np.zeros((settings.DETECTION_INPUT_SIZE, settings.DETECTION_INPUT_SIZE, 3), dtype=np.uint8)

    except Exception as e:
        logger.error("image_decode_failed", error=str(e))
        raise ValueError(f"Failed to decode image bytes: {str(e)}")


def detect_and_embed(
    image_input: Any,
    min_dim: int = 64,
    score_threshold: Optional[float] = None
) -> List[DetectedFace]:
    """
    Primary face detection and embedding pipeline:
    1. Ensures model is initialized (CPU Buffalo_L per C-PERF-05)
    2. Decodes image if raw bytes provided
    3. Runs FaceAnalysis inference
    4. Handles zero faces returning empty list per FM-004
    5. Converts bounding boxes to {x, y, w, h}
    6. Applies quality gate per C-ML-04 (marking matchable=False on low quality)
    7. Formats 512-d normalized embeddings with pinned model_version per C-ENG-05
    """
    if not is_model_initialized():
        initialize_model()

    face_app = get_face_app()
    if face_app is None:
        raise RuntimeError("InsightFace model is not initialized (FM-003)")

    # Prepare image array
    if isinstance(image_input, bytes):
        img_array = decode_image_bytes(image_input)
    else:
        img_array = image_input

    # Run inference
    raw_faces = face_app.get(img_array)

    # FM-004: Zero faces is a normal case -> return empty list
    if not raw_faces:
        logger.info("face_detection_zero_faces_found")
        return []

    detected_faces: List[DetectedFace] = []

    for raw in raw_faces:
        bbox_dict = convert_bbox(getattr(raw, "bbox", None))
        det_score = getattr(raw, "det_score", 0.90)

        # Quality scoring & matchable gate (C-ML-04)
        quality_score, matchable = evaluate_quality(
            bbox=bbox_dict,
            det_score=det_score,
            min_dim=min_dim,
            score_threshold=score_threshold
        )

        # ArcFace 512-d embedding
        raw_embedding = getattr(raw, "embedding", None)
        if raw_embedding is not None:
            if hasattr(raw_embedding, "tolist"):
                embedding_vec = raw_embedding.tolist()
            else:
                embedding_vec = list(raw_embedding)
            # Ensure 512 dimensions
            if len(embedding_vec) == settings.EMBEDDING_DIM:
                normalized_vec = normalize_l2(embedding_vec)
            else:
                # Pad or slice if needed in dev/mock
                normalized_vec = normalize_l2((embedding_vec + [0.0] * settings.EMBEDDING_DIM)[:settings.EMBEDDING_DIM])
        else:
            normalized_vec = [0.0] * settings.EMBEDDING_DIM

        detected_faces.append(
            DetectedFace(
                bbox=bbox_dict,
                embedding=normalized_vec,
                quality_score=quality_score,
                matchable=matchable,
                model_version=settings.MODEL_VERSION
            )
        )

    logger.info(
        "faces_detected_and_embedded",
        total_faces=len(detected_faces),
        matchable_faces=sum(1 for f in detected_faces if f.matchable)
    )

    return detected_faces
