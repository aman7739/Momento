import os
from typing import Optional, Any
from app.config import settings

try:
    import structlog
    logger = structlog.get_logger(__name__)
except ImportError:
    import logging
    logger = logging.getLogger(__name__)

# Global singleton reference for model
_face_app: Optional[Any] = None
_model_initialized: bool = False
_model_error: Optional[str] = None


def get_face_app() -> Optional[Any]:
    """
    Returns the initialized InsightFace FaceAnalysis singleton instance.
    """
    global _face_app
    return _face_app


def is_model_initialized() -> bool:
    """
    Returns True if the face detection & embedding model is ready for inference.
    """
    global _model_initialized
    return _model_initialized


def get_model_error() -> Optional[str]:
    """
    Returns the error message if model initialization failed.
    """
    global _model_error
    return _model_error


def initialize_model(force_mock: bool = False) -> bool:
    """
    Initializes the InsightFace Buffalo_L model suite (detection + 512-d ArcFace embedding).
    Enforces CPU-only execution provider per C-PERF-05.
    If packages or weights are not locally installed, falls back to mock mode in dev/test.
    """
    global _face_app, _model_initialized, _model_error

    if _model_initialized and _face_app is not None:
        return True

    logger.info(
        "initializing_insightface_model",
        model_name=settings.MODEL_NAME,
        model_version=settings.MODEL_VERSION,
        providers=["CPUExecutionProvider"]
    )

    if force_mock:
        logger.info("using_mock_face_model_for_testing")
        _face_app = MockFaceAnalysis()
        _model_initialized = True
        _model_error = None
        return True

    try:
        from insightface.app import FaceAnalysis

        app = FaceAnalysis(
            name=settings.MODEL_NAME,
            allowed_modules=["detection", "recognition"],
            providers=["CPUExecutionProvider"]
        )
        app.prepare(
            ctx_id=-1,  # CPU-only per C-PERF-05
            det_size=(settings.DETECTION_INPUT_SIZE, settings.DETECTION_INPUT_SIZE)
        )

        _face_app = app
        _model_initialized = True
        _model_error = None
        logger.info("insightface_buffalo_l_initialized_successfully")
        return True
    except Exception as e:
        error_msg = f"Failed to initialize InsightFace model: {str(e)}"
        logger.warning(
            "insightface_init_failed_falling_back_to_dev_mock",
            error=str(e),
            environment=settings.ENVIRONMENT
        )
        _model_error = error_msg

        # In dev or testing environments, gracefully provide mock implementation
        if settings.ENVIRONMENT in ("development", "test"):
            _face_app = MockFaceAnalysis()
            _model_initialized = True
            logger.info("dev_mock_face_model_active")
            return True

        _model_initialized = False
        return False


class MockFace:
    """
    Mock Face detection object representing InsightFace face output during dev/test.
    """
    def __init__(
        self,
        bbox: Optional[list] = None,
        embedding: Optional[list] = None,
        det_score: float = 0.95
    ):
        self.bbox = bbox or [50.0, 50.0, 200.0, 250.0]
        self.embedding = embedding or ([0.05] * settings.EMBEDDING_DIM)
        self.det_score = det_score


class MockFaceAnalysis:
    """
    Mock FaceAnalysis runner mimicking insightface.app.FaceAnalysis API.
    """
    def __init__(self, name: str = settings.MODEL_NAME):
        self.name = name
        self._mock_faces: Optional[list] = None

    def prepare(self, ctx_id: int = -1, det_size: tuple = (640, 640)):
        pass

    def set_mock_faces(self, faces: list):
        self._mock_faces = faces

    def reset_mock_faces(self):
        self._mock_faces = None

    def get(self, img_numpy: Any) -> list:
        if self._mock_faces is not None:
            return self._mock_faces
        # Return 1 detected face by default for mock testing
        return [MockFace()]
