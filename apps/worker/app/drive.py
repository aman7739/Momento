"""
Google Drive API v3 Client & Image Verification for Momento Worker (ADR-009).
- Strict drive.google.com folder URL parsing (SSRF defense).
- Paginated folder listing with 5-category file classification (never silently skips).
- Streaming download with 50 MB size cap, Content-Type verification, Pillow decode integrity check,
  and authoritative byte-level SHA-256 hashing.
"""
from collections import deque
from dataclasses import dataclass, field
import hashlib
import io
import re
import time
from typing import Dict, List, Optional, Set, Tuple
from urllib.parse import parse_qs, urlparse

from app.config import settings
from app.logger import get_logger

logger = get_logger(__name__)

try:
    import httpx
    HAS_HTTPX = True
except ImportError:
    httpx = None  # type: ignore
    HAS_HTTPX = False

try:
    from PIL import Image
    HAS_PIL = True
except ImportError:
    Image = None  # type: ignore
    HAS_PIL = False

DRIVE_FOLDER_MIME = "application/vnd.google-apps.folder"
SUPPORTED_DRIVE_MIMES = {
    "image/jpeg": "JPEG",
    "image/png": "PNG",
    "image/webp": "WEBP",
}
PIL_FORMAT_TO_MIME = {
    "JPEG": "image/jpeg",
    "PNG": "image/png",
    "WEBP": "image/webp",
}

_FOLDER_ID_RE = re.compile(r"^[A-Za-z0-9_-]{10,128}$")
_FOLDER_PATH_RE = re.compile(r"^/drive/(?:u/\d+/)?(?:mobile/)?folders/([A-Za-z0-9_-]{10,128})")


class DriveAccessError(RuntimeError):
    """Raised when the Drive folder is private, missing, or API credentials are invalid."""


class DriveRateLimitError(RuntimeError):
    """Raised when Google Drive rate limits persist after retries."""


class DriveOversizedError(RuntimeError):
    """Raised when a Drive image exceeds the 50 MB limit."""


class DriveDownloadError(RuntimeError):
    """Raised when an individual Drive file download or integrity check fails."""


@dataclass
class DriveFileMetadata:
    file_id: str
    name: str
    mime_type: str
    size_bytes: Optional[int] = None
    sha256_checksum: Optional[str] = None


@dataclass
class DriveSkippedItem:
    name: str
    reason: str
    category: str
    file_id: Optional[str] = None
    size_bytes: Optional[int] = None

    def to_dict(self) -> Dict[str, object]:
        payload: Dict[str, object] = {
            "name": self.name,
            "reason": self.reason,
            "category": self.category,
        }
        if self.size_bytes is not None:
            payload["size_bytes"] = self.size_bytes
        return payload


@dataclass
class DriveListResult:
    accepted: List[DriveFileMetadata] = field(default_factory=list)
    unsupported: List[DriveSkippedItem] = field(default_factory=list)
    oversized: List[DriveSkippedItem] = field(default_factory=list)
    total_scanned: int = 0
    truncated_at_limit: bool = False


@dataclass
class VerifiedDriveImage:
    file_id: str
    filename: str
    mime_type: str
    image_bytes: bytes
    sha256_hash: str
    width: int
    height: int


def parse_drive_folder_id(url_or_id: str) -> str:
    """
    Extracts and validates a Google Drive folder ID strictly from https://drive.google.com/ URLs.
    Rejects arbitrary external URLs / SSRF targets.
    """
    raw = (url_or_id or "").strip()
    if not raw:
        raise ValueError("Google Drive folder link is required")

    if _FOLDER_ID_RE.match(raw):
        return raw

    parsed = urlparse(raw)
    if parsed.scheme.lower() != "https" or parsed.netloc.lower() != "drive.google.com":
        raise ValueError("Invalid URL: only https://drive.google.com/ folder links are supported")

    path_match = _FOLDER_PATH_RE.match(parsed.path)
    if path_match:
        return path_match.group(1)

    if parsed.path in ("/open", "/folderview"):
        qs = parse_qs(parsed.query)
        candidate = (qs.get("id") or [""])[0].strip()
        if _FOLDER_ID_RE.match(candidate):
            return candidate

    raise ValueError("Could not extract a valid Google Drive folder ID from the URL")


