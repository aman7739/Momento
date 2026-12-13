"""
Job Claim Engine and Lifecycle Manager for FaceFind Worker (Day 16 / C-ENG-04 / FM-002)
Uses FOR UPDATE SKIP LOCKED via Postgres RPCs for concurrency-safe background processing.
"""
from typing import List, Dict, Any, Optional, Set
import uuid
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
        self._mock_photos: List[Dict[str, Any]] = []
        self._mock_faces: List[Dict[str, Any]] = []
        self._mock_enrollment_embeddings: List[Dict[str, Any]] = []
        self._mock_matches: List[Dict[str, Any]] = []
        self._mock_drive_imports: Dict[str, Dict[str, Any]] = {}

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
        Clamps batch size to [1, 20] per C-ENG-04 and 20261102000000_rate_limiting_hardening.sql.
        """
        raw_limit = batch_size or settings.WORKER_BATCH_SIZE
        limit = min(max(1, raw_limit), 20)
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
        job_id: Optional[str],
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
        if job_id:
            for job in self._mock_jobs_queue:
                if job.get("id") == job_id:
                    job["status"] = "done"
                    if thumbnail_path:
                        job["thumbnail_path"] = thumbnail_path
        for ph in self._mock_photos:
            if ph.get("id") == photo_id:
                ph["processing_status"] = "done"
                if thumbnail_path:
                    ph["thumbnail_path"] = thumbnail_path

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

    def match_enrollment_against_photos(
        self,
        job_id: Optional[str],
        enrollment_id: str,
        event_id: str,
        auto_threshold: float = 0.50,
        review_threshold: float = 0.35
    ) -> Dict[str, Any]:
        """
        Executes vector cosine matching between guest reference embeddings and event photo faces (ADR-005).
        """
        client = self.get_client()

        if client is not None:
            try:
                rpc_payload = {
                    "p_job_id": job_id,
                    "p_enrollment_id": enrollment_id,
                    "p_event_id": event_id,
                    "p_auto_threshold": auto_threshold,
                    "p_review_threshold": review_threshold
                }
                response = client.rpc("match_enrollment_against_photos", rpc_payload).execute()
                logger.info(
                    "match_enrollment_rpc_executed",
                    job_id=job_id,
                    enrollment_id=enrollment_id,
                    data=response.data
                )
                return response.data or {
                    "success": True,
                    "enrollment_id": enrollment_id,
                    "event_id": event_id,
                    "total_matches": 0,
                    "auto_matches": 0,
                    "review_matches": 0
                }
            except Exception as e:
                logger.error("error_matching_enrollment_rpc", job_id=job_id, error=str(e))
                raise

        # Mock vector search simulation
        guest_embeddings = [
            e.get("embedding", [])
            for e in self._mock_enrollment_embeddings
            if e.get("enrollment_id") == enrollment_id
        ]

        # Purge prior automatic matches for this enrollment (C-ENG-03 idempotency)
        self._mock_matches = [
            m for m in self._mock_matches
            if not (m.get("enrollment_id") == enrollment_id and m.get("source") == "automatic")
        ]

        # Group photo faces by photo_id
        photos_map: Dict[str, List[Dict[str, Any]]] = {}
        for f in self._mock_faces:
            if f.get("event_id") == event_id and f.get("matchable", True):
                ph_id = f.get("photo_id", "")
                if ph_id not in photos_map:
                    photos_map[ph_id] = []
                photos_map[ph_id].append(f)

        total_m = 0
        auto_m = 0
        review_m = 0

        for ph_id, faces in photos_map.items():
            best_sim = -1.0
            best_face = None

            for face in faces:
                f_emb = face.get("embedding", [])
                if not f_emb or not guest_embeddings:
                    continue

                for g_emb in guest_embeddings:
                    # Compute dot product of normalized vectors
                    dot = sum(a * b for a, b in zip(f_emb, g_emb))
                    sim = max(0.0, min(1.0, dot))
                    if sim > best_sim:
                        best_sim = sim
                        best_face = face

            if best_face and best_sim >= review_threshold:
                match_status = "auto" if best_sim >= auto_threshold else "review"
                if match_status == "auto":
                    auto_m += 1
                else:
                    review_m += 1
                total_m += 1

                self._mock_matches.append({
                    "enrollment_id": enrollment_id,
                    "photo_id": ph_id,
                    "face_id": best_face.get("id", "face-mock"),
                    "event_id": event_id,
                    "similarity": round(best_sim, 4),
                    "status": match_status,
                    "source": "automatic",
                    "model_version": "insightface-buffalo_l-v1"
                })

        # Mark job done in mock queue
        if job_id:
            for job in self._mock_jobs_queue:
                if job.get("id") == job_id:
                    job["status"] = "done"

        return {
            "success": True,
            "enrollment_id": enrollment_id,
            "event_id": event_id,
            "total_matches": total_m,
            "auto_matches": auto_m,
            "review_matches": review_m,
            "auto_threshold": auto_threshold,
            "review_threshold": review_threshold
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
                    return {"success": True, "terminal": True, "status": "failed", "attempts": job["attempts"]}
                else:
                    job["status"] = "queued"
                    backoff_seconds = 30 * (2 ** (job["attempts"] - 1))
                    job["run_after_seconds"] = backoff_seconds
                    return {
                        "success": True,
                        "terminal": False,
                        "status": "queued",
                        "attempts": job["attempts"],
                        "backoff_seconds": backoff_seconds
                    }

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

    def touch_job_heartbeat(self, job_id: str) -> bool:
        """Updates heartbeat_at on a running job so long-running Drive imports are not reclaimed."""
        client = self.get_client()
        if client is not None:
            try:
                res = client.rpc("touch_job_heartbeat", {"p_job_id": job_id}).execute()
                return bool(res.data)
            except Exception as e:
                logger.warning("touch_job_heartbeat_failed", job_id=job_id, error=str(e))
                return False
        for job in self._mock_jobs_queue:
            if job.get("id") == job_id and job.get("status") == "running":
                job["heartbeat_touched"] = True
                return True
        return True

    def get_existing_drive_file_ids(self, event_id: str) -> Set[str]:
        """Returns already-imported Google Drive external_file_id values for an event."""
        client = self.get_client()
        if client is not None:
            try:
                res = client.rpc("get_existing_drive_file_ids", {"p_event_id": event_id}).execute()
                return set(res.data or [])
            except Exception as e:
                logger.warning("get_existing_drive_file_ids_failed", event_id=event_id, error=str(e))
                return set()
        return {
            str(p["external_file_id"])
            for p in self._mock_photos
            if p.get("event_id") == event_id and p.get("external_file_id")
        }

    def register_drive_photo(
        self,
        event_id: str,
        external_file_id: str,
        external_filename: str,
        external_mime_type: str,
        sha256_hash: str,
        width: Optional[int] = None,
        height: Optional[int] = None,
    ) -> Dict[str, Any]:
        """Registers a Drive-backed photo row with dual deduplication (external_file_id + sha256_hash)."""
        client = self.get_client()
        if client is not None:
            res = client.rpc(
                "register_drive_photo",
                {
                    "p_event_id": event_id,
                    "p_external_file_id": external_file_id,
                    "p_external_filename": external_filename,
                    "p_external_mime_type": external_mime_type,
                    "p_sha256_hash": sha256_hash,
                    "p_width": width,
                    "p_height": height,
                },
            ).execute()
            return res.data or {"success": True, "duplicate": False}

        norm_hash = sha256_hash.lower().strip()
        for existing in self._mock_photos:
            if existing.get("event_id") == event_id and (
                existing.get("external_file_id") == external_file_id
                or existing.get("sha256_hash") == norm_hash
            ):
                return {
                    "success": True,
                    "duplicate": True,
                    "reason": "already_imported",
                    "photo_id": existing.get("id"),
                }

        photo_id = str(uuid.uuid4())
        self._mock_photos.append(
            {
                "id": photo_id,
                "event_id": event_id,
                "storage_path": f"gdrive/{event_id}/{photo_id}",
                "source_type": "gdrive",
                "external_file_id": external_file_id,
                "external_filename": external_filename,
                "external_mime_type": external_mime_type,
                "sha256_hash": norm_hash,
                "width": width,
                "height": height,
                "processing_status": "processing",
            }
        )
        return {"success": True, "duplicate": False, "photo_id": photo_id}

    def update_drive_import_progress(
        self,
        import_id: str,
        status: str,
        total_found: Optional[int] = None,
        processed_count: Optional[int] = None,
        already_imported_count: Optional[int] = None,
        unsupported_format_count: Optional[int] = None,
        oversized_count: Optional[int] = None,
        failed_count: Optional[int] = None,
        skipped_files: Optional[List[Dict[str, Any]]] = None,
        error: Optional[str] = None,
    ) -> bool:
        """Updates drive_imports progress counters and classified skip reasons."""
        client = self.get_client()
        if client is not None:
            try:
                res = client.rpc(
                    "update_drive_import_progress",
                    {
                        "p_import_id": import_id,
                        "p_status": status,
                        "p_total_found": total_found,
                        "p_processed_count": processed_count,
                        "p_already_imported_count": already_imported_count,
                        "p_unsupported_format_count": unsupported_format_count,
                        "p_oversized_count": oversized_count,
                        "p_failed_count": failed_count,
                        "p_skipped_files": skipped_files[:50] if skipped_files is not None else None,
                        "p_error": error,
                    },
                ).execute()
                return bool(res.data)
            except Exception as e:
                logger.warning("update_drive_import_progress_failed", import_id=import_id, error=str(e))
                return False

        record = self._mock_drive_imports.setdefault(import_id, {"id": import_id})
        record["status"] = status
        if total_found is not None:
            record["total_found"] = total_found
        if processed_count is not None:
            record["processed_count"] = processed_count
        if already_imported_count is not None:
            record["already_imported_count"] = already_imported_count
        if unsupported_format_count is not None:
            record["unsupported_format_count"] = unsupported_format_count
        if oversized_count is not None:
            record["oversized_count"] = oversized_count
        if failed_count is not None:
            record["failed_count"] = failed_count
        if skipped_files is not None:
            record["skipped_files"] = skipped_files[:50]
        record["error"] = error
        return True

    def match_photo_against_enrollments(
        self,
        photo_id: str,
        event_id: str,
        auto_threshold: float = 0.44,
        review_threshold: float = 0.35,
    ) -> Dict[str, Any]:
        """Matches a newly processed photo's faces against all active enrolled guests in the event."""
        client = self.get_client()
        if client is not None:
            try:
                res = client.rpc(
                    "match_photo_against_enrollments",
                    {
                        "p_photo_id": photo_id,
                        "p_event_id": event_id,
                        "p_auto_threshold": auto_threshold,
                        "p_review_threshold": review_threshold,
                    },
                ).execute()
                return res.data or {"success": True, "photo_id": photo_id, "matches_count": 0}
            except Exception as e:
                logger.warning("match_photo_against_enrollments_failed", photo_id=photo_id, error=str(e))
                return {"success": False, "photo_id": photo_id, "error": str(e)}

        photo_faces = [
            f for f in self._mock_faces
            if f.get("photo_id") == photo_id and f.get("event_id") == event_id and f.get("matchable", True)
        ]
        by_enrollment: Dict[str, List[List[float]]] = {}
        for emb in self._mock_enrollment_embeddings:
            if emb.get("event_id") == event_id:
                enr_id = str(emb.get("enrollment_id") or "")
                vec = emb.get("embedding") or []
                if enr_id and vec:
                    by_enrollment.setdefault(enr_id, []).append(vec)

        matched = 0
        for enr_id, refs in by_enrollment.items():
            best_sim = -1.0
            best_face = None
            for face in photo_faces:
                f_vec = face.get("embedding") or []
                for g_vec in refs:
                    dot = sum(a * b for a, b in zip(f_vec, g_vec))
                    sim = max(0.0, min(1.0, dot))
                    if sim > best_sim:
                        best_sim = sim
                        best_face = face
            if best_face is not None and best_sim >= review_threshold:
                status = "auto" if best_sim >= auto_threshold else "review"
                self._mock_matches = [
                    m for m in self._mock_matches
                    if not (m.get("enrollment_id") == enr_id and m.get("photo_id") == photo_id)
                ]
                self._mock_matches.append(
                    {
                        "enrollment_id": enr_id,
                        "photo_id": photo_id,
                        "face_id": best_face.get("id", "face-mock"),
                        "event_id": event_id,
                        "similarity": round(best_sim, 4),
                        "status": status,
                        "source": "automatic",
                    }
                )
                matched += 1
        return {"success": True, "photo_id": photo_id, "event_id": event_id, "matches_count": matched}

    def enqueue_mock_job(self, job_dict: Dict[str, Any]):
        """Helper for testing and local development simulation"""
        self._mock_jobs_queue.append(job_dict)


# Global job engine singleton
job_engine = JobEngine()
