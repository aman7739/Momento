import argparse
import asyncio
import hmac
import sys
from contextlib import asynccontextmanager
from typing import Optional
from app.config import settings
from app.activity import activity_tracker, ActivityTracker
from app.jobs import job_engine
from app.processor import detection_processor
from app.daemon import worker_daemon, WorkerDaemon
from app.models import (
    initialize_model,
    is_model_initialized,
    get_model_error
)

try:
    import structlog
    logger = structlog.get_logger(__name__)
except ImportError:
    import logging
    logger = logging.getLogger(__name__)

try:
    from fastapi import FastAPI, Header, HTTPException, Response, status
except ImportError:
    # Minimal fallback mock for local runner tests when FastAPI is not yet in global Python
    def Header(default=None, **_kwargs):
        return default

    class HTTPException(Exception):
        def __init__(self, status_code: int, detail: str = ""):
            self.status_code = status_code
            self.detail = detail

    class Response:
        status_code: int = 200

    class status:
        HTTP_200_OK: int = 200
        HTTP_403_FORBIDDEN: int = 403
        HTTP_503_SERVICE_UNAVAILABLE: int = 503

    class FastAPI:
        def __init__(self, *args, **kwargs):
            self.routes = []

        def get(self, path: str):
            def decorator(func):
                class RouteMock:
                    def __init__(self, p):
                        self.path = p
                self.routes.append(RouteMock(path))
                return func
            return decorator

        def post(self, path: str):
            def decorator(func):
                class RouteMock:
                    def __init__(self, p):
                        self.path = p
                self.routes.append(RouteMock(path))
                return func
            return decorator



