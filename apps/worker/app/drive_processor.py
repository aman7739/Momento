"""
Google Drive Folder Import Processor for Momento Worker (ADR-009).
Streams shared Drive folder images sequentially without persisting originals in Supabase Storage:
  1. Lists supported JPEG/PNG/WebP files (classifying unsupported & >50 MB files explicitly)
  2. Skips already-imported Drive file IDs (supports fast re-sync & crash recovery)
  3. Downloads transiently, verifies Pillow integrity + authoritative byte SHA-256
  4. Generates 600x600 WebP thumbnail in private thumbs/ bucket (0 bytes in originals/)
  5. Runs InsightFace buffalo_l detection & saves 512-d vectors + matches enrolled guests
"""
import time
from typing import Any, Dict, List, Optional

from app.config import settings
from app.detection import detect_and_embed
from app.drive import (
    DriveAccessError,
    DriveDownloadError,
    DriveOversizedError,
    DriveRateLimitError,
    DriveSkippedItem,
    GoogleDriveClient,
)
from app.imaging import apply_exif_orientation, generate_thumbnail, get_image_dimensions
from app.jobs import JobEngine, job_engine
from app.logger import get_logger
from app.matching import get_active_thresholds
from app.metrics import worker_metrics
from app.storage import StorageService, storage_service

logger = get_logger(__name__)