def sanitize_drive_filename(name: Optional[str], fallback_id: str, mime_type: str) -> str:
    ext = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}.get(mime_type, "jpg")
    clean = re.sub(r'[\r\n"\\/]+', "_", (name or "").strip())
    clean = re.sub(r"[^\x20-\x7E]", "_", clean).strip()
    if not clean:
        return f"drive_{fallback_id[:8]}.{ext}"
    return clean[:180]


def _detect_magic_mime(data: bytes) -> Optional[str]:
    if len(data) >= 3 and data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if len(data) >= 8 and data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def verify_downloaded_image(
    raw_bytes: bytes,
    declared_mime: Optional[str],
    filename: str,
    file_id: str,
    max_bytes: int,
) -> Tuple[str, int, int, str]:
    """
    Verifies downloaded image bytes:
    1. Non-empty and <= max_bytes
    2. Magic-byte / Pillow decoded image format in {JPEG, PNG, WEBP}
    3. Non-truncated full pixel decode
    4. Authoritative SHA-256 computed from raw_bytes
    Returns (verified_mime, width, height, sha256_hex).
    """
    if not raw_bytes:
        raise DriveDownloadError(f"Downloaded file '{filename}' is empty (0 bytes)")
    if len(raw_bytes) > max_bytes:
        mb = len(raw_bytes) / (1024 * 1024)
        raise DriveOversizedError(f"'{filename}' is {mb:.1f} MB, exceeding the 50 MB limit")

    magic_mime = _detect_magic_mime(raw_bytes)
    if not magic_mime:
        raise DriveDownloadError(
            f"'{filename}' failed image signature verification (declared MIME: {declared_mime or 'unknown'})"
        )

    width = 0
    height = 0
    verified_mime = magic_mime

    if HAS_PIL and Image is not None:
        try:
            with Image.open(io.BytesIO(raw_bytes)) as probe:
                probe.verify()
            with Image.open(io.BytesIO(raw_bytes)) as img:
                fmt = (img.format or "").upper()
                if fmt not in PIL_FORMAT_TO_MIME:
                    raise DriveDownloadError(f"'{filename}' has unsupported decoded format '{fmt}'")
                img.load()
                width, height = img.size
                verified_mime = PIL_FORMAT_TO_MIME[fmt]
        except DriveDownloadError:
            raise
        except Exception as exc:
            raise DriveDownloadError(f"'{filename}' is corrupted or truncated: {exc}") from exc

    if width < 0 or height < 0:
        raise DriveDownloadError(f"'{filename}' has invalid dimensions ({width}x{height})")

    sha256_hex = hashlib.sha256(raw_bytes).hexdigest()
    return verified_mime, width, height, sha256_hex


