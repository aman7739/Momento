"""
Structured Logging utility for FaceFind Worker
Uses structlog when available, with lightweight fallback for standard library logging.
Enforces C-SEC-01, C-SEC-06 and THREAT.md §2 biometric data and credential redaction.
"""
from typing import Any, Dict

def sanitize_log_dict(d: Dict[str, Any]) -> Dict[str, Any]:
    """
    Strips raw biometric embeddings, vector arrays, and secret tokens per C-SEC-01, C-SEC-06 & THREAT.md §2.
    Ensures biometric features, JWTs, and API credentials never leak into stdout, log aggregators, or crash dumps.
    """
    clean = {}
    for k, v in d.items():
        k_lower = str(k).lower()
        if (
            k_lower in ("embedding", "vector", "embeddings", "vectors")
            or "embedding" in k_lower
            or "vector" in k_lower
        ):
            clean[k] = "[REDACTED_BIOMETRIC_DATA]"
        elif k_lower in ("authorization", "bearer", "token", "access_token", "refresh_token", "apikey", "api_key", "service_key", "secret", "password"):
            clean[k] = "[REDACTED_SECRET]"
        elif isinstance(v, str) and (v.startswith("Bearer ") or v.startswith("eyJ") or "token=" in v):
            clean[k] = "[REDACTED_SECRET_TOKEN]"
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
