from fastapi import FastAPI
from app.config import settings

app = FastAPI(
    title="FaceFind Worker",
    version="0.1.0",
    description="Background face detection and embedding worker service"
)


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "facefind-worker",
        "version": "0.1.0",
        "environment": settings.ENVIRONMENT
    }
