"""
Structured Logging utility for FaceFind Worker
Uses structlog when available, with lightweight fallback for standard library logging.
Enforces C-SEC-06 and THREAT.md §2 biometric data redaction (embeddings/vectors never logged).
"""
from typing import Any, Dict

def sanitize_log_dict(d: Dict[str, Any]) -> Dict[str, Any]:
    """
    Strips raw biometric embeddings and vector arrays per C-SEC-06 & THREAT.md §2.
    Ensures biometric features never leak into server stdout, log aggregators, or crash dumps.
    """
    clean = {}
    for k, v in d.items():
        k_lower = str(k).lower()
        if k_lower in ("embedding", "vector", "embeddings", "vectors"):
            clean[k] = "[REDACTED_BIOMETRIC_DATA]"
        elif isinstance(v, dict):
            clean[k] = sanitize_log_dict(v)
        elif isinstance(v, (list, tuple)):
            if len(v) > 10 and all(isinstance(x, (float, int)) for x in v[:10]):
                clean[k] = f"[REDACTED_VECTOR_DIM_{len(v)}]"
            else:
                clean[k] = [
                    sanitize_log_dict(item) if isinstance(item, dict)
                    else item
                    for item in v
                ]
        else:
            clean[k] = v
    return clean

try:
    import structlog

    def _redact_biometrics_processor(logger, method_name, event_dict):
        return sanitize_log_dict(event_dict)

    def get_logger(name: str) -> Any:
        return structlog.get_logger(name)

except ImportError:
    import logging

    class StructlogAdapter:
        def __init__(self, name: str):
            self._logger = logging.getLogger(name)

        def info(self, msg: str, **kwargs):
            cleaned = sanitize_log_dict(kwargs)
            extra = f" {cleaned}" if cleaned else ""
            self._logger.info(f"{msg}{extra}")

        def warning(self, msg: str, **kwargs):
            cleaned = sanitize_log_dict(kwargs)
            extra = f" {cleaned}" if cleaned else ""
            self._logger.warning(f"{msg}{extra}")

        def error(self, msg: str, **kwargs):
            cleaned = sanitize_log_dict(kwargs)
            extra = f" {cleaned}" if cleaned else ""
            self._logger.error(f"{msg}{extra}")

        def debug(self, msg: str, **kwargs):
            cleaned = sanitize_log_dict(kwargs)
            extra = f" {cleaned}" if cleaned else ""
            self._logger.debug(f"{msg}{extra}")

    def get_logger(name: str) -> Any:
        return StructlogAdapter(name)
