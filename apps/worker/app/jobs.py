"""
Job Claim Engine and Lifecycle Manager for FaceFind Worker (Day 16 / C-ENG-04 / FM-002)
Uses FOR UPDATE SKIP LOCKED via Postgres RPCs for concurrency-safe background processing.
"""
from typing import List, Dict, Any, Optional
from app.config import settings
from app.logger import get_logger

logger = get_logger(__name__)

try:
    from supabase import create_client, Client
except ImportError:
    Client = Any  # type: ignore


class JobEngine:
    def __init__(self, supabase_client: Optional[Any] = None):
        self.supabase = supabase_client
        self._mock_jobs_queue: List[Dict[str, Any]] = []
        self._mock_faces: List[Dict[str, Any]] = []
        self._mock_enrollment_embeddings: List[Dict[str, Any]] = []

    def get_client(self) -> Any:
        if self.supabase is not None:
            return self.supabase

        if settings.SUPABASE_SERVICE_KEY:
            try:
                from supabase import create_client
                self.supabase = create_client(
                    settings.SUPABASE_URL,
                    settings.SUPABASE_SERVICE_KEY
                )
                return self.supabase
            except Exception as e:
                logger.warning("failed_to_initialize_supabase_client", error=str(e))

        return None

    def claim_jobs(
        self,
        batch_size: Optional[int] = None,
        job_type: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """
        Atomically claims up to batch_size ready jobs using FOR UPDATE SKIP LOCKED.
        Transitions status from 'queued' -> 'running'.
        """
        limit = batch_size or settings.WORKER_BATCH_SIZE
        client = self.get_client()

        if client is not None:
            try:
                payload = {"p_batch_size": limit}
                if job_type:
                    payload["p_job_type"] = job_type

                response = client.rpc("claim_jobs", payload).execute()
                if response.data:
                    logger.info("jobs_claimed", count=len(response.data), job_type=job_type)
                    return response.data
                return []
            except Exception as e:
                logger.error("error_claiming_jobs_rpc", error=str(e))
                return []

        # Local mock queue processing when running in dev/test without remote Supabase
        claimed = []
        for job in list(self._mock_jobs_queue):
            if job.get("status") == "queued" and (job_type is None or job.get("type") == job_type):
                job["status"] = "running"
                job["attempts"] = job.get("attempts", 0) + 1
                claimed.append(job)
                if len(claimed) >= limit:
                    break
        return claimed

    def complete_job(self, job_id: str) -> bool:
        """
        Marks a claimed job as 'done' and updates photo processing status.
        """
        client = self.get_client()

        if client is not None:
            try:
                response = client.rpc("complete_job", {"p_job_id": job_id}).execute()
                logger.info("job_completed", job_id=job_id)
                return bool(response.data)
            except Exception as e:
                logger.error("error_completing_job_rpc", job_id=job_id, error=str(e))
                return False

        # Mock queue state update
        for job in self._mock_jobs_queue:
            if job.get("id") == job_id:
                job["status"] = "done"
                return True
        return True

    def save_photo_faces(
        self,
        job_id: str,
        photo_id: str,
        event_id: str,
        faces: List[Dict[str, Any]],
        thumbnail_path: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Atomically saves detected faces to public.faces, records thumbnail_path, and completes job per C-ENG-03, C-ENG-05, and FM-004.
        """
        client = self.get_client()

        if client is not None:
            try:
                rpc_payload: Dict[str, Any] = {
                    "p_job_id": job_id,
                    "p_photo_id": photo_id,
                    "p_event_id": event_id,
                    "p_faces": faces
                }
                if thumbnail_path:
                    rpc_payload["p_thumbnail_path"] = thumbnail_path

                response = client.rpc("save_photo_faces", rpc_payload).execute()
                logger.info("faces_saved_and_job_completed", job_id=job_id, faces_count=len(faces), thumbnail=thumbnail_path)
                return response.data or {"success": True, "faces_saved": len(faces), "thumbnail_path": thumbnail_path}
            except Exception as e:
                logger.error("error_saving_faces_rpc", job_id=job_id, error=str(e))
                raise

        # In-memory mock storage for tests
        # C-ENG-03: clear existing faces for photo_id before adding new ones
        self._mock_faces = [f for f in self._mock_faces if f.get("photo_id") != photo_id]
        for f in faces:
            self._mock_faces.append({
                "photo_id": photo_id,
                "event_id": event_id,
                **f
            })

        # Complete job in mock queue and store mock photo metadata
        for job in self._mock_jobs_queue:
            if job.get("id") == job_id:
                job["status"] = "done"
                if thumbnail_path:
                    job["thumbnail_path"] = thumbnail_path

        return {
            "success": True,
            "photo_id": photo_id,
            "job_id": job_id,
            "faces_saved": len(faces),
            "thumbnail_path": thumbnail_path
        }

    def save_enrollment_embeddings(
        self,
        job_id: str,
        enrollment_id: str,
        event_id: str,
        embeddings: List[Dict[str, Any]],
        status: str = "complete"
    ) -> Dict[str, Any]:
        """
        Atomically saves guest enrollment ArcFace embeddings, updates enrollment status,
        completes the 'enroll' job, and enqueues a downstream 'match' job (C-PRIV-01, C-PRIV-02, C-ENG-03, C-ENG-05).
        """
        client = self.get_client()

        if client is not None:
            try:
                rpc_payload = {
                    "p_job_id": job_id,
                    "p_enrollment_id": enrollment_id,
                    "p_event_id": event_id,
                    "p_embeddings": embeddings,
                    "p_status": status
                }
                response = client.rpc("save_enrollment_embeddings", rpc_payload).execute()
                logger.info(
                    "enrollment_embeddings_saved",
                    job_id=job_id,
                    enrollment_id=enrollment_id,
                    embeddings_count=len(embeddings),
                    status=status
                )
                return response.data or {
                    "success": True,
                    "enrollment_id": enrollment_id,
                    "embeddings_saved": len(embeddings),
                    "status": status
                }
            except Exception as e:
                logger.error("error_saving_enrollment_embeddings_rpc", job_id=job_id, error=str(e))
                raise

        # In-memory mock storage for tests
        # C-ENG-03: clear existing embeddings for enrollment_id
        self._mock_enrollment_embeddings = [
            e for e in self._mock_enrollment_embeddings if e.get("enrollment_id") != enrollment_id
        ]

        if status == "complete":
            for emb in embeddings:
                self._mock_enrollment_embeddings.append({
                    "enrollment_id": enrollment_id,
                    "event_id": event_id,
                    **emb
                })

            # Complete enroll job in mock queue
            for job in self._mock_jobs_queue:
                if job.get("id") == job_id:
                    job["status"] = "done"

            # Auto-enqueue downstream 'match' job per FLOW.md Flow 5 step 149
            match_job_id = f"job-match-{len(self._mock_jobs_queue) + 1}"
            self._mock_jobs_queue.append({
                "id": match_job_id,
                "event_id": event_id,
                "type": "match",
                "status": "queued",
                "payload": {
                    "type": "match",
                    "event_id": event_id,
                    "enrollment_id": enrollment_id
                },
                "attempts": 0
            })

            return {
                "success": True,
                "enrollment_id": enrollment_id,
                "status": "complete",
                "embeddings_saved": len(embeddings),
                "match_job_id": match_job_id
            }
        else:
            # Mark failed in mock queue
            for job in self._mock_jobs_queue:
                if job.get("id") == job_id:
                    job["status"] = "failed"
                    job["error"] = "Insufficient usable selfies (< 3)"

            return {
                "success": False,
                "enrollment_id": enrollment_id,
                "status": "failed",
                "embeddings_saved": 0,
                "error": "Insufficient usable selfies (< 3)"
            }

    def fail_job(
        self,
        job_id: str,
        error_message: str,
        max_attempts: Optional[int] = None
    ) -> Dict[str, Any]:
        """
        Records failure with exponential backoff or terminal failure after max attempts.
        """
        attempts_cap = max_attempts or settings.WORKER_MAX_JOB_ATTEMPTS
        client = self.get_client()

        if client is not None:
            try:
                response = client.rpc("fail_job", {
                    "p_job_id": job_id,
                    "p_error": error_message,
                    "p_max_attempts": attempts_cap
                }).execute()
                return response.data or {"success": True}
            except Exception as e:
                logger.error("error_failing_job_rpc", job_id=job_id, error=str(e))
                return {"success": False, "error": str(e)}

        # Mock queue failure logic
        for job in self._mock_jobs_queue:
            if job.get("id") == job_id:
                job["attempts"] = job.get("attempts", 1)
                job["error"] = error_message
                if job["attempts"] >= attempts_cap:
                    job["status"] = "failed"
                    return {"success": True, "terminal": True, "status": "failed"}
                else:
                    job["status"] = "queued"
                    return {"success": True, "terminal": False, "status": "queued"}

        return {"success": True, "terminal": True}

    def reclaim_stale_jobs(self, stale_minutes: int = 10) -> int:
        """
        Reclaims jobs abandoned by crashed worker processes (FM-002).
        """
        client = self.get_client()

        if client is not None:
            try:
                response = client.rpc("reclaim_stale_jobs", {
                    "p_stale_interval_minutes": stale_minutes
                }).execute()
                reclaimed = response.data or 0
                if reclaimed > 0:
                    logger.info("stale_jobs_reclaimed", count=reclaimed)
                return reclaimed
            except Exception as e:
                logger.error("error_reclaiming_stale_jobs", error=str(e))
                return 0

        # Mock recovery
        reclaimed = 0
        for job in self._mock_jobs_queue:
            if job.get("status") == "running":
                job["status"] = "queued"
                reclaimed += 1
        return reclaimed

    def enqueue_mock_job(self, job_dict: Dict[str, Any]):
        """Helper for testing and local development simulation"""
        self._mock_jobs_queue.append(job_dict)


# Global job engine singleton
job_engine = JobEngine()