class DriveImportProcessor:
    def __init__(
        self,
        engine: Optional[JobEngine] = None,
        storage: Optional[StorageService] = None,
        drive_client: Optional[GoogleDriveClient] = None,
    ):
        self.engine = engine or job_engine
        self.storage = storage or storage_service
        self.drive_client = drive_client or GoogleDriveClient()

    def process_drive_import_job(self, job: Dict[str, Any]) -> Dict[str, Any]:
        job_id = job.get("id")
        event_id = job.get("event_id")
        payload = job.get("payload") or {}
        import_id = payload.get("import_id")
        folder_id = payload.get("folder_id")
        include_subfolders = bool(payload.get("include_subfolders", False))

        if not job_id or not event_id or not import_id or not folder_id:
            error_msg = f"Invalid import_drive job payload: {job}"
            logger.error("invalid_drive_import_payload", job=job)
            if job_id:
                self.engine.fail_job(job_id, error_msg)
            if import_id:
                self.engine.update_drive_import_progress(import_id, status="failed", error=error_msg)
            return {"success": False, "error": error_msg}

        payload_event_id = payload.get("event_id")
        if payload_event_id and str(payload_event_id) != str(event_id):
            error_msg = f"Cross-event boundary violation: {payload_event_id} != {event_id}"
            logger.error("cross_event_drive_import_violation", job_id=job_id, event_id=event_id)
            self.engine.update_drive_import_progress(import_id, status="failed", error=error_msg)
            self.engine.fail_job(job_id, error_msg)
            return {"success": False, "error": error_msg}

        logger.info(
            "drive_import_started",
            job_id=job_id,
            import_id=import_id,
            event_id=event_id,
            folder_id=folder_id,
            include_subfolders=include_subfolders,
        )

        self.engine.update_drive_import_progress(import_id, status="running", error=None)
        self.engine.touch_job_heartbeat(job_id)

        try:
            list_result = self.drive_client.list_folder_images(
                folder_id=folder_id,
                include_subfolders=include_subfolders,
                max_files=settings.DRIVE_IMPORT_MAX_FILES,
            )
            existing_drive_ids = self.engine.get_existing_drive_file_ids(event_id)

            processed_count = 0
            already_imported_count = 0
            unsupported_format_count = len(list_result.unsupported)
            oversized_count = len(list_result.oversized)
            failed_count = 0
            skipped_files: List[Dict[str, Any]] = []

            for item in list_result.unsupported:
                skipped_files.append(item.to_dict())
            for item in list_result.oversized:
                skipped_files.append(item.to_dict())

            candidates = []
            for meta in list_result.accepted:
                if meta.file_id in existing_drive_ids:
                    already_imported_count += 1
                    skipped_files.append(
                        DriveSkippedItem(
                            name=meta.name,
                            reason="Already imported in this event",
                            category="already_imported",
                            file_id=meta.file_id,
                            size_bytes=meta.size_bytes,
                        ).to_dict()
                    )
                else:
                    candidates.append(meta)

            total_found = len(list_result.accepted) + unsupported_format_count + oversized_count
            self.engine.update_drive_import_progress(
                import_id=import_id,
                status="running",
                total_found=total_found,
                processed_count=processed_count,
                already_imported_count=already_imported_count,
                unsupported_format_count=unsupported_format_count,
                oversized_count=oversized_count,
                failed_count=failed_count,
                skipped_files=skipped_files,
                error=None,
            )

            auto_thresh, review_thresh, _ = get_active_thresholds()

            for meta in candidates:
                self.engine.touch_job_heartbeat(job_id)
                item_start = time.time()

                try:
                    verified = self.drive_client.download_and_verify_image(meta)
                except DriveOversizedError as exc:
                    oversized_count += 1
                    skipped_files.append(
                        DriveSkippedItem(
                            name=meta.name,
                            reason=str(exc),
                            category="oversized",
                            file_id=meta.file_id,
                            size_bytes=meta.size_bytes,
                        ).to_dict()
                    )
                    self.engine.update_drive_import_progress(
                        import_id=import_id,
                        status="running",
                        oversized_count=oversized_count,
                        skipped_files=skipped_files,
                    )
                    continue
                except (DriveDownloadError, DriveRateLimitError) as exc:
                    failed_count += 1
                    skipped_files.append(
                        DriveSkippedItem(
                            name=meta.name,
                            reason=str(exc),
                            category="failed",
                            file_id=meta.file_id,
                        ).to_dict()
                    )
                    self.engine.update_drive_import_progress(
                        import_id=import_id,
                        status="running",
                        failed_count=failed_count,
                        skipped_files=skipped_files,
                    )
                    continue

                try:
                    oriented_bytes = apply_exif_orientation(
                        verified.image_bytes,
                        filename=verified.filename,
                        mime_type=verified.mime_type,
                    )
                    width, height = get_image_dimensions(
                        verified.image_bytes,
                        filename=verified.filename,
                        mime_type=verified.mime_type,
                    )
                    if width <= 0 or height <= 0:
                        width, height = verified.width, verified.height
                    if width <= 0 or height <= 0:
                        width, height = get_image_dimensions(oriented_bytes)

                    reg = self.engine.register_drive_photo(
                        event_id=event_id,
                        external_file_id=verified.file_id,
                        external_filename=verified.filename,
                        external_mime_type=verified.mime_type,
                        sha256_hash=verified.sha256_hash,
                        width=width or None,
                        height=height or None,
                    )

                    if reg.get("duplicate"):
                        already_imported_count += 1
                        skipped_files.append(
                            DriveSkippedItem(
                                name=verified.filename,
                                reason="Already imported (identical SHA-256 or Drive file ID)",
                                category="already_imported",
                                file_id=verified.file_id,
                            ).to_dict()
                        )
                    else:
                        photo_id = str(reg["photo_id"])
                        thumb_rel_path = f"{event_id}/{photo_id}.webp"
                        thumb_bytes = generate_thumbnail(oriented_bytes, max_size=600, quality=80)
                        thumbnail_full_path = self.storage.upload_thumbnail(thumb_bytes, thumb_rel_path)

                        detected_faces = detect_and_embed(oriented_bytes)
                        faces_payload = [face.to_dict() for face in detected_faces]

                        # Pass job_id=None so the multi-photo import_drive job stays 'running' until loop ends
                        self.engine.save_photo_faces(
                            job_id=None,
                            photo_id=photo_id,
                            event_id=event_id,
                            faces=faces_payload,
                            thumbnail_path=thumbnail_full_path,
                        )
                        self.engine.match_photo_against_enrollments(
                            photo_id=photo_id,
                            event_id=event_id,
                            auto_threshold=auto_thresh,
                            review_threshold=review_thresh,
                        )

                        matchable_count = sum(1 for f in detected_faces if f.matchable)
                        duration_ms = (time.time() - item_start) * 1000.0
                        worker_metrics.record_photo_completion(
                            faces_count=len(detected_faces),
                            matchable_count=matchable_count,
                            duration_ms=duration_ms,
                        )
                        processed_count += 1

                except Exception as exc:
                    failed_count += 1
                    logger.error(
                        "drive_photo_processing_failed",
                        import_id=import_id,
                        file_id=meta.file_id,
                        error=str(exc),
                    )
                    skipped_files.append(
                        DriveSkippedItem(
                            name=meta.name,
                            reason=f"Processing failed: {exc}",
                            category="failed",
                            file_id=meta.file_id,
                        ).to_dict()
                    )
                finally:
                    # Release transient original bytes immediately to keep worker memory low
                    del verified

                self.engine.update_drive_import_progress(
                    import_id=import_id,
                    status="running",
                    processed_count=processed_count,
                    already_imported_count=already_imported_count,
                    oversized_count=oversized_count,
                    failed_count=failed_count,
                    skipped_files=skipped_files,
                )

            truncation_note = (
                f"Folder contained more than {settings.DRIVE_IMPORT_MAX_FILES} supported images; "
                f"mapped the first {settings.DRIVE_IMPORT_MAX_FILES}."
                if list_result.truncated_at_limit
                else None
            )

            self.engine.update_drive_import_progress(
                import_id=import_id,
                status="done",
                total_found=total_found,
                processed_count=processed_count,
                already_imported_count=already_imported_count,
                unsupported_format_count=unsupported_format_count,
                oversized_count=oversized_count,
                failed_count=failed_count,
                skipped_files=skipped_files,
                error=truncation_note,
            )
            self.engine.complete_job(job_id)

            logger.info(
                "drive_import_completed",
                job_id=job_id,
                import_id=import_id,
                processed=processed_count,
                already_imported=already_imported_count,
                unsupported=unsupported_format_count,
                oversized=oversized_count,
                failed=failed_count,
            )
            return {
                "success": True,
                "job_id": job_id,
                "import_id": import_id,
                "total_found": total_found,
                "processed_count": processed_count,
                "already_imported_count": already_imported_count,
                "unsupported_format_count": unsupported_format_count,
                "oversized_count": oversized_count,
                "failed_count": failed_count,
            }

        except (DriveAccessError, DriveRateLimitError, Exception) as exc:
            error_msg = str(exc)
            logger.error("drive_import_job_failed", job_id=job_id, import_id=import_id, error=error_msg)
            fail_res = self.engine.fail_job(job_id, error_msg)
            next_status = "failed" if fail_res.get("terminal", True) else "queued"
            self.engine.update_drive_import_progress(
                import_id=import_id,
                status=next_status,
                error=error_msg,
            )
            return {"success": False, "job_id": job_id, "import_id": import_id, "error": error_msg}


drive_import_processor = DriveImportProcessor()
