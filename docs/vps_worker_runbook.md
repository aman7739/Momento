# FaceFind Production Worker VPS Runbook (Day 50 / Week 8)

> **Document Version:** 1.0.0  
> **Last Updated:** Day 50 (Week 8)  
> **Classification:** Production Operations Runbook  
> **Target Environment:** Linux VPS (Ubuntu 22.04 LTS / 24.04 LTS x86_64)  
> **Relevant Constraints:** `C-PERF-01`, `C-PERF-05`, `C-ENG-04`, `C-ENG-05`, `FM-003`

---

## 1. Executive Overview & Host Sizing

The FaceFind background worker is responsible for asynchronous face detection, embedding extraction (InsightFace Buffalo_L ONNX runtime), vector indexing, and guest match clustering. It polls the Supabase queue via `public.jobs` using row-level locking (`FOR UPDATE SKIP LOCKED`) and exposes an internal healthcheck API on port `8000`.

### Recommended Host Sizing
| Resource | Minimum Spec | Production Recommended | Notes |
| :--- | :--- | :--- | :--- |
| **vCPU** | 2 vCPU | 4 vCPU | 2 dedicated cores allocated to worker daemon (`CPUQuota=200%`) |
| **RAM** | 4 GB | 8 GB | Worker container capped at 4GB (`MemoryMax=4G`) per `C-PERF-01` |
| **Storage** | 25 GB NVMe SSD | 50 GB NVMe SSD | OS + Docker images + InsightFace model cache (~300MB) |
| **Network** | 100 Mbps | 1 Gbps | Low-latency connection to Supabase transaction pooler |
| **OS** | Ubuntu 22.04 LTS | Ubuntu 24.04 LTS | Kernel $\ge$ 5.15 with cgroups v2 enabled |

---

## 2. Security Boundaries & Execution Identity

Per `C-SEC-01` through `C-SEC-06`:
1. **Unprivileged Execution:** The worker **must never** execute as `root`. A dedicated user `facefind` (UID 1000, GID 1000) owns all worker assets (`C-SEC-01`).
2. **Network Isolation & Local Binding:** Port `8000` is bound strictly to `127.0.0.1` (loopback) to prevent unauthorized public access to `/health` or worker APIs (`C-SEC-02`).
3. **Database Connectivity:** Uses Supabase Transaction Pooler (`PORT=6543`, `sslmode=require`) with `SUPABASE_SERVICE_ROLE_KEY`. Client web apps never receive or touch this service role key (`C-SEC-01`).
4. **No-New-Privileges:** Enforced via `security_opt: ["no-new-privileges:true"]` (Docker) or `NoNewPrivileges=true` (systemd).

---

## 3. Deployment Option A: Docker Compose (Standard Production)

Docker Compose provides containerized isolation, deterministic dependencies, and automatic log rotation.

### 3.1 Pre-Requisites & System Setup
```bash
# Update system and install Docker + Compose
sudo apt-get update && sudo apt-get install -y ca-certificates curl gnupg lsb-release
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt-get update && sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
```

### 3.2 Workspace & Permissions Setup
```bash
# Create dedicated user
sudo useradd -u 1000 -m -s /bin/bash facefind
sudo usermod -aG docker facefind

# Clone repository to /opt/facefind
sudo mkdir -p /opt/facefind
sudo chown -R facefind:facefind /opt/facefind
cd /opt/facefind
git clone https://github.com/facefind/facefind.git .
```

### 3.3 Environment Configuration
Copy production environment template and configure secrets:
```bash
cp apps/worker/.env.production.example apps/worker/.env
chmod 600 apps/worker/.env
```
Ensure `apps/worker/.env` contains:
```ini
ENVIRONMENT=production
SUPABASE_URL=https://[YOUR_PROJECT_REF].supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJh...[SECURE_KEY]
DATABASE_URL=postgresql://postgres.[YOUR_PROJECT_REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres?sslmode=require
AUTO_ACCEPT_THRESHOLD=0.44
REVIEW_BAND_LOWER=0.35
MAX_CONCURRENT_JOBS=2
BATCH_SIZE=10
POLL_INTERVAL_SECONDS=5
LOG_LEVEL=INFO
```

### 3.4 Build and Pre-Warm Models
Pre-warm Buffalo_L models so the worker does not spend cold-start latency during startup:
```bash
# Build the production image
docker compose -f docker-compose.prod.yml build

# Launch the container daemon
docker compose -f docker-compose.prod.yml up -d

# Verify container status and logs
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs -f worker
```

---

## 4. Deployment Option B: Bare-Metal / Systemd Unit

For deployments where containerization overhead is undesirable or native Linux process monitoring is preferred.

