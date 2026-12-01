FROM python:3.11.9-slim

WORKDIR /app

# System dependencies for OpenCV, InsightFace, and healthchecks
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libglib2.0-0 \
    libsm6 \
    libxext6 \
    libxrender-dev \
    libgl1 \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Pre-create model cache directory for InsightFace buffalo_l
ENV INSIGHTFACE_HOME=/root/.insightface
RUN mkdir -p /root/.insightface/models

COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip setuptools wheel && \
    pip install --no-cache-dir numpy==1.26.4 Cython==3.0.11 && \
    pip install --no-cache-dir --no-build-isolation -r requirements.txt

COPY app/ ./app/

# Healthcheck probe hitting /health endpoint (FAILURE.md FM-003)
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD curl -f http://localhost:8000/health || exit 1

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
