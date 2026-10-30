"""
Standalone Unit Test Runner for FaceFind Worker (Days 15 & 16 / C-ENG-04 / C-PERF-05)
Can be executed directly via: python apps/worker/tests/run_tests.py
"""
import sys
import os

# Add apps/worker to Python path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.config import settings
from app.models import (
    initialize_model,
    is_model_initialized,
    get_face_app,
    MockFaceAnalysis
)
from app.jobs import JobEngine


def run_tests():
    print("=" * 60)
    print("Running FaceFind Worker Unit Tests (Days 15 & 16)")
    print("=" * 60)

    # Test 1: Worker settings constraints
    print("Test 1: Verifying model and worker configuration...")
    assert settings.EMBEDDING_DIM == 512, f"Expected 512-d embedding, got {settings.EMBEDDING_DIM}"
    assert settings.MODEL_NAME == "buffalo_l", f"Expected buffalo_l, got {settings.MODEL_NAME}"
    assert settings.MODEL_VERSION == "insightface-buffalo_l-v1"
    assert settings.WORKER_BATCH_SIZE == 4
    assert settings.WORKER_MAX_JOB_ATTEMPTS == 3
    print("  [PASS] Configuration matches VERSION_PIN.md & CONSTRAINTS.md")

    # Test 2: Model initialization & singleton pattern
    print("Test 2: Verifying model initialization and singleton pattern...")
    success = initialize_model(force_mock=True)
    assert success is True, "initialize_model should succeed"
    assert is_model_initialized() is True, "is_model_initialized should be True"

    face_app = get_face_app()
    assert face_app is not None, "face_app singleton should be set"
    assert isinstance(face_app, MockFaceAnalysis), "face_app should be initialized"
    print("  [PASS] Model singleton and initialization verified")

    # Test 3: Model inference simulation
    print("Test 3: Simulating face detection inference output...")
    faces = face_app.get(None)
    assert len(faces) == 1, "Mock model should return 1 detected face"
    face = faces[0]
    assert len(face.embedding) == 512, "Embedding should have dimension 512"
    assert len(face.bbox) == 4, "Bounding box should have [x1, y1, x2, y2]"
    assert face.det_score >= 0.50, "Detection score should satisfy threshold"
    print("  [PASS] Inference output matches Face and 512-d vector spec")

    # Test 4: App routes inspection
    print("Test 4: Verifying FastAPI routing and health probe endpoints...")
    from app.main import app
    routes = [route.path for route in app.routes]
    assert "/health" in routes, "App should register /health endpoint"
    assert "/" in routes, "App should register / root endpoint"
    print("  [PASS] Health check and root endpoints registered")

    # Test 5: Job Claim Engine & Batch Cap (Day 16 / C-ENG-04)
    print("Test 5: Verifying Job Engine claim mechanics and batch capping...")
    engine = JobEngine()
    for i in range(6):
        engine.enqueue_mock_job({
            "id": f"job-{i}",
            "type": "detect",
            "status": "queued",
            "attempts": 0,
            "payload": {"photo_id": f"photo-{i}"}
        })

    claimed = engine.claim_jobs(batch_size=4, job_type="detect")
    assert len(claimed) == 4, f"Should claim exactly 4 jobs (C-PERF-01 cap), got {len(claimed)}"
    for job in claimed:
        assert job["status"] == "running", "Claimed job should transition to 'running'"
        assert job["attempts"] == 1, "Attempts should increment to 1"
    print("  [PASS] Job claim engine correctly limits batch size and updates state")

    # Test 6: Job Completion Lifecycle
    print("Test 6: Verifying complete_job transitions...")
    completed = engine.complete_job("job-0")
    assert completed is True
    assert engine._mock_jobs_queue[0]["status"] == "done"
    print("  [PASS] complete_job transitions job status to 'done'")

    # Test 7: Job Failure and Retry / Backoff
    print("Test 7: Verifying fail_job with retry vs terminal failure...")
    # First failure -> retryable queued
    res1 = engine.fail_job("job-1", "Transient memory warning", max_attempts=3)
    assert res1["terminal"] is False
    assert res1["status"] == "queued"

    # Advance attempts to max attempts -> terminal failed
    engine._mock_jobs_queue[1]["attempts"] = 3
    res2 = engine.fail_job("job-1", "Repeated failure", max_attempts=3)
    assert res2["terminal"] is True
    assert res2["status"] == "failed"
    print("  [PASS] fail_job handles retry and terminal failure correctly")

    # Test 8: Stale Job Recovery (FM-002)
    print("Test 8: Verifying stale job recovery mechanism...")
    reclaimed = engine.reclaim_stale_jobs(stale_minutes=10)
    assert reclaimed >= 1, "Should reclaim remaining running jobs"
    print("  [PASS] reclaim_stale_jobs correctly resets abandoned jobs")

    print("\n" + "=" * 60)
    print("ALL 8 WORKER TESTS PASSED (0 failures)")
    print("=" * 60)


if __name__ == "__main__":
    run_tests()
