"""
Structured Logging utility for FaceFind Worker
Uses structlog when available, with lightweight fallback for standard library logging.
"""
from typing import Any

try:
    import structlog

    def get_logger(name: str) -> Any:
        return structlog.get_logger(name)

except ImportError:
    import logging

    class StructlogAdapter:
        def __init__(self, name: str):
            self._logger = logging.getLogger(name)

        def info(self, msg: str, **kwargs):
            extra = f" {kwargs}" if kwargs else ""
            self._logger.info(f"{msg}{extra}")

        def warning(self, msg: str, **kwargs):
            extra = f" {kwargs}" if kwargs else ""
            self._logger.warning(f"{msg}{extra}")

        def error(self, msg: str, **kwargs):
            extra = f" {kwargs}" if kwargs else ""
            self._logger.error(f"{msg}{extra}")

        def debug(self, msg: str, **kwargs):
            extra = f" {kwargs}" if kwargs else ""
            self._logger.debug(f"{msg}{extra}")

    def get_logger(name: str) -> Any:
        return StructlogAdapter(name)
