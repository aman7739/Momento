import os
from typing import Optional

try:
    from pydantic_settings import BaseSettings, SettingsConfigDict

    class Settings(BaseSettings):
        SUPABASE_URL: str = "http://127.0.0.1:54321"
        SUPABASE_SERVICE_KEY: str = ""
        DATABASE_URL: str = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"

        PORT: int = 8000
        ENVIRONMENT: str = "development"
        LOG_LEVEL: str = "INFO"
        APP_VERSION: str = "1.0.0"

        MODEL_NAME: str = "buffalo_l"
        MODEL_VERSION: str = "insightface-buffalo_l-v1"
        DETECTION_SCORE_THRESHOLD: float = 0.50
        EMBEDDING_DIM: int = 512
        DETECTION_INPUT_SIZE: int = 640

        # Matching thresholds calibrated per C-ML-01 & C-ML-02 (Week 6 / Day 37 & Day 40 Lock)
        MATCH_AUTO_ACCEPT_THRESHOLD: float = 0.44
        MATCH_REVIEW_THRESHOLD: float = 0.35
        MATCH_CALIBRATION_FILE: str = "data/benchmark/calibration_profile.json"

        WORKER_POLL_INTERVAL_SECONDS: float = 2.0
        WORKER_BATCH_SIZE: int = 4
        WORKER_MAX_JOB_ATTEMPTS: int = 3
        WORKER_STALE_JOB_CHECK_INTERVAL_SECONDS: float = 300.0
        WORKER_AUTO_START_POLLING: bool = True
        WORKER_DATA_DIR: str = "/data"
        WORKER_IN_FLIGHT_HEARTBEAT_SECONDS: float = 60.0

        # Google Drive Shareable Folder Import (ADR-009, server-side only)
        GOOGLE_DRIVE_API_KEY: str = ""
        DRIVE_IMPORT_MAX_FILES: int = 500
        DRIVE_IMPORT_MAX_FILE_BYTES: int = 52428800

        model_config = SettingsConfigDict(
            env_file=".env",
            env_file_encoding="utf-8",
            extra="ignore"
        )

    settings = Settings()

except ImportError:
    # Lightweight fallback for local environments without pydantic-settings
    class FallbackSettings:
        SUPABASE_URL: str = os.getenv("SUPABASE_URL", "http://127.0.0.1:54321")
        SUPABASE_SERVICE_KEY: str = os.getenv("SUPABASE_SERVICE_KEY", "")
        DATABASE_URL: str = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@127.0.0.1:54322/postgres")

        PORT: int = int(os.getenv("PORT", "8000"))
        ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")
        LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO")
        APP_VERSION: str = os.getenv("APP_VERSION", "1.0.0")

        MODEL_NAME: str = os.getenv("MODEL_NAME", "buffalo_l")
        MODEL_VERSION: str = os.getenv("MODEL_VERSION", "insightface-buffalo_l-v1")
        DETECTION_SCORE_THRESHOLD: float = float(os.getenv("DETECTION_SCORE_THRESHOLD", "0.50"))
        EMBEDDING_DIM: int = int(os.getenv("EMBEDDING_DIM", "512"))
        DETECTION_INPUT_SIZE: int = int(os.getenv("DETECTION_INPUT_SIZE", "640"))

        MATCH_AUTO_ACCEPT_THRESHOLD: float = float(os.getenv("MATCH_AUTO_ACCEPT_THRESHOLD", "0.44"))
        MATCH_REVIEW_THRESHOLD: float = float(os.getenv("MATCH_REVIEW_THRESHOLD", "0.35"))
        MATCH_CALIBRATION_FILE: str = os.getenv("MATCH_CALIBRATION_FILE", "data/benchmark/calibration_profile.json")

        WORKER_POLL_INTERVAL_SECONDS: float = float(os.getenv("WORKER_POLL_INTERVAL_SECONDS", "2.0"))
        WORKER_BATCH_SIZE: int = int(os.getenv("WORKER_BATCH_SIZE", "4"))
        WORKER_MAX_JOB_ATTEMPTS: int = int(os.getenv("WORKER_MAX_JOB_ATTEMPTS", "3"))
        WORKER_STALE_JOB_CHECK_INTERVAL_SECONDS: float = float(os.getenv("WORKER_STALE_JOB_CHECK_INTERVAL_SECONDS", "300.0"))
        WORKER_AUTO_START_POLLING: bool = os.getenv("WORKER_AUTO_START_POLLING", "true").lower() in ("true", "1", "yes")
        WORKER_DATA_DIR: str = os.getenv("WORKER_DATA_DIR", "/data")
        WORKER_IN_FLIGHT_HEARTBEAT_SECONDS: float = float(os.getenv("WORKER_IN_FLIGHT_HEARTBEAT_SECONDS", "60.0"))

        GOOGLE_DRIVE_API_KEY: str = os.getenv("GOOGLE_DRIVE_API_KEY", "")
        DRIVE_IMPORT_MAX_FILES: int = int(os.getenv("DRIVE_IMPORT_MAX_FILES", "500"))
        DRIVE_IMPORT_MAX_FILE_BYTES: int = int(os.getenv("DRIVE_IMPORT_MAX_FILE_BYTES", "52428800"))

    settings = FallbackSettings()  # type: ignore

