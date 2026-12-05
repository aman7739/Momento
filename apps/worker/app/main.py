import asyncio
import hmac
from contextlib import asynccontextmanager
from typing import Optional
from app.config import settings
from app.jobs import job_engine
from app.processor import detection_processor
from app.daemon import worker_daemon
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
        supabase_url=settings.SUPABASE_URL
    )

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
            daemon_task.cancel()
            await asyncio.gather(daemon_task, return_exceptions=True)
        except Exception as e:
            logger.warning("daemon_shutdown_exception", error=str(e))


app = FastAPI(
    title="FaceFind Worker",
    version="0.1.0",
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
            "version": "0.1.0",
            "environment": settings.ENVIRONMENT,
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
        "version": "0.1.0",
        "environment": settings.ENVIRONMENT,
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
