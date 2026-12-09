"""
Activity and in-flight marker tracking for EC2 auto-stop safety (Phase 3).

Maintains two files inside WORKER_DATA_DIR (default /data, mounted to /var/lib/momento):
- last_activity: touched only on startup and when >= 1 job is claimed/finished
  (never on empty polls or /health).
- in_flight: maintained with a periodic heartbeat while a claimed batch is running,
  removed when the batch finishes, and cleared on startup if stale from a crash.
"""
from contextlib import contextmanager
from datetime import datetime, timezone
import os
from pathlib import Path
import threading
from typing import Iterator, Optional

from app.config import settings
from app.logger import get_logger

logger = get_logger(__name__)


class ActivityTracker:
    """Tracks worker activity and active batch execution via marker files."""

    def __init__(
        self,
        data_dir: Optional[str] = None,
        heartbeat_seconds: Optional[float] = None,
    ):
        self._data_dir_override = data_dir
        self._heartbeat_override = heartbeat_seconds

    @property
    def data_dir(self) -> Path:
        return Path(self._data_dir_override or settings.WORKER_DATA_DIR)

    @property
    def heartbeat_seconds(self) -> float:
        if self._heartbeat_override is not None:
            return self._heartbeat_override
        return settings.WORKER_IN_FLIGHT_HEARTBEAT_SECONDS

    @property
    def last_activity_path(self) -> Path:
        return self.data_dir / "last_activity"

    @property
    def in_flight_path(self) -> Path:
        return self.data_dir / "in_flight"

    def _touch_marker(self, path: Path, content: str) -> bool:
        try:
            self.data_dir.mkdir(parents=True, exist_ok=True)
            path.write_text(content, encoding="utf-8")
            os.utime(path, None)
            return True
        except OSError as exc:
            logger.warning("activity_marker_write_failed", path=str(path), error=str(exc))
            return False

    def touch_last_activity(self, reason: str = "activity") -> bool:
        """Updates last_activity timestamp and mtime."""
        now_iso = datetime.now(timezone.utc).isoformat()
        return self._touch_marker(
            self.last_activity_path,
            f"updated_at={now_iso}\nreason={reason}\npid={os.getpid()}\n",
        )

    def touch_in_flight(self, job_count: int = 0) -> bool:
        """Creates or refreshes the in_flight marker timestamp and mtime."""
        now_iso = datetime.now(timezone.utc).isoformat()
        return self._touch_marker(
            self.in_flight_path,
            f"updated_at={now_iso}\njobs={job_count}\npid={os.getpid()}\n",
        )

    def clear_in_flight(self) -> bool:
        """Removes the in_flight marker if it exists."""
        try:
            self.in_flight_path.unlink(missing_ok=True)
            return True
        except OSError as exc:
            logger.warning(
                "in_flight_marker_clear_failed",
                path=str(self.in_flight_path),
                error=str(exc),
            )
            return False

    @contextmanager
    def track_in_flight(
        self,
        job_count: int,
        heartbeat_seconds: Optional[float] = None,
    ) -> Iterator[None]:
        """Maintains in_flight with a periodic heartbeat while a batch executes."""
        interval = max(
            0.05,
            heartbeat_seconds if heartbeat_seconds is not None else self.heartbeat_seconds,
        )
        stop_event = threading.Event()
        self.touch_in_flight(job_count=job_count)

        def _heartbeat_loop() -> None:
            while not stop_event.wait(timeout=interval):
                self.touch_in_flight(job_count=job_count)

        hb_thread = threading.Thread(
            target=_heartbeat_loop,
            name="momento-in-flight-heartbeat",
            daemon=True,
        )
        hb_thread.start()
        try:
            yield
        finally:
            stop_event.set()
            hb_thread.join(timeout=2.0)
            self.clear_in_flight()


activity_tracker = ActivityTracker()
