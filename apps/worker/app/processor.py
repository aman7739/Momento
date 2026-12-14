"""
Photo Detection Job Processor for FaceFind Worker (Day 17 / C-ML-04 / FM-004 / FM-002)
Orchestrates photo retrieval from storage, InsightFace detection, quality gating,
and atomic database persistence.
"""
from typing import Dict, Any, Optional
import time
from app.config import settings
from app.detection import detect_and_embed
from app.imaging import apply_exif_orientation, generate_thumbnail
from app.storage import storage_service, StorageService
from app.jobs import job_engine, JobEngine
from app.matching import get_active_thresholds
from app.metrics import worker_metrics
from app.logger import get_logger

logger = get_logger(__name__)


class PhotoDetectionProcessor:
    def __init__(
        self,
        engine: Optional[JobEngine] = None,
        storage: Optional[StorageService] = None
    ):
        self.engine = engine or job_engine
        self.storage = storage or storage_service

    def process_detect_job(self, job: Dict[str, Any]) -> Dict[str, Any]:
        """
        Executes a single 'detect' job:
        1. Validates job payload
        2. Retrieves photo bytes from private originals storage
        3. Runs Buffalo_L face detection and ArcFace 512-d embeddings
        4. Applies C-ML-04 quality gates (>=64px, >=0.50 score)
        5. Saves faces via atomic idempotent RPC (C-ENG-03)
        6. Marks job & photo as 'done' (including 0 faces per FM-004)
        """
        job_id = job.get("id")
        event_id = job.get("event_id")
        payload = job.get("payload", {})
        photo_id = payload.get("photo_id")

        if not job_id or not photo_id or not event_id:
            error_msg = f"Invalid job payload missing required fields: {job}"
            logger.error("invalid_detect_job_payload", job=job)
            if job_id:
                self.engine.fail_job(job_id, error_msg)
            return {"success": False, "error": error_msg}

        payload_event_id = payload.get("event_id")
        if payload_event_id and str(payload_event_id) != str(event_id):
            error_msg = f"Cross-event boundary violation: payload event_id {payload_event_id} does not match job event_id {event_id}"
            logger.error("cross_event_detect_job_violation", job_id=job_id, job_event_id=event_id, payload_event_id=payload_event_id)
            if job_id:
                self.engine.fail_job(job_id, error_msg)
            return {"success": False, "error": error_msg}

        # Resolve storage path
        storage_path = payload.get("storage_path") or f"originals/{event_id}/{photo_id}.jpg"

        start_time = time.time()
        logger.info(
            "processing_detect_job_started",
            job_id=job_id,
            photo_id=photo_id,
            event_id=event_id,
            storage_path=storage_path
        )

        try:
            # 1. Download image bytes from Storage
            image_bytes = self.storage.download_photo(storage_path)

            # 2. Fix EXIF orientation / normalize HEIC or Camera RAW for detection (FLOW.md Step 4)
            oriented_bytes = apply_exif_orientation(image_bytes, filename=storage_path)

            # 3. Generate WebP thumbnail and upload to thumbs/ bucket (FLOW.md Step 5 & 6)
            thumbnail_rel_path = f"{event_id}/{photo_id}.webp"
            thumbnail_bytes = generate_thumbnail(oriented_bytes, max_size=600, quality=80)
            thumbnail_full_path = self.storage.upload_thumbnail(thumbnail_bytes, thumbnail_rel_path)

            # 4. Run face detection and embedding pipeline
            detected_faces = detect_and_embed(oriented_bytes)

            # 5. Format faces into records matching faces table schema
            faces_payload = [face.to_dict() for face in detected_faces]

            # 6. Save faces and thumbnail_path atomically and complete job (handles 0 faces per FM-004 & idempotency C-ENG-03)
            save_result = self.engine.save_photo_faces(
                job_id=job_id,
                photo_id=photo_id,
                event_id=event_id,
                faces=faces_payload,
                thumbnail_path=thumbnail_full_path
            )

            # 7. Match newly detected faces against any already-enrolled guests in the event
            auto_thresh, review_thresh, _ = get_active_thresholds()
            self.engine.match_photo_against_enrollments(
                photo_id=photo_id,
                event_id=event_id,
                auto_threshold=auto_thresh,
                review_threshold=review_thresh,
            )

            matchable_count = sum(1 for f in detected_faces if f.matchable)
            unmatchable_count = len(detected_faces) - matchable_count
            duration_ms = (time.time() - start_time) * 1000.0

            # Record telemetry metrics
            worker_metrics.record_photo_completion(
                faces_count=len(detected_faces),
                matchable_count=matchable_count,
                duration_ms=duration_ms
            )

            logger.info(
                "detect_job_processed_successfully",
                job_id=job_id,
                photo_id=photo_id,
                thumbnail_path=thumbnail_full_path,
                total_faces=len(detected_faces),
                matchable_faces=matchable_count,
                unmatchable_faces=unmatchable_count,
                duration_ms=round(duration_ms, 2)
            )

            return {
                "success": True,
                "job_id": job_id,
                "photo_id": photo_id,
                "thumbnail_path": thumbnail_full_path,
                "total_faces": len(detected_faces),
                "matchable_faces": matchable_count,
                "unmatchable_faces": unmatchable_count,
                "duration_ms": round(duration_ms, 2),
                "db_result": save_result
            }

        except Exception as e:
            error_msg = f"Face detection failed: {str(e)}"
            logger.error(
                "detect_job_failed",
                job_id=job_id,
                photo_id=photo_id,
                error=str(e)
            )
            # Record failure with retry/backoff per FM-002
            self.engine.fail_job(job_id, error_msg)
            return {
                "success": False,
                "job_id": job_id,
                "photo_id": photo_id,
                "error": error_msg
            }


# Global processor singleton
detection_processor = PhotoDetectionProcessor()
