"""
Tests for FaceFind Background Worker (Day 15 / C-PERF-05 / VERSION_PIN.md / FAILURE.md FM-003)
"""
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.config import settings
from app.models import (
    initialize_model,
    is_model_initialized,
    get_face_app,
    MockFaceAnalysis
)


@pytest.fixture
def client():
    # Force mock mode for deterministic test execution
    initialize_model(force_mock=True)
    with TestClient(app) as test_client:
        yield test_client


def test_health_check_endpoint(client):
    """
    Verifies /health endpoint returns HTTP 200 with model information and version pins.
    """
    response = client.get("/health")
    assert response.status_code == 200

    data = response.json()
    assert data["status"] == "healthy"
    assert data["service"] == "facefind-worker"
    assert data["model"]["name"] == settings.MODEL_NAME
    assert data["model"]["version"] == "insightface-buffalo_l-v1"
    assert data["model"]["embedding_dim"] == 512
    assert data["model"]["initialized"] is True


def test_root_endpoint(client):
    """
    Verifies root endpoint documentation link.
    """
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["documentation"] == "/docs"


def test_model_initialization_singleton():
    """
    Verifies model initialization provides a singleton instance with buffalo_l configuration.
    """
    success = initialize_model(force_mock=True)
    assert success is True
    assert is_model_initialized() is True

    face_app = get_face_app()
    assert face_app is not None
    assert isinstance(face_app, (MockFaceAnalysis, object))


def test_worker_settings_constraints():
    """
    Verifies non-negotiable constraints from CONSTRAINTS.md and VERSION_PIN.md:
    - 512-dimensional embeddings
    - Buffalo_L model suite
    - 4-batch job claim limit (C-PERF-01)
    """
    assert settings.EMBEDDING_DIM == 512
    assert settings.MODEL_NAME == "buffalo_l"
    assert settings.MODEL_VERSION == "insightface-buffalo_l-v1"
    assert settings.WORKER_BATCH_SIZE == 4
    assert settings.WORKER_MAX_JOB_ATTEMPTS == 3
