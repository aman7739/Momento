"""
Background Worker Polling Daemon for FaceFind (Day 19 / C-ENG-04 / FM-002)
Continuously claims queued jobs via FOR UPDATE SKIP LOCKED, executes detection/embedding,
and periodically reclaims stale jobs.
"""
import asyncio
import time
from datetime import datetime, timezone
from typing import Dict, Any, Optional
from app.config import settings
from app.jobs import job_engine, JobEngine
from app.processor import detection_processor, PhotoDetectionProcessor
from app.enrollment import enrollment_processor, GuestEnrollmentProcessor
from app.matching import matching_engine, MatchingEngine
from app.cleanup import cleanup_processor, EventCleanupProcessor
from app.drive_processor import drive_import_processor, DriveImportProcessor
from app.metrics import worker_metrics
from app.activity import activity_tracker, ActivityTracker
from app.logger import get_logger

logger = get_logger(__name__)


class WorkerDaemon:
    def __init__(
        self,
        engine: Optional[JobEngine] = None,
        detect_proc: Optional[PhotoDetectionProcessor] = None,
        enroll_proc: Optional[GuestEnrollmentProcessor] = None,
        match_proc: Optional[MatchingEngine] = None,
        cleanup_proc: Optional[EventCleanupProcessor] = None,
        drive_proc: Optional[DriveImportProcessor] = None,
        tracker: Optional[ActivityTracker] = None
    ):
        self.engine = engine or job_engine
        self.detect_processor = detect_proc or detection_processor
        self.enroll_processor = enroll_proc or enrollment_processor
        self.matching_engine = match_proc or matching_engine
        self.cleanup_processor = cleanup_proc or cleanup_processor
        self.drive_processor = drive_proc or drive_import_processor
        self.tracker = tracker or activity_tracker

        self.is_running: bool = False
        self._stop_event = asyncio.Event()

        self.total_jobs_processed: int = 0
        self.total_batches_processed: int = 0
        self.last_poll_at: Optional[str] = None
        self.last_job_at: Optional[str] = None
        self.last_stale_reclaim_time: float = 0.0
        self.last_expiry_check_time: float = 0.0

    def run_once(self, batch_size: Optional[int] = None) -> int:
        """
        Executes a single polling and processing cycle:
        1. Checks for ready jobs using claim_jobs (FOR UPDATE SKIP LOCKED)
        2. Routes each job to its specific handler (detect, enroll, match, cleanup)
        3. Returns the number of jobs processed in this cycle
        """
        limit = batch_size or settings.WORKER_BATCH_SIZE
        self.last_poll_at = datetime.now(timezone.utc).isoformat()

        claimed_jobs = self.engine.claim_jobs(batch_size=limit)
        if not claimed_jobs:
            return 0

        logger.info("worker_claimed_jobs_batch", count=len(claimed_jobs))
        processed_count = 0

        self.tracker.touch_last_activity(reason="batch_claimed")
        try:
            with self.tracker.track_in_flight(len(claimed_jobs)):
                for job in claimed_jobs:
                    job_id = job.get("id")
                    job_type = job.get("type", "unknown")

                    try:
                        if job_type == "detect":
                            self.detect_processor.process_detect_job(job)
                        elif job_type == "enroll":
                            self.enroll_processor.process_enroll_job(job)
                        elif job_type == "match":
                            self.matching_engine.process_match_job(job)
                        elif job_type == "cleanup":
                            self.cleanup_processor.process_cleanup_job(job)
                        elif job_type == "import_drive":
                            self.drive_processor.process_drive_import_job(job)
                        else:
                            logger.warning("unknown_job_type_received", job_id=job_id, job_type=job_type)
                            self.engine.fail_job(job_id, f"Unsupported job type: {job_type}")

                        processed_count += 1
                        self.total_jobs_processed += 1
                        self.last_job_at = datetime.now(timezone.utc).isoformat()

                    except Exception as e:
                        logger.error("job_processing_unhandled_exception", job_id=job_id, error=str(e))
                        self.engine.fail_job(job_id, f"Daemon unhandled error: {str(e)}")
        finally:
            self.tracker.touch_last_activity(reason="batch_finished")

        self.total_batches_processed += 1
        return processed_count

    def check_stale_jobs_if_due(self):
        """
        Periodically runs stale job recovery per FM-002 if interval has elapsed.
        """
        now = time.time()
        interval = settings.WORKER_STALE_JOB_CHECK_INTERVAL_SECONDS
        if now - self.last_stale_reclaim_time >= interval:
            try:
                reclaimed = self.engine.reclaim_stale_jobs(stale_minutes=10)
                self.last_stale_reclaim_time = now
                if reclaimed > 0:
                    logger.info("periodic_stale_jobs_reclaimed", count=reclaimed)
            except Exception as e:
                logger.warning("periodic_stale_reclaim_error", error=str(e))

    def check_expired_events_if_due(self, force: bool = False):
        """
        Periodically runs automated event expiry scanning per FEATURE.md §9 and Day 32.
        """
        now = time.time()
        interval = getattr(settings, "WORKER_EXPIRY_CHECK_INTERVAL_SECONDS", 3600)
        if force or (now - self.last_expiry_check_time >= interval):
            try:
                result = self.cleanup_processor.check_and_enqueue_expired_events()
                self.last_expiry_check_time = now
                archived = result.get("archived_events_count", 0)
                if archived > 0:
                    logger.info("periodic_expired_events_archived", count=archived)
                return result
            except Exception as e:
                logger.warning("periodic_expiry_check_error", error=str(e))
                return None
        return None

    async def run_loop(self):
        """
        Main asynchronous polling loop.
        Runs continuously until stop() is invoked.
        """
        self.is_running = True
        self._stop_event.clear()
        self.last_stale_reclaim_time = time.time()

        logger.info(
            "worker_daemon_loop_started",
            poll_interval=settings.WORKER_POLL_INTERVAL_SECONDS,
            batch_size=settings.WORKER_BATCH_SIZE
        )

        while self.is_running:
            try:
                # Offload blocking sync I/O and CPU ML work so /health stays responsive
                await asyncio.to_thread(self.check_stale_jobs_if_due)
                await asyncio.to_thread(self.check_expired_events_if_due)
                processed = await asyncio.to_thread(self.run_once)

                # Adaptive backoff / scheduling
                if processed >= settings.WORKER_BATCH_SIZE:
                    # Queue has more ready jobs, yield briefly to event loop without sleeping full interval
                    await asyncio.sleep(0.02)
                else:
                    # Queue empty or partially full, sleep for configured interval
                    try:
                        await asyncio.wait_for(
                            self._stop_event.wait(),
                            timeout=settings.WORKER_POLL_INTERVAL_SECONDS
                        )
                    except asyncio.TimeoutError:
                        pass  # Normal interval timeout

            except asyncio.CancelledError:
                logger.info("worker_daemon_received_cancellation")
                break
            except Exception as e:
                logger.error("worker_daemon_loop_error", error=str(e))
                await asyncio.sleep(settings.WORKER_POLL_INTERVAL_SECONDS)

        self.is_running = False
        logger.info("worker_daemon_loop_stopped", total_processed=self.total_jobs_processed)

    def stop(self):
        """
        Signals the daemon loop to stop cleanly after finishing current batch.
        """
        logger.info("worker_daemon_stop_requested")
        self.is_running = False
        self._stop_event.set()

    def get_status(self) -> Dict[str, Any]:
        """
        Returns daemon metrics and health status for /health and monitoring.
        """
        return {
            "is_running": self.is_running,
            "total_jobs_processed": self.total_jobs_processed,
            "total_batches_processed": self.total_batches_processed,
            "last_poll_at": self.last_poll_at,
            "last_job_at": self.last_job_at,
            "last_expiry_check_time": self.last_expiry_check_time,
            "poll_interval_seconds": settings.WORKER_POLL_INTERVAL_SECONDS,
            "batch_size": settings.WORKER_BATCH_SIZE,
            "performance": worker_metrics.get_summary()
        }


# Global worker daemon singleton
worker_daemon = WorkerDaemon()