### 4.1 System Package Installation
```bash
sudo apt-get update && sudo apt-get install -y \
  python3.11 \
  python3.11-venv \
  python3.11-dev \
  build-essential \
  libgl1 \
  libglib2.0-0 \
  libsm6 \
  libxext6 \
  libxrender-dev \
  curl
```

### 4.2 Python Virtual Environment
```bash
cd /opt/facefind/apps/worker
python3.11 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
```

### 4.3 Model Pre-Warming
Pre-download the Buffalo_L ONNX weights (~300MB) under user `facefind`:
```bash
sudo -u facefind mkdir -p /home/facefind/.insightface/models
sudo -u facefind /opt/facefind/apps/worker/.venv/bin/python -c "
from app.models import initialize_model
print('Pre-warming Buffalo_L models...')
initialize_model()
print('Models pre-warmed successfully.')
"
```

### 4.4 Install and Enable Systemd Service Unit
```bash
# Copy unit file to systemd directory
sudo cp /opt/facefind/deploy/systemd/facefind-worker.service /etc/systemd/system/facefind-worker.service
sudo chmod 644 /etc/systemd/system/facefind-worker.service

# Reload systemd, enable on boot, and start immediately
sudo systemctl daemon-reload
sudo systemctl enable --now facefind-worker.service

# Verify unit status
sudo systemctl status facefind-worker.service
```

---

## 5. Health Monitoring & Observability

### 5.1 Local Probe Verification
The worker exposes a low-overhead HTTP probe at `GET /health` (`FAILURE.md` FM-003):
```bash
curl -s http://127.0.0.1:8000/health | jq .
```
Expected output:
```json
{
  "status": "ok",
  "environment": "production",
  "model_loaded": true,
  "queue_active": true,
  "unhandled_exceptions": 0,
  "thresholds": {
    "auto_accept": 0.44,
    "review_band_lower": 0.35
  }
}
```

### 5.2 Log Inspection & Rotation Verification
Docker Compose handles log rotation (`max-size: 10m`, `max-file: 3`).  
To inspect logs in real time:
```bash
# Docker logs
docker compose -f /opt/facefind/docker-compose.prod.yml logs -f --tail=100 worker

# Systemd journal
sudo journalctl -u facefind-worker.service -f -n 100
```

Verify that **biometric redaction** is active: log lines must never print raw embedding vectors or floats (`C-PRIV-01`, `C-PRIV-02`). Look for `[REDACTED_BIOMETRIC_DATA]` tags.

---

## 6. Incident Response & Troubleshooting Procedures

### 6.1 Issue: Container/Service Exceeds Memory Limit (OOM Killed)
- **Symptom:** Docker exit code 137 or systemd `oom-kill` event.
- **Root Cause:** A batch of extremely high-resolution photos (e.g. 50MP DSLR) with 50+ faces exceeded the 4GB memory ceiling.
- **Remediation:**
  1. Inspect `public.jobs` for the job with `status = 'processing'`:
     ```sql
     SELECT id, event_id, status, error_message, updated_at FROM public.jobs WHERE status = 'processing';
     ```
  2. Verify that `apps/worker/app/image_processor.py` correctly resizes input images to max dimension $\le 2048px$ before running detection.
  3. Restart the service:
     ```bash
     docker compose -f /opt/facefind/docker-compose.prod.yml restart worker
     # or
     sudo systemctl restart facefind-worker.service
     ```

### 6.2 Issue: Stale / Orphaned Jobs Stuck in `processing`
- **Symptom:** Queue appears frozen; job count is nonzero but worker is not picking up new items.
- **Remediation:**
  1. Check database locks:
     ```sql
     SELECT pid, age(clock_timestamp(), query_start), query FROM pg_stat_activity WHERE query LIKE '%public.jobs%';
     ```
  2. If a worker crashed abruptly without cleanup, execute the dead-letter reconciliation function:
     ```sql
     UPDATE public.jobs 
     SET status = 'failed', 
         error_message = 'Job timed out after worker crash recovery' 
     WHERE status = 'processing' AND updated_at < NOW() - INTERVAL '15 minutes';
     ```

### 6.3 Graceful Restart & Rolling Upgrades
When rolling out new code:
```bash
cd /opt/facefind
git pull origin main

# For Docker:
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d --no-deps worker

# For Systemd:
source apps/worker/.venv/bin/activate
pip install -r apps/worker/requirements.txt
sudo systemctl restart facefind-worker.service
```
`tini` (Docker) or `KillMode=mixed` (systemd) sends `SIGTERM`, giving the worker 30 seconds to complete any currently processing face detection photo before safely exiting.
