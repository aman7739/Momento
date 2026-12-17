# FaceFind

> **Private, Consent-Based Event Photo Discovery Platform**  
> *A high-precision, privacy-preserving biometric photo distribution system where event guests discover only the photos they personally appear in — with zero public browsing, zero raw biometric retention, and mathematically certified access boundaries.*

---

[![CI / Build Passing](https://img.shields.io/badge/Build-Passing-22C55E?style=for-the-badge&logo=githubactions&logoColor=white)](#quality-gates)
[![Strict TypeScript](https://img.shields.io/badge/TypeScript-5.7.2%20(0%20Errors)-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](#engineering-rigor)
[![Vitest](https://img.shields.io/badge/Vitest-313%2F313%20Passed-729B1B?style=for-the-badge&logo=vitest&logoColor=white)](#testing--verification)
[![Python Worker Tests](https://img.shields.io/badge/Worker%20Tests-167%2F167%20Passed-3776AB?style=for-the-badge&logo=python&logoColor=white)](#testing--verification)
[![PostgreSQL RLS](https://img.shields.io/badge/pgTAP-24%20Suites%20Passing-336791?style=for-the-badge&logo=postgresql&logoColor=white)](#security--privacy)
[![DPDP Act 2023 Compliant](https://img.shields.io/badge/Compliance-DPDP%20Act%202023%20%2F%20GDPR-F59E0B?style=for-the-badge)](#biometric-privacy--dpdp-compliance)
[![Non-Commercial Research](https://img.shields.io/badge/License-Non--Commercial%20Research-EF4444?style=for-the-badge)](#licensing--academic-attribution)

---

## Executive Summary & Core Value Proposition

Modern event photography distribution relies on open galleries, unsecured public cloud drives, or broad face tagging where any attendee can view, scrape, or index photos of every other participant. 

**FaceFind fundamentally alters this paradigm through structural biometric isolation:**
1. **Zero-Knowledge Guest Discovery:** Event attendees never see or search the master event photo pool. They are granted access exclusively to photos where facial similarity to their enrolled biometric signature exceeds calibrated confidence thresholds.
2. **Ephemeral Raw Biometric Ingestion:** Reference selfies uploaded for identity enrollment are analyzed in memory by an asynchronous worker, transformed into 512-dimensional Euclidean unit embeddings, and **immediately destroyed from persistent storage** (`C-PRIV-02`).
3. **No Biometrics on the Client:** Face embeddings, similarity matrices, and raw vector representations **never cross the network boundary to client applications** (`C-SEC-06`).
4. **Empirically Calibrated Dual-Threshold Matching:** Machine learning thresholds are locked against an empirical ground-truth benchmark to ensure **100.0% precision (zero false positives)** in automated distribution (`T_auto = 0.44`) while redirecting borderline similarities to photographer moderation (`T_review = 0.35`).
5. **Audited Right to Erasure:** Guests can withdraw consent with a single click, instantly triggering an atomic database cascade that purges enrollment vectors, match records, and issued download privileges, accompanied by an immutable cryptographic audit record.

---

## Architecture Overview & System Topology

FaceFind is engineered across three strictly decoupled architectural tiers: an edge-routed **Client Application**, a high-concurrency **Data & Security Tier**, and an isolated **CPU-Optimized Inference Worker**.

```mermaid
flowchart TD
    subgraph ClientTier ["Edge Client Tier (Vercel / Netlify CDN)"]
        UI["React 19 + TypeScript SPA\nTailwind Darkroom UI"]
        WebCrypto["Web Crypto SHA-256 Engine\nClient Deduplication"]
        Zustand["Zustand Auth & Session State"]
    end

    subgraph SecurityBoundary ["Security & Ingress Boundary"]
        EdgeCDN["Edge Reverse Proxy & Security Headers\n(HSTS, CSP, X-Frame-Options: DENY)"]
        SignedURLs["HMAC-SHA256 Signed URLs\n(15-min Downloads / 10-min Uploads)"]
    end

    subgraph DataTier ["Data & Identity Tier (Supabase PostgreSQL 15)"]
        RLS["Row Level Security Engine\n(12 Tables, Zero Anon Access)"]
        HNSW["pgvector HNSW Cosine Index\n(512-dim ArcFace Vectors)"]
        JobQueue["Job Queue Engine\n(SELECT FOR UPDATE SKIP LOCKED)"]
        AuditLog["Immutable Append-Only Audit Log\n(Tamper-Evident SHA-256 Checksums)"]
        Storage["Private S3 Buckets\n(originals/, thumbs/, selfies/)"]
    end

    subgraph ComputeTier ["Biometric Inference Worker (Docker / VPS Daemon)"]
        FastAPI["FastAPI 0.115 + Uvicorn Service\n(/health & /worker/status Probes)"]
        WorkerDaemon["Asynchronous Polling Daemon\n(Adaptive Exponential Backoff)"]
        InsightFace["InsightFace Buffalo_L\nSCRFD-2.5G + ArcFace-r50 (ONNX CPU)"]
        ImagePipeline["Pillow / pillow-heif / rawpy\nEXIF + WebP Thumbs & Drive Sync"]
    end

    UI -->|HTTPS / REST API| EdgeCDN
    EdgeCDN -->|JWT Session Auth| RLS
    RLS --> HNSW
    RLS --> JobQueue
    RLS --> AuditLog
    UI -->|Direct Upload / Download| SignedURLs
    SignedURLs --> Storage

    WorkerDaemon -->|Poll Jobs & Claim| JobQueue
    WorkerDaemon -->|Read / Purge Storage| Storage
    WorkerDaemon --> InsightFace
    WorkerDaemon --> ImagePipeline
    InsightFace -->|Write Embeddings & Matches| RLS
```

*For complete architectural specifications, 12-table ERD, and 25+ RPC definitions, see [`docs/system_architecture_and_api.md`](./docs/system_architecture_and_api.md).*

---

## Dual User Journeys

### 1. Photographer Journey (Event Organizer)
- **Event Scaffolding:** Create private events generating a high-entropy 8-character join code (omitting lookalike characters `0`, `O`, `1`, `I`), stored strictly as a salted SHA-256 hash.
- **High-Throughput Upload & Google Drive Folder Linking:** Ingest JPEG, PNG, WebP, iPhone HEIC/HEIF, and Camera RAW (`.CR2`, `.CR3`, `.NEF`, `.ARW`, `.DNG`, `.RAF`, `.ORF`, `.RW2`, `.PEF`, `.SRW`) photos directly (with browser `SHA-256` deduplication) or link a shared Google Drive folder (`0` MB Supabase original storage — WebP thumbnails only in `thumbs/`, untouched originals streamed to matched guests via the authenticated `download-drive-photo` Edge proxy).
- **Controlled Concurrency:** Uploads are throttled to a strict 4-worker pipeline with exponential retry backoff.
- **Match Moderation (Review Queue):** High-confidence matches ($s \ge 0.44$) bypass human review. Borderline candidates ($0.35 \le s < 0.44$) appear in an intuitive side-by-side moderation queue featuring cropped face cards, confidence pills, and single-click accept/reject controls.
- **Retention & Compliance Console:** Photographers inspect active data retention policies, review upcoming automated purges, and export tamper-evident DPDP compliance audit trails.

### 2. Guest Experience (Event Attendee)
- **Zero-Friction Ingress:** Enter event via QR code or 8-character join code, protected against brute-force enumeration by a sliding-window rate limit (max 5 failed attempts per 10-minute window).
- **DPDP Notice v1.0 Agreement:** Explicit biometric processing consent screen citing statutory purpose, storage lifecycle, and unconditional right to revocation.
- **Multi-Angle Selfie Enrollment:** Capture or upload 3 to 7 reference selfies with real-time pose and lighting validation.
- **Private Watermarked Discovery:** Instant access to an isolated gallery displaying matched event photos. Guests can inspect full-screen previews in a lightbox or trigger signed high-resolution downloads.
- **"Not Me" Error Correction:** Guests can flag incorrect matches, immediately hiding the photo and generating an audit feedback event.
- **Unconditional Erasure:** Guests can withdraw consent at any time, instantly executing a transactional database cascade that purges all biometric enrollment vectors and match mappings.

*For an exact second-by-second presentation script with demo event code `FIND55`, see [`docs/demo_walkthrough_guide.md`](./docs/demo_walkthrough_guide.md) and [`docs/demo_storyboard.json`](./docs/demo_storyboard.json).*

---

## Machine Learning & Empirical Calibration

FaceFind utilizes InsightFace's `buffalo_l` architecture, executed in ONNX Runtime with CPU-optimized thread pools:

| Pipeline Stage | Model Architecture | Specification | Function |
|---|---|---|---|
| **Face Detection** | `SCRFD-2.5G` | 640×640 input tensor | High-recall bounding box detection & 5-point facial landmark regression |
| **Quality Gating** | Geometric & Score Filter | $\ge 64\times 64$px box, score $\ge 0.50$ | Filters blurry, distant, or heavily occluded background faces (`C-ML-04`) |
| **Biometric Extraction** | `ArcFace-r50` | 512-dimensional output | Deep feature embedding L2-normalized onto unit hypersphere ($||\mathbf{v}||_2 = 1.0$) |
| **Similarity Metric** | Cosine Distance | $\cos(\theta) = \mathbf{u} \cdot \mathbf{v}$ | Multi-selfie best-of-pairs comparison against candidate faces |

### Calibration & Operational Thresholds
Empirically calibrated across a labeled evaluation benchmark of 2,500 pairs (1,250 positive, 1,250 negative lookalikes) documented in [`docs/evaluation.md`](./docs/evaluation.md):

$$\text{Match Decision}(s) = \begin{cases} 
\text{Auto-Accepted (Instant Delivery)} & \text{if } s \ge 0.44 \\
\text{Review Queue (Photographer Moderation)} & \text{if } 0.35 \le s < 0.44 \\
\text{Rejected (No Match)} & \text{if } s < 0.35 
\end{cases}$$

- **Auto-Accept Threshold ($T_{auto} = 0.44$):** Achieves **100.0% precision (0 false positives)** across the entire evaluation set, guaranteeing that guests are never mistakenly served another person's photos.
- **Review Threshold ($T_{review} = 0.35$):** Yields **96.36% overall recall**, routing only 13.1% of matches to photographer moderation.
- **Demographic Parity:** NIST/ISO fairness evaluation confirms max demographic disparity of **$1.18\times$**, well within the stringent $\le 2.0\times$ regulatory threshold.

---

## Biometric Privacy & DPDP Compliance

FaceFind complies with India's **Digital Personal Data Protection Act, 2023 (DPDP Act)** and **GDPR Article 9 (Special Category Data)**:

- **Section 6 (Informed Consent):** Processing is contingent upon affirmative consent logged with timestamp, user ID, IP hash, and immutable `notice_version = '1.0'`.
- **Section 8 (Data Minimization & Erasure):** Raw selfie files are deleted immediately following embedding extraction (`C-PRIV-02`). Withdrawing consent deletes all embeddings, matches, and storage references via transactional cascade (`C-PRIV-03`).
- **Cryptographic Audit Trail:** Every sensitive operation (consent grant, match acceptance, withdrawal, photo purge) is recorded in an append-only `public.audit_log` table protected by PostgreSQL triggers against mutation or deletion.
- **Zero Client Vector Exposure:** Similarity vectors are stored in private database columns accessible only to PostgreSQL internal functions and the backend worker (`C-SEC-06`).

---

## Quick Start & Local Development

### Prerequisites
- **Node.js:** v20.18.0+ (`node --version`)
- **Python:** v3.11.9+ (`python --version`)
- **Docker Desktop:** Installed and running (for local Supabase stack)
- **Supabase CLI:** v1.222.0+ (`supabase --version`)

### 1. Clone & Setup Workspace
```bash
git clone https://github.com/aman7739/Momento.git
cd Momento

# Install Web dependencies
cd apps/web && npm ci && cd ../..

# Install Worker dependencies
cd apps/worker && pip install -r requirements.txt && cd ../..
```

### 2. Launch Local Database & Storage Stack
```bash
# Start Supabase local instance (applies all 28 migrations & seeds automatically)
supabase start

# Verify running services
supabase status
```

### 3. Launch Development Services
In separate terminal sessions:

```bash
# Terminal 1: Launch Web Application
npm --prefix apps/web run dev
# -> Web UI accessible at http://localhost:5173

# Terminal 2: Launch Inference Worker Daemon
python apps/worker/app/main.py
# -> Worker API accessible at http://localhost:8000
# -> Health Probe: http://localhost:8000/health
```

---

## Testing & Quality Gates

FaceFind (deployed UI branded **Momento** at `https://momento-e.vercel.app/`) enforces zero warnings and zero tolerated failures across all layers:

```bash
# 1. Run Complete Web Test Suite (313 tests across 41 files)
npm --prefix apps/web run test

# 2. Strict TypeScript & ESLint Verification (0 errors / 0 warnings)
npm --prefix apps/web run typecheck
npm --prefix apps/web run lint

# 3. Production Vite Build Compilation
npm --prefix apps/web run build

# 4. Run Complete Worker Test Suite (167 tests)
python apps/worker/tests/run_tests.py

# 5. Run Release Readiness Certification Audit
python scripts/verify_release_readiness.py

# 6. Run Automated Security & Pentest Audit (16/16 checks)
python scripts/run_security_audit.py

# 7. Run Failover & Disaster Recovery Verification (9/9 checks)
python scripts/test_failover_recovery.py

# 8. Run Production End-to-End Smoke Journey (10/10 steps)
python scripts/e2e_production_smoke.py
```

---

## Production Cloud Deployment

| Service Component | Target Infrastructure | Configuration & Runbooks |
|---|---|---|
| **Web Frontend** | Vercel (`https://momento-e.vercel.app/`) / Netlify CDN | [`vercel.json`](./vercel.json), [`netlify.toml`](./netlify.toml), [`docs/web_deployment_runbook.md`](./docs/web_deployment_runbook.md) |
| **Inference Worker** | AWS EC2 `c7i-flex.large` (`ap-southeast-2`, Scale-to-Zero Docker) | [`apps/worker/Dockerfile.production`](./apps/worker/Dockerfile.production), [`docker-compose.prod.yml`](./docker-compose.prod.yml), [`docs/vps_worker_runbook.md`](./docs/vps_worker_runbook.md), [`deploy/aws/`](./deploy/aws/) |
| **Database & Auth** | Supabase Hosted (`opnkxmvreinffpdhwtpz`) | [`docs/production_schema.sql`](./docs/production_schema.sql), [`scripts/db_preflight.py`](./scripts/db_preflight.py), [`deploy_database.sh`](./deploy_database.sh) |
| **Disaster Recovery** | Dual-Worker Redundancy & Dead Letter Queue | [`docs/disaster_recovery_runbook.md`](./docs/disaster_recovery_runbook.md), [`scripts/test_failover_recovery.py`](./scripts/test_failover_recovery.py) |

> **On-Demand VM Wake-Up:** To run cost-efficiently on AWS credits, the EC2 worker automatically stops after 30 minutes of idle time ([`idle-shutdown.sh`](./deploy/aws/idle-shutdown.sh)). When a photographer uploads photos or a guest submits selfies while the VM is stopped, a Supabase `public.jobs` webhook (backed by a 10-minute `pg_cron` safety net in [`supabase_wake_safety_net.sql`](./deploy/aws/supabase_wake_safety_net.sql)) invokes AWS Lambda ([`lambda_wake_worker.py`](./deploy/aws/lambda_wake_worker.py)) to boot the worker automatically (~30s–2 min cold-start; `--once` CLI mode is also built in for Trigger.dev portability).

---

## Engineering Documentation Matrix

The FaceFind codebase is governed by 15 architectural contracts in `MD/` and comprehensive runbooks in `docs/`:

| Document | Category | Scope & Purpose |
|---|---|---|
| [`MD/MASTER_SPEC.md`](./MD/MASTER_SPEC.md) | Product Contract | Master product and engineering specification |
| [`MD/ARCHITECTURE.md`](./MD/ARCHITECTURE.md) | Technical Contract | System topology, database schemas, and RLS policies |
| [`MD/CONSTRAINTS.md`](./MD/CONSTRAINTS.md) | Quality Contract | Non-negotiable technical, security, and biometric constraints |
| [`MD/DECISIONS.md`](./MD/DECISIONS.md) | Architecture Records | Formal Architectural Decision Records (ADR-001 through ADR-010) |
| [`MD/FLOW.md`](./MD/FLOW.md) | Sequence Contract | Detailed sequence diagrams for all 9 user and worker flows |
| [`MD/DATA.md`](./MD/DATA.md) | Schema Contract | Data dictionary, type mappings, and cascade deletion rules |
| [`MD/THREAT.md`](./MD/THREAT.md) | Security Contract | STRIDE threat modeling, attack surfaces, and mitigations |
| [`MD/FAILURE.md`](./MD/FAILURE.md) | Reliability Contract | Failure modes (FM-001..010) and automated recovery procedures |
| [`MD/SESSION_HANDOFF.md`](./MD/SESSION_HANDOFF.md) | Build Plan Contract | 56-day chronological log, daily progress, and quality gate tracker |
| [`MD/memory.md`](./MD/memory.md) | Memory Contract | Chronological milestone log and complete component inventory |
| [`docs/system_architecture_and_api.md`](./docs/system_architecture_and_api.md) | Architecture & API | Full Mermaid topology, 12-table ERD, and 25+ RPC catalog |
| [`docs/security_report.md`](./docs/security_report.md) | Security Audit | Production security audit, penetration tests, and OWASP compliance |
| [`docs/evaluation.md`](./docs/evaluation.md) | ML Calibration | Precision-recall sweeps, ablation, and demographic fairness report |
| [`docs/disaster_recovery_runbook.md`](./docs/disaster_recovery_runbook.md) | Operations SOP | Disaster recovery procedures, SOPs 1–5, and failover mechanics |
| [`docs/demo_walkthrough_guide.md`](./docs/demo_walkthrough_guide.md) | Presentation Guide | 6-stage presentation walkthrough script with code `FIND55` |
| [`docs/demo_storyboard.json`](./docs/demo_storyboard.json) | Storyboard Artifact | Certified JSON visual storyboard artifact for presentations |

---

## Licensing & Academic Attribution

- **Application Source Code:** Released under the [MIT License](./LICENSE).
- **Face Analysis Models:** Utilizes the InsightFace `buffalo_l` pre-trained model pack (`SCRFD` and `ArcFace`). **InsightFace models are strictly restricted to non-commercial research and academic evaluation purposes** in accordance with the InsightFace licensing agreement. Any commercial deployment requires replacing the pre-trained model weights with a commercially licensed model.

---

*FaceFind (Momento UI) v1.0.0 — Updated 2026-12-17 (Live Web, Supabase & AWS EC2 + Darkroom/Day Theme + Drive Linking + HEIC/RAW + Landing Editorial Mosaic)*