@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Lifecycle event handler to initialize models and connection pools on startup,
    and release them cleanly on shutdown.
    """
    logger.info(
        "worker_starting",
        environment=settings.ENVIRONMENT,
        model_version=settings.MODEL_VERSION,
        supabase_url=settings.SUPABASE_URL,
        supabase_configured=bool(settings.SUPABASE_SERVICE_KEY)
    )

    if settings.ENVIRONMENT == "production" and not settings.SUPABASE_SERVICE_KEY:
        logger.error(
            "missing_supabase_service_key_in_production",
            hint="Set SUPABASE_SERVICE_KEY in environment / Space Secrets so WorkerDaemon can claim jobs"
        )

    # Clear any stale crash-leftover /data/in_flight marker and record startup activity
    activity_tracker.clear_in_flight()
    activity_tracker.touch_last_activity(reason="startup")

    # Initialize InsightFace Buffalo_L model (CPU execution per C-PERF-05)
    initialized = initialize_model()
    if not initialized:
        logger.error(
            "model_initialization_warning",
            error=get_model_error()
        )
    else:
        logger.info("model_ready_for_face_processing")

    # Reclaim stale/crashed jobs on startup per FM-002
    try:
        reclaimed = job_engine.reclaim_stale_jobs(stale_minutes=10)
        logger.info("startup_stale_jobs_check_complete", reclaimed=reclaimed)
    except Exception as e:
        logger.warning("stale_job_reclaim_failed_on_startup", error=str(e))

    # Start background polling daemon (Day 19 / C-ENG-04)
    daemon_task = None
    if settings.WORKER_AUTO_START_POLLING and settings.ENVIRONMENT != "test":
        try:
            daemon_task = asyncio.create_task(worker_daemon.run_loop())
            logger.info("background_worker_daemon_task_started")
        except Exception as e:
            logger.warning("failed_to_start_background_worker_daemon", error=str(e))

    yield

    logger.info("worker_shutting_down")
    worker_daemon.stop()
    if daemon_task is not None:
        try:
            await asyncio.wait_for(daemon_task, timeout=80.0)
        except asyncio.TimeoutError:
            logger.warning("daemon_graceful_shutdown_timeout_cancelling")
            daemon_task.cancel()
            await asyncio.gather(daemon_task, return_exceptions=True)
        except Exception as e:
            logger.warning("daemon_shutdown_exception", error=str(e))


app = FastAPI(
    title="FaceFind Worker",
    version=settings.APP_VERSION,
    description="Background face detection and embedding worker service powered by InsightFace Buffalo_L",
    lifespan=lifespan
)


@app.get("/health")
def health(response: Response):
    """
    Service health check endpoint.
    Returns 503 Service Unavailable if ML model failed to load (FM-003).
    """
    model_ready = is_model_initialized()

    if not model_ready and settings.ENVIRONMENT == "production":
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return {
            "status": "unhealthy",
            "service": "facefind-worker",
            "version": settings.APP_VERSION,
            "environment": settings.ENVIRONMENT,
            "supabase_configured": bool(settings.SUPABASE_SERVICE_KEY),
            "model": {
                "name": settings.MODEL_NAME,
                "version": settings.MODEL_VERSION,
                "initialized": False,
                "error": get_model_error()
            }
        }

    response.status_code = status.HTTP_200_OK
    return {
        "status": "healthy",
        "service": "facefind-worker",
        "version": settings.APP_VERSION,
        "environment": settings.ENVIRONMENT,
        "supabase_configured": bool(settings.SUPABASE_SERVICE_KEY),
        "model": {
            "name": settings.MODEL_NAME,
            "version": settings.MODEL_VERSION,
            "initialized": model_ready,
            "embedding_dim": settings.EMBEDDING_DIM
        },
        "worker": worker_daemon.get_status()
    }


@app.get("/worker/status")
def get_worker_status():
    """
    Returns live metrics and operational state of the background worker daemon.
    """
    return worker_daemon.get_status()


@app.get("/")
def root():
    return {
        "name": "FaceFind Worker API",
        "status": "online",
        "documentation": "/docs"
    }


@app.post("/jobs/process-batch")
def process_batch(
    batch_size: Optional[int] = None,
    authorization: Optional[str] = Header(default=None)
):
    """
    Manually triggers one processing cycle for up to batch_size ready detect jobs.
    Requires Bearer SUPABASE_SERVICE_KEY authorization in production.
    """
    if settings.ENVIRONMENT == "production":
        expected = settings.SUPABASE_SERVICE_KEY or ""
        token = ""
        if authorization and authorization.lower().startswith("bearer "):
            token = authorization[7:].strip()
        if not expected or not token or not hmac.compare_digest(token, expected):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden: valid worker bearer token required"
            )

    processed = worker_daemon.run_once(batch_size=batch_size)
    return {
        "processed_count": processed,
        "worker_status": worker_daemon.get_status()
    }


def run_cli_once(
    batch_size: Optional[int] = None,
    daemon: Optional[WorkerDaemon] = None,
    tracker: Optional[ActivityTracker] = None,
) -> int:
    """
    Runs one-shot queue draining for Trigger.dev / serverless portability (--once).
    Clears stale in_flight markers, touches last_activity, initializes the model,
    reclaims stale jobs, and drains ready jobs until the queue returns 0.
    """
    active_daemon = daemon or worker_daemon
    active_tracker = tracker or activity_tracker

    active_tracker.clear_in_flight()
    active_tracker.touch_last_activity(reason="once_startup")

    initialized = initialize_model()
    if not initialized:
        logger.error("model_initialization_warning", error=get_model_error())
        if settings.ENVIRONMENT == "production":
            raise RuntimeError(f"Model initialization failed in production: {get_model_error()}")

    try:
        reclaimed = active_daemon.engine.reclaim_stale_jobs(stale_minutes=10)
        logger.info("once_stale_jobs_check_complete", reclaimed=reclaimed)
    except Exception as exc:
        logger.warning("once_stale_job_reclaim_failed", error=str(exc))

    total_processed = 0
    while True:
        processed = active_daemon.run_once(batch_size=batch_size)
        if processed <= 0:
            break
        total_processed += processed

    logger.info("once_mode_complete", total_processed=total_processed)
    return total_processed


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Momento / FaceFind ML Worker")
    parser.add_argument(
        "--once",
        action="store_true",
        help="Drain all ready jobs until queue is empty and exit cleanly (Trigger.dev portability).",
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=None,
        help="Optional override for jobs claimed per batch.",
    )
    args = parser.parse_args(argv)

    if args.once:
        try:
            run_cli_once(batch_size=args.batch_size)
            return 0
        except Exception as exc:
            logger.error("once_mode_failed", error=str(exc))
            return 1

    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=settings.PORT, workers=1)
    return 0


if __name__ == "__main__":
    sys.exit(main())
