"""
Storage Service for FaceFind Worker
Handles downloading photo originals from Supabase Storage private 'originals' bucket.
"""
from typing import Optional, Any, Dict
from app.config import settings

try:
    import structlog
    logger = structlog.get_logger(__name__)
except ImportError:
    import logging
    logger = logging.getLogger(__name__)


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

    def put_mock_photo(self, storage_path: str, data: bytes, bucket: str = "originals"):
        """Stores mock photo bytes for unit and integration testing."""
        clean_path = storage_path
        if clean_path.startswith(f"{bucket}/"):
            clean_path = clean_path[len(bucket) + 1:]
        self._mock_storage[clean_path] = data


storage_service = StorageService()
