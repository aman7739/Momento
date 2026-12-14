"""
Guest Selfie Enrollment Processor for FaceFind Worker (Day 23)
Orchestrates downloading guest reference selfies from private 'selfies' bucket,
running InsightFace Buffalo_L detection, extracting 512-dim ArcFace embeddings,
enforcing C-PERF-02 quality gates (>=3 usable selfies), and purging raw selfie
storage files per C-PRIV-02 and ADR-007.
"""
from typing import Dict, Any, List, Optional
import time
from app.config import settings
from app.detection import detect_and_embed, DetectedFace
from app.imaging import apply_exif_orientation
from app.storage import storage_service, StorageService
from app.jobs import job_engine, JobEngine
from app.logger import get_logger

logger = get_logger(__name__)

MIN_REQUIRED_USABLE_SELFIES = 3


class GuestEnrollmentProcessor:
    def __init__(
        self,
        engine: Optional[JobEngine] = None,
        storage: Optional[StorageService] = None
    ):
        self.engine = engine or job_engine
        self.storage = storage or storage_service

    def process_enroll_job(self, job: Dict[str, Any]) -> Dict[str, Any]:
        """
        Executes a single 'enroll' job:
        1. Validates job payload
        2. Downloads selfies from private storage
        3. Normalizes EXIF orientation
        4. Detects faces and extracts 512-d ArcFace embeddings
        5. Validates minimum usable count (>=3 per C-PERF-02)
        6. Purges raw selfie files from storage (C-PRIV-02 & ADR-007)
        7. Saves embeddings to enrollment_embeddings table (C-ENG-03, C-ENG-05)
        8. Transitions enrollment to 'complete' and enqueues downstream 'match' job
        """
        job_id = job.get("id")
        event_id = job.get("event_id")
        payload = job.get("payload", {})
        enrollment_id = payload.get("enrollment_id")
        user_id = payload.get("user_id")
        selfie_paths: List[str] = payload.get("selfie_paths", [])

        if not job_id or not enrollment_id or not event_id or not selfie_paths:
            error_msg = f"Invalid enroll job payload missing required fields: {job}"
            logger.error("invalid_enroll_job_payload", job=job)
            if job_id:
                self.engine.fail_job(job_id, error_msg)
            return {"success": False, "error": error_msg}

        payload_event_id = payload.get("event_id")
        if payload_event_id and str(payload_event_id) != str(event_id):
            error_msg = f"Cross-event boundary violation: payload event_id {payload_event_id} does not match job event_id {event_id}"
            logger.error("cross_event_enroll_job_violation", job_id=job_id, job_event_id=event_id, payload_event_id=payload_event_id)
            if job_id:
                self.engine.fail_job(job_id, error_msg)
            return {"success": False, "error": error_msg}

        start_time = time.time()
        logger.info(
            "processing_enroll_job_started",
            job_id=job_id,
            enrollment_id=enrollment_id,
            event_id=event_id,
            selfie_count=len(selfie_paths)
        )

        solo_embeddings: List[Dict[str, Any]] = []
        multi_face_embeddings: List[Dict[str, Any]] = []
        unusable_selfies_count = 0

        try:
            # 1. Process each selfie file
            for idx, path in enumerate(selfie_paths):
                try:
                    # Download selfie bytes from private 'selfies' bucket
                    selfie_bytes = self.storage.download_selfie(path)

                    # Correct EXIF rotation / normalize HEIC if uploaded from iPhone
                    oriented_bytes = apply_exif_orientation(selfie_bytes, filename=path)

                    # Run Buffalo_L face detection and ArcFace embedding
                    detected = detect_and_embed(oriented_bytes)

                    # Filter for matchable face
                    matchable_faces = [f for f in detected if f.matchable and f.quality_score >= 0.50]

                    if not matchable_faces:
                        logger.warning(
                            "selfie_rejected_low_quality_or_no_face",
                            path=path,
                            total_detected=len(detected)
                        )
                        unusable_selfies_count += 1
                        continue

                    # Select primary (highest quality) face in the selfie
                    primary_face = max(matchable_faces, key=lambda f: f.quality_score or 0.0)
                    emb_record = {
                        "embedding": primary_face.embedding,
                        "quality_score": primary_face.quality_score,
                        "model_version": primary_face.model_version
                    }

                    if len(matchable_faces) == 1:
                        solo_embeddings.append(emb_record)
                    else:
                        logger.warning(
                            "selfie_contains_multiple_faces",
                            path=path,
                            matchable_faces=len(matchable_faces)
                        )
                        multi_face_embeddings.append(emb_record)

                except Exception as selfie_err:
                    logger.error("error_processing_single_selfie", path=path, error=str(selfie_err))
                    unusable_selfies_count += 1

            # Prefer solo-face selfies so a bystander/friend in a group selfie never contaminates matching
            if len(solo_embeddings) >= MIN_REQUIRED_USABLE_SELFIES:
                extracted_embeddings = solo_embeddings
            else:
                extracted_embeddings = solo_embeddings + multi_face_embeddings

            # 2. Quality Gate Check: Must have at least 3 usable face embeddings (C-PERF-02)
            if len(extracted_embeddings) < MIN_REQUIRED_USABLE_SELFIES:
                fail_reason = (
                    f"Insufficient usable reference selfies: found {len(extracted_embeddings)}, "
                    f"minimum {MIN_REQUIRED_USABLE_SELFIES} required."
                )
                logger.warning("enrollment_rejected_insufficient_selfies", reason=fail_reason)

                # C-PRIV-02: Selfies MUST still be purged from storage even if enrollment fails
                self.storage.delete_selfies(selfie_paths)

                # Persist failed enrollment state
                self.engine.save_enrollment_embeddings(
                    job_id=job_id,
                    enrollment_id=enrollment_id,
                    event_id=event_id,
                    embeddings=[],
                    status="failed"
                )

                return {
                    "success": False,
                    "enrollment_id": enrollment_id,
                    "status": "failed",
                    "error": fail_reason,
                    "usable_count": len(extracted_embeddings),
                    "selfies_purged": True
                }

            # 3. Enforce C-PRIV-02 & ADR-007: Delete raw selfie storage files immediately after embedding
            deleted_count = self.storage.delete_selfies(selfie_paths)
            logger.info(
                "c_priv_02_selfie_purge_complete",
                enrollment_id=enrollment_id,
                purged_count=deleted_count
            )

            # 4. Save embeddings atomically, complete job, and enqueue 'match' job (C-ENG-03, C-ENG-05)
            save_result = self.engine.save_enrollment_embeddings(
                job_id=job_id,
                enrollment_id=enrollment_id,
                event_id=event_id,
                embeddings=extracted_embeddings,
                status="complete"
            )

            duration_ms = (time.time() - start_time) * 1000.0
            logger.info(
                "processing_enroll_job_complete",
                job_id=job_id,
                enrollment_id=enrollment_id,
                embeddings_count=len(extracted_embeddings),
                duration_ms=round(duration_ms, 2),
                match_job_id=save_result.get("match_job_id")
            )

            return {
                "success": True,
                "enrollment_id": enrollment_id,
                "status": "complete",
                "embeddings_count": len(extracted_embeddings),
                "unusable_count": unusable_selfies_count,
                "selfies_purged": True,
                "match_job_id": save_result.get("match_job_id"),
                "duration_ms": duration_ms
            }

        except Exception as e:
            logger.error("enroll_job_fatal_exception", job_id=job_id, error=str(e))
            # Always attempt C-PRIV-02 purge on exception
            try:
                self.storage.delete_selfies(selfie_paths)
            except Exception:
                pass

            self.engine.fail_job(job_id, f"Fatal enrollment error: {str(e)}")
            return {"success": False, "error": str(e), "selfies_purged": True}


# Global processor singleton
enrollment_processor = GuestEnrollmentProcessor()