class GoogleDriveClient:
    """HTTP client for reading 'Anyone with the link (Viewer)' Google Drive folders via Drive API v3."""

    BASE_URL = "https://www.googleapis.com/drive/v3"

    def __init__(
        self,
        api_key: Optional[str] = None,
        max_file_bytes: Optional[int] = None,
        max_files: Optional[int] = None,
        http_client: Optional[object] = None,
    ):
        self.api_key = api_key if api_key is not None else settings.GOOGLE_DRIVE_API_KEY
        self.max_file_bytes = max_file_bytes or settings.DRIVE_IMPORT_MAX_FILE_BYTES
        self.max_files = max_files or settings.DRIVE_IMPORT_MAX_FILES
        self._http_client = http_client

    def _ensure_api_key(self) -> str:
        if not self.api_key:
            raise DriveAccessError(
                "GOOGLE_DRIVE_API_KEY is not configured on the worker."
            )
        return self.api_key

    def _request_with_retry(self, method: str, url: str, params: Dict[str, object], stream: bool = False):
        if not HAS_HTTPX or httpx is None:
            raise RuntimeError("httpx dependency is required for Google Drive API requests")

        client = self._http_client
        owns_client = client is None
        if owns_client:
            client = httpx.Client(timeout=httpx.Timeout(30.0, connect=10.0), follow_redirects=True)

        max_attempts = 3
        try:
            for attempt in range(max_attempts):
                if stream:
                    req = client.build_request(method, url, params=params)
                    resp = client.send(req, stream=True)
                else:
                    resp = client.request(method, url, params=params)

                if resp.status_code not in (429, 502, 503):
                    return resp, client if owns_client else None

                if stream:
                    resp.close()
                if attempt < max_attempts - 1:
                    time.sleep(0.5 * (2 ** attempt))
                else:
                    return resp, client if owns_client else None
        except Exception:
            if owns_client and client is not None:
                client.close()
            raise

    def list_folder_images(
        self,
        folder_id: str,
        include_subfolders: bool = False,
        max_files: Optional[int] = None,
    ) -> DriveListResult:
        """
        Lists files in a shared Google Drive folder with pagination and 5-category classification.
        """
        api_key = self._ensure_api_key()
        cap = max_files or self.max_files
        result = DriveListResult()

        folders_queue: deque[str] = deque([folder_id])
        visited_folders: Set[str] = set()

        while folders_queue:
            current_folder = folders_queue.popleft()
            if current_folder in visited_folders:
                continue
            visited_folders.add(current_folder)

            page_token: Optional[str] = None
            while True:
                params: Dict[str, object] = {
                    "q": f"'{current_folder}' in parents and trashed = false",
                    "fields": "nextPageToken,files(id,name,mimeType,size,sha256Checksum)",
                    "pageSize": 1000,
                    "supportsAllDrives": "true",
                    "includeItemsFromAllDrives": "true",
                    "orderBy": "name",
                    "key": api_key,
                }
                if page_token:
                    params["pageToken"] = page_token

                resp, owned_client = self._request_with_retry("GET", f"{self.BASE_URL}/files", params=params)
                try:
                    if resp.status_code in (401, 403, 404):
                        raise DriveAccessError(
                            "Google Drive folder is private, restricted, or not found. "
                            "Set sharing to 'Anyone with the link (Viewer)' and try again."
                        )
                    if resp.status_code in (429, 503):
                        raise DriveRateLimitError("Google Drive API rate limit reached while listing folder.")
                    if resp.status_code >= 400:
                        raise DriveAccessError(f"Google Drive API error (HTTP {resp.status_code}) while listing folder.")

                    data = resp.json()
                finally:
                    if owned_client is not None:
                        owned_client.close()

                for entry in data.get("files", []):
                    file_id = str(entry.get("id") or "").strip()
                    name = str(entry.get("name") or file_id or "unnamed")
                    mime = str(entry.get("mimeType") or "").lower().strip()

                    if mime == DRIVE_FOLDER_MIME:
                        if include_subfolders and file_id and file_id not in visited_folders:
                            folders_queue.append(file_id)
                        continue

                    result.total_scanned += 1
                    raw_size = entry.get("size")
                    size_bytes: Optional[int] = None
                    if raw_size is not None:
                        try:
                            size_bytes = int(raw_size)
                        except (TypeError, ValueError):
                            size_bytes = None

                    if mime not in SUPPORTED_DRIVE_MIMES:
                        result.unsupported.append(
                            DriveSkippedItem(
                                name=name,
                                reason=f"Unsupported format ({mime or 'unknown'}) — only JPEG, PNG, and WebP are supported",
                                category="unsupported_format",
                                file_id=file_id,
                                size_bytes=size_bytes,
                            )
                        )
                        continue

                    if size_bytes is not None and (size_bytes <= 0 or size_bytes > self.max_file_bytes):
                        reason = (
                            "Empty file (0 bytes)"
                            if size_bytes <= 0
                            else f"Exceeded 50 MB limit ({size_bytes / (1024 * 1024):.1f} MB)"
                        )
                        result.oversized.append(
                            DriveSkippedItem(
                                name=name,
                                reason=reason,
                                category="oversized",
                                file_id=file_id,
                                size_bytes=size_bytes,
                            )
                        )
                        continue

                    if len(result.accepted) >= cap:
                        result.truncated_at_limit = True
                        continue

                    result.accepted.append(
                        DriveFileMetadata(
                            file_id=file_id,
                            name=sanitize_drive_filename(name, file_id, mime),
                            mime_type=mime,
                            size_bytes=size_bytes,
                            sha256_checksum=entry.get("sha256Checksum"),
                        )
                    )

                page_token = data.get("nextPageToken")
                if not page_token:
                    break

        return result

    def download_and_verify_image(self, file_meta: DriveFileMetadata) -> VerifiedDriveImage:
        """
        Streams original image bytes from Google Drive API v3 (alt=media), enforces <= 50 MB,
        rejects HTML interstitials, validates Pillow decode integrity, and computes SHA-256.
        """
        api_key = self._ensure_api_key()
        url = f"{self.BASE_URL}/files/{file_meta.file_id}"
        params = {
            "alt": "media",
            "supportsAllDrives": "true",
            "key": api_key,
        }

        resp, owned_client = self._request_with_retry("GET", url, params=params, stream=True)
        try:
            if resp.status_code in (401, 403, 404):
                raise DriveDownloadError(
                    f"'{file_meta.name}' is unavailable or download-restricted on Google Drive (HTTP {resp.status_code})"
                )
            if resp.status_code in (429, 503):
                raise DriveRateLimitError(f"Rate-limited by Google Drive downloading '{file_meta.name}'")
            if resp.status_code >= 400:
                raise DriveDownloadError(
                    f"Download failed for '{file_meta.name}' (HTTP {resp.status_code})"
                )

            content_type = (resp.headers.get("content-type") or "").split(";")[0].strip().lower()
            if content_type.startswith("text/") or content_type == "application/json":
                raise DriveDownloadError(
                    f"'{file_meta.name}' returned non-image response ({content_type})"
                )

            cl_header = resp.headers.get("content-length")
            if cl_header:
                try:
                    cl = int(cl_header)
                    if cl <= 0:
                        raise DriveDownloadError(f"'{file_meta.name}' is empty (0 bytes)")
                    if cl > self.max_file_bytes:
                        raise DriveOversizedError(
                            f"'{file_meta.name}' is {cl / (1024 * 1024):.1f} MB, exceeding the 50 MB limit"
                        )
                except ValueError:
                    pass

            buf = io.BytesIO()
            total_read = 0
            for chunk in resp.iter_bytes(chunk_size=262144):
                if not chunk:
                    continue
                total_read += len(chunk)
                if total_read > self.max_file_bytes:
                    raise DriveOversizedError(
                        f"'{file_meta.name}' exceeded the 50 MB size limit during download"
                    )
                buf.write(chunk)

            raw_bytes = buf.getvalue()
        finally:
            resp.close()
            if owned_client is not None:
                owned_client.close()

        verified_mime, width, height, sha256_hex = verify_downloaded_image(
            raw_bytes=raw_bytes,
            declared_mime=content_type or file_meta.mime_type,
            filename=file_meta.name,
            file_id=file_meta.file_id,
            max_bytes=self.max_file_bytes,
        )

        return VerifiedDriveImage(
            file_id=file_meta.file_id,
            filename=sanitize_drive_filename(file_meta.name, file_meta.file_id, verified_mime),
            mime_type=verified_mime,
            image_bytes=raw_bytes,
            sha256_hash=sha256_hex,
            width=width,
            height=height,
        )
