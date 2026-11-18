"""
Vector Cosine Matching Engine for FaceFind Worker (Day 24 / ADR-005 / C-ML-01 / C-ML-03)
Performs vector similarity search between guest reference vectors and photo faces.
Applies two-threshold classification:
- Auto-accept: similarity >= 0.50 (immediately available in guest stream)
- Review band: 0.35 <= similarity < 0.50 (held for photographer review queue)
- Below 0.35: not matched
"""
from typing import Dict, Any, List, Optional, Tuple
import time
import os
import json
from app.config import settings
from app.jobs import job_engine, JobEngine
from app.logger import get_logger

logger = get_logger(__name__)

# Calibrated operational thresholds locked on Day 40 per C-ML-01, C-ML-02, and ADR-005
CALIBRATED_AUTO_ACCEPT_THRESHOLD = 0.44
CALIBRATED_REVIEW_BAND_LOWER = 0.35

# Legacy / Development starting placeholders (ADR-005)
PLACEHOLDER_AUTO_ACCEPT_THRESHOLD = 0.50
PLACEHOLDER_REVIEW_BAND_LOWER = 0.35

# Production active defaults (locked to calibrated empirical optimum)
AUTO_ACCEPT_THRESHOLD = CALIBRATED_AUTO_ACCEPT_THRESHOLD
REVIEW_BAND_LOWER = CALIBRATED_REVIEW_BAND_LOWER


def get_active_thresholds() -> Tuple[float, float, str]:
    """
    Resolves the operational thresholds according to C-ML-01:
    1. Looks for empirical calibration profile on disk.
    2. Falls back to settings.MATCH_AUTO_ACCEPT_THRESHOLD / MATCH_REVIEW_THRESHOLD.
    3. Falls back to default placeholders (0.50, 0.35).
    Returns (auto_thresh, review_thresh, source).
    """
    calib_file = getattr(settings, "MATCH_CALIBRATION_FILE", "data/benchmark/calibration_profile.json")
    if calib_file and os.path.exists(calib_file):
        try:
            with open(calib_file, "r", encoding="utf-8") as f:
                data = json.load(f)
                auto_t = float(data.get("calibrated_auto_threshold", AUTO_ACCEPT_THRESHOLD))
                review_t = float(data.get("calibrated_review_threshold", REVIEW_BAND_LOWER))
                return auto_t, review_t, f"calibrated:{data.get('model_version', 'insightface')}"
        except Exception:
            pass

    auto_cfg = getattr(settings, "MATCH_AUTO_ACCEPT_THRESHOLD", AUTO_ACCEPT_THRESHOLD)
    review_cfg = getattr(settings, "MATCH_REVIEW_THRESHOLD", REVIEW_BAND_LOWER)
    return float(auto_cfg), float(review_cfg), "config"


def compute_cosine_similarity(vec1: List[float], vec2: List[float]) -> float:
    """
    Computes cosine similarity between two unit-normalized vectors.
    Since ArcFace embeddings are L2-normalized, cosine similarity is their dot product.
    Returns float in range [0.0, 1.0].
    """
    if not vec1 or not vec2 or len(vec1) != len(vec2):
        return 0.0

    dot = sum(a * b for a, b in zip(vec1, vec2))
    return max(0.0, min(1.0, float(dot)))


def classify_similarity(
    similarity: float,
    auto_thresh: float = AUTO_ACCEPT_THRESHOLD,
    review_thresh: float = REVIEW_BAND_LOWER
) -> Optional[str]:
    """
    Classifies a similarity score according to ADR-005:
    - >= auto_thresh: 'auto'
    - >= review_thresh: 'review'
    - < review_thresh: None (discarded)
    """
    if similarity >= auto_thresh:
        return "auto"
    elif similarity >= review_thresh:
        return "review"
    return None


class MatchingEngine:
    def __init__(self, engine: Optional[JobEngine] = None):
        self.engine = engine or job_engine

    def process_match_job(
        self,
        job: Dict[str, Any],
        auto_threshold: Optional[float] = None,
        review_threshold: Optional[float] = None
    ) -> Dict[str, Any]:
        """
        Executes a 'match' job claimed from the queue:
        1. Validates payload
        2. Resolves empirical thresholds (C-ML-01) if not explicitly provided
        3. Calls match_enrollment_against_photos RPC (or mock search)
        4. Persists matches with status 'auto' or 'review'
        5. Marks job as 'done'
        """
        if auto_threshold is None or review_threshold is None:
            active_auto, active_rev, _ = get_active_thresholds()
            if auto_threshold is None:
                auto_threshold = active_auto
            if review_threshold is None:
                review_threshold = active_rev
        job_id = job.get("id")
        event_id = job.get("event_id")
        payload = job.get("payload", {})
        enrollment_id = payload.get("enrollment_id")

        if not job_id or not enrollment_id or not event_id:
            error_msg = f"Invalid match job payload: {job}"
            logger.error("invalid_match_job_payload", job=job)
            if job_id:
                self.engine.fail_job(job_id, error_msg)
            return {"success": False, "error": error_msg}

        payload_event_id = payload.get("event_id")
        if payload_event_id and str(payload_event_id) != str(event_id):
            error_msg = f"Cross-event boundary violation: payload event_id {payload_event_id} does not match job event_id {event_id}"
            logger.error("cross_event_match_job_violation", job_id=job_id, job_event_id=event_id, payload_event_id=payload_event_id)
            if job_id:
                self.engine.fail_job(job_id, error_msg)
            return {"success": False, "error": error_msg}

        start_time = time.time()
        logger.info(
            "processing_match_job_started",
            job_id=job_id,
            enrollment_id=enrollment_id,
            event_id=event_id,
            auto_threshold=auto_threshold,
            review_threshold=review_threshold
        )

        try:
            match_result = self.engine.match_enrollment_against_photos(
                job_id=job_id,
                enrollment_id=enrollment_id,
                event_id=event_id,
                auto_threshold=auto_threshold,
                review_threshold=review_threshold
            )

            duration_ms = (time.time() - start_time) * 1000.0
            logger.info(
                "processing_match_job_complete",
                job_id=job_id,
                enrollment_id=enrollment_id,
                total_matches=match_result.get("total_matches", 0),
                auto_matches=match_result.get("auto_matches", 0),
                review_matches=match_result.get("review_matches", 0),
                duration_ms=round(duration_ms, 2)
            )

            return {
                "success": True,
                "job_id": job_id,
                "enrollment_id": enrollment_id,
                "event_id": event_id,
                "total_matches": match_result.get("total_matches", 0),
                "auto_matches": match_result.get("auto_matches", 0),
                "review_matches": match_result.get("review_matches", 0),
                "duration_ms": duration_ms
            }

        except Exception as e:
            logger.error("match_job_fatal_exception", job_id=job_id, error=str(e))
            self.engine.fail_job(job_id, f"Matching engine error: {str(e)}")
            return {"success": False, "error": str(e)}


# Global matching engine singleton
matching_engine = MatchingEngine()
