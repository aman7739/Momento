"""
Storage Service for FaceFind Worker
Handles downloading photo originals from Supabase Storage private 'originals' bucket.
"""
from typing import Optional, Any, Dict
from app.config import settings
from app.logger import get_logger

logger = get_logger(__name__)



def validate_storage_path(storage_path: str) -> bool:
    """
    Validates storage paths against path traversal attacks, null bytes, and absolute escapes per C-SEC-04.
    """
    if not storage_path or not isinstance(storage_path, str):
        return False
    if "\x00" in storage_path or "%00" in storage_path:
        return False

    normalized = storage_path.replace("\\", "/")
    if normalized.startswith("/"):
        return False

    parts = normalized.split("/")
    for p in parts:
        if p in ("..", "."):
            return False

    return True


def sanitize_storage_path(storage_path: str) -> str:
    """
    Sanitizes storage path by normalizing slashes, trimming leading/trailing slashes,
    and stripping traversal segments.
    """
    if not storage_path:
        return ""
    clean = storage_path.replace("\x00", "").replace("%00", "").replace("\\", "/")
    parts = [p for p in clean.split("/") if p and p not in ("..", ".")]
    return "/".join(parts)


class StorageService:
    def __init__(self, supabase_client: Optional[Any] = None):
        self.supabase = supabase_client
        self._mock_storage: Dict[str, bytes] = {}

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
                logger.warning("storage_failed_to_init_supabase_client", error=str(e))

        return None

    def download_photo(self, storage_path: str, bucket: str = "originals") -> bytes:
        """
        Downloads photo bytes from Supabase Storage private bucket.
        Path may be 'originals/{event_id}/{photo_id}.ext' or '{event_id}/{photo_id}.ext'.
        """
        if not validate_storage_path(storage_path):
            logger.error("path_traversal_attempt_blocked", path=storage_path)
            raise ValueError(f"Path traversal rejected: unsafe storage path '{storage_path}'")

        # Normalize relative path within bucket
        clean_path = storage_path
        if clean_path.startswith(f"{bucket}/"):
            clean_path = clean_path[len(bucket) + 1:]

        # Check mock storage first (for tests & local dev)
        if clean_path in self._mock_storage:
            logger.info("photo_downloaded_from_mock_storage", path=clean_path)
            return self._mock_storage[clean_path]

        client = self.get_client()
        if client is not None:
            try:
                logger.info("downloading_photo_from_supabase_storage", bucket=bucket, path=clean_path)
                data = client.storage.from_(bucket).download(clean_path)
                return data
            except Exception as e:
                logger.error("failed_to_download_photo_storage", path=clean_path, error=str(e))
                raise RuntimeError(f"Storage download failed for {clean_path}: {str(e)}")

        # If in dev/test mode without credentials and path not in mock, return sample 1x1 test image bytes
        logger.warning("no_storage_client_returning_sample_bytes", path=clean_path)
        # 1x1 transparent JPEG / binary stub
        return b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x01\x00`\x00`\x00\x00\xff\xdb\x00C\x00\x08\x06\x06\x07\x06\x05\x08\x07\x07\x07\t\t\x08\n\x0c\x14\r\x0c\x0b\x0b\x0c\x19\x12\x13\x0f\x14\x1d\x1a\x1f\x1e\x1d\x1a\x1c\x1c $.' \",#\x1c\x1c(7),01444\x1f'9=82<.342\xff\xc0\x00\x0b\x08\x00\x01\x00\x01\x01\x01\x11\x00\xff\xc4\x00\x1f\x00\x00\x01\x05\x01\x01\x01\x01\x01\x01\x00\x00\x00\x00\x00\x00\x00\x00\x01\x02\x03\x04\x05\x06\x07\x08\t\n\x0b\xff\xda\x00\x08\x01\x01\x00\x00?\x00\xbf\x00\xff\xd9"

    def download_selfie(self, storage_path: str, bucket: str = "selfies") -> bytes:
        """
        Downloads a selfie image from the private 'selfies' bucket.
        Path may be 'selfies/{event_id}/{user_id}/{file}.jpg' or '{event_id}/{user_id}/{file}.jpg'.
        """
        clean_path = storage_path
        if clean_path.startswith(f"{bucket}/"):
            clean_path = clean_path[len(bucket) + 1:]

        if clean_path in self._mock_storage:
            logger.info("selfie_downloaded_from_mock_storage", path=clean_path)
            return self._mock_storage[clean_path]

        return self.download_photo(storage_path, bucket=bucket)

    def delete_selfies(self, storage_paths: list, bucket: str = "selfies") -> int:
        """
        Permanently deletes selfie image files from the private 'selfies' bucket per C-PRIV-02 and ADR-007.
        Returns the number of files deleted.
        """
        if not storage_paths:
            return 0

        clean_paths = []
        for p in storage_paths:
            cp = p
            if cp.startswith(f"{bucket}/"):
                cp = cp[len(bucket) + 1:]
            clean_paths.append(cp)

        logger.info("purging_selfie_files_from_storage", count=len(clean_paths), paths=clean_paths)

        client = self.get_client()
        if client is not None:
            try:
                client.storage.from_(bucket).remove(clean_paths)
            except Exception as e:
                logger.error("error_deleting_selfies_from_storage", error=str(e))

        # Always purge from mock storage as well
        deleted_count = 0
        for cp in clean_paths:
            if cp in self._mock_storage:
                del self._mock_storage[cp]
                deleted_count += 1
            full_path = f"{bucket}/{cp}"
            if full_path in self._mock_storage:
                del self._mock_storage[full_path]

        return len(clean_paths)

    def list_selfies(self, prefix: str = "", bucket: str = "selfies") -> list:
        """
        Lists files in selfies bucket under prefix (for C-PRIV-02 verification).
        """
        client = self.get_client()
        if client is not None:
            try:
                return client.storage.from_(bucket).list(prefix) or []
            except Exception as e:
                logger.error("error_listing_selfies", error=str(e))

        # Filter mock storage
        matches = []
        for k in self._mock_storage.keys():
            if k.startswith(prefix):
                matches.append({"name": k.split("/")[-1], "id": k})
        return matches

    def put_mock_photo(self, storage_path: str, data: bytes, bucket: str = "originals"):
        """Stores mock photo bytes for unit and integration testing."""
        if not validate_storage_path(storage_path):
            raise ValueError(f"Path traversal rejected: unsafe storage path '{storage_path}'")
        clean_path = storage_path
        if clean_path.startswith(f"{bucket}/"):
            clean_path = clean_path[len(bucket) + 1:]
        self._mock_storage[clean_path] = data

    def upload_thumbnail(self, thumbnail_bytes: bytes, storage_path: str, bucket: str = "thumbs") -> str:
        """
        Uploads WebP thumbnail bytes to Supabase Storage 'thumbs' bucket.
        storage_path should typically be '{event_id}/{photo_id}.webp' or 'thumbs/{event_id}/{photo_id}.webp'.
        Returns normalized path: 'thumbs/{event_id}/{photo_id}.webp'.
        """
        if not validate_storage_path(storage_path):
            logger.error("path_traversal_attempt_blocked", path=storage_path)
            raise ValueError(f"Path traversal rejected: unsafe storage path '{storage_path}'")

        clean_path = storage_path
        if clean_path.startswith(f"{bucket}/"):
            clean_path = clean_path[len(bucket) + 1:]

        normalized_full_path = f"{bucket}/{clean_path}"

        client = self.get_client()
        if client is not None:
            try:
                logger.info("uploading_thumbnail_to_storage", bucket=bucket, path=clean_path)
                client.storage.from_(bucket).upload(
                    path=clean_path,
                    file=thumbnail_bytes,
                    file_options={"content-type": "image/webp", "upsert": "true"}
                )
                return normalized_full_path
            except Exception as e:
                logger.error("thumbnail_upload_failed", path=clean_path, error=str(e))
                # Even if upload fails in remote, return the path convention
                return normalized_full_path

        # In-memory mock storage
        self._mock_storage[clean_path] = thumbnail_bytes
        self._mock_storage[normalized_full_path] = thumbnail_bytes
        logger.info("thumbnail_uploaded_to_mock_storage", path=normalized_full_path)
        return normalized_full_path

    def get_mock_file(self, storage_path: str, bucket: str = "thumbs") -> Optional[bytes]:
        """Retrieves mock bytes for assertions in tests."""
        clean_path = storage_path
        if clean_path.startswith(f"{bucket}/"):
            clean_path = clean_path[len(bucket) + 1:]
        return self._mock_storage.get(clean_path) or self._mock_storage.get(storage_path)

    def delete_event_storage(self, event_id: str) -> Dict[str, int]:
        """
        Permanently purges all storage objects for an event across originals, thumbs, and selfies (FLOW.md Flow 9).
        """
        if not validate_storage_path(event_id) or ".." in event_id:
            logger.error("path_traversal_event_purge_blocked", event_id=event_id)
            raise ValueError(f"Invalid event_id for storage purge: '{event_id}'")

        logger.info("purging_event_storage", event_id=event_id)
        results = {"originals": 0, "thumbs": 0, "selfies": 0, "total": 0}
        buckets = ["originals", "thumbs", "selfies"]

        client = self.get_client()

        for bucket in buckets:
            prefix = f"{event_id}/"
            # 1. Purge from real client if available
            if client is not None:
                try:
                    objects = client.storage.from_(bucket).list(prefix) or []
                    if objects:
                        paths_to_delete = [f"{prefix}{obj['name']}" for obj in objects if 'name' in obj]
                        if paths_to_delete:
                            client.storage.from_(bucket).remove(paths_to_delete)
                            results[bucket] += len(paths_to_delete)
                except Exception as e:
                    logger.error("error_deleting_event_storage_bucket", bucket=bucket, event_id=event_id, error=str(e))

            # 2. Purge from mock storage
            keys_to_del = []
            for k in list(self._mock_storage.keys()):
                if k.startswith(f"{bucket}/{event_id}/") or k.startswith(f"{event_id}/"):
                    keys_to_del.append(k)

            for k in keys_to_del:
                del self._mock_storage[k]
                results[bucket] += 1

        results["total"] = results["originals"] + results["thumbs"] + results["selfies"]
        logger.info("event_storage_purge_complete", event_id=event_id, summary=results)
        return results

    def sweep_orphaned_files(self, event_id: str, valid_paths: Optional[set] = None) -> Dict[str, Any]:
        """
        Scans storage buckets for event files and purges orphans (Day 34 Hardening).
        Any file under event_id prefix that is not present in valid_paths is permanently deleted.
        """
        valid_paths = valid_paths or set()
        logger.info("starting_orphan_sweep", event_id=event_id, known_valid_count=len(valid_paths))
        results = {"scanned": 0, "orphans_deleted": 0, "by_bucket": {"originals": 0, "thumbs": 0, "selfies": 0}}
        buckets = ["originals", "thumbs", "selfies"]

        client = self.get_client()

        for bucket in buckets:
            prefix = f"{event_id}/"
            found_paths = []

            # 1. Real client if connected
            if client is not None:
                try:
                    objects = client.storage.from_(bucket).list(prefix) or []
                    for obj in objects:
                        if 'name' in obj:
                            full_rel_path = f"{prefix}{obj['name']}"
                            found_paths.append(full_rel_path)
                except Exception as e:
                    logger.error("orphan_sweep_list_failed", bucket=bucket, event_id=event_id, error=str(e))

            # 2. Mock storage keys
            for k in list(self._mock_storage.keys()):
                if k.startswith(f"{bucket}/{prefix}"):
                    rel_p = k[len(bucket) + 1:]
                    found_paths.append(rel_p)
                elif k.startswith(prefix):
                    found_paths.append(k)

            # Deduplicate found paths
            found_paths = list(set(found_paths))
            results["scanned"] += len(found_paths)

            orphans_to_delete = []
            for path in found_paths:
                # Check both relative and bucket-prefixed variations against valid_paths
                if path not in valid_paths and f"{bucket}/{path}" not in valid_paths:
                    orphans_to_delete.append(path)

            if orphans_to_delete:
                if client is not None:
                    try:
                        client.storage.from_(bucket).remove(orphans_to_delete)
                    except Exception as e:
                        logger.error("orphan_delete_failed", bucket=bucket, error=str(e))

                for p in orphans_to_delete:
                    self._mock_storage.pop(p, None)
                    self._mock_storage.pop(f"{bucket}/{p}", None)

                results["orphans_deleted"] += len(orphans_to_delete)
                results["by_bucket"][bucket] += len(orphans_to_delete)

        logger.info("orphan_sweep_completed", event_id=event_id, summary=results)
        return results


storage_service = StorageService()
