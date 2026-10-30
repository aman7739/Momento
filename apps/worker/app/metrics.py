"""
Worker Performance Metrics & Telemetry for FaceFind (Day 20 / C-PERF-05)
Tracks photo processing throughput, latency benchmarks, quality ratios, and error rates.
"""
import time
from typing import Dict, Any, Optional

try:
    import structlog
    logger = structlog.get_logger(__name__)
except ImportError:
    import logging
    logger = logging.getLogger(__name__)


class WorkerMetrics:
    def __init__(self):
        self.total_photos_processed: int = 0
        self.total_faces_detected: int = 0
        self.total_matchable_faces: int = 0
        self.total_unmatchable_faces: int = 0
        self.total_zero_face_photos: int = 0
        self.total_processing_time_ms: float = 0.0
        self.last_photo_latency_ms: float = 0.0

    def record_photo_completion(
        self,
        faces_count: int,
        matchable_count: int,
        duration_ms: float
    ):
        """
        Records a completed photo processing run.
        """
        self.total_photos_processed += 1
        self.total_faces_detected += faces_count
        self.total_matchable_faces += matchable_count
        self.total_unmatchable_faces += (faces_count - matchable_count)
        if faces_count == 0:
            self.total_zero_face_photos += 1

        self.total_processing_time_ms += duration_ms
        self.last_photo_latency_ms = round(duration_ms, 2)

    def get_summary(self) -> Dict[str, Any]:
        """
        Returns calculated performance averages and metrics.
        """
        avg_latency_ms = (
            round(self.total_processing_time_ms / self.total_photos_processed, 2)
            if self.total_photos_processed > 0
            else 0.0
        )
        matchable_ratio = (
            round(self.total_matchable_faces / self.total_faces_detected, 3)
            if self.total_faces_detected > 0
            else 0.0
        )

        return {
            "total_photos_processed": self.total_photos_processed,
            "total_faces_detected": self.total_faces_detected,
            "total_matchable_faces": self.total_matchable_faces,
            "total_unmatchable_faces": self.total_unmatchable_faces,
            "total_zero_face_photos": self.total_zero_face_photos,
            "average_photo_latency_ms": avg_latency_ms,
            "last_photo_latency_ms": self.last_photo_latency_ms,
            "matchable_ratio": matchable_ratio
        }

    def reset(self):
        """Resets counters (useful for isolated benchmark tests)."""
        self.total_photos_processed = 0
        self.total_faces_detected = 0
        self.total_matchable_faces = 0
        self.total_unmatchable_faces = 0
        self.total_zero_face_photos = 0
        self.total_processing_time_ms = 0.0
        self.last_photo_latency_ms = 0.0


# Global worker metrics singleton
worker_metrics = WorkerMetrics()
