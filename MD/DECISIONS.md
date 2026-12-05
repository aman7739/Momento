# DECISIONS.md — FaceFind Architectural Decision Records (ADRs)

> **Version:** 1.0.0 | **Date:** 2026-10-27
> Permanent records of why architectural choices were made. Read this before proposing a refactor. If a decision needs to change, add a new ADR — do not delete the old one.

---

## ADR-001: Use Supabase (PostgreSQL + pgvector + RLS) as the Primary Backend

**Date:** 2026-10-19
**Status:** Accepted

### Context
FaceFind needs: authentication, relational data with strong foreign-key guarantees, a vector similarity index for face embeddings, row-level security as the primary access control mechanism, and file storage — all within a free-tier hosted platform for a portfolio project.

### Decision
Use Supabase as the single backend platform, providing PostgreSQL 15, the pgvector extension, built-in auth, RLS, edge functions, and private storage buckets.

### Rationale
- pgvector provides the HNSW index needed for efficient cosine similarity search over 512-dim face embeddings without a separate vector database.
- RLS at the database layer means security policies are enforced even if the API layer has bugs — a guest cannot read another guest's data via any code path.
- Supabase auth eliminates the need to build JWT handling and session management.
- Free tier is sufficient for prototype and demo scale.

### Consequences
- All queries must respect RLS; the service key (worker) bypasses RLS, so the worker must implement its own event-scoped access discipline (see ADR-004).
- Supabase free tier has storage (~1 GB) and connection limits; demo data must be compressed.
- If this becomes a production product, a paid Supabase tier or self-hosted Postgres would be required.

---

## ADR-002: Use InsightFace + ONNX Runtime (CPU) for Face Detection and Embedding

**Date:** 2026-10-19
**Status:** Accepted

### Context
FaceFind requires: reliable face detection, bounding boxes, landmark extraction, and 512-dimension ArcFace-style embeddings. The model must run in a containerized Python worker without a GPU.

### Decision
Use InsightFace's pretrained detection + recognition pipeline (buffalo_l or equivalent) with ONNX Runtime CPU backend.

### Rationale
- InsightFace provides state-of-the-art ArcFace embeddings that work well for identity matching.
- ONNX Runtime CPU is sufficient for portfolio-scale processing (hundreds to low thousands of photos).
- The model interface is wrapped behind a single `embed(image) -> vector` function, so swapping models later does not require rewriting the pipeline — only re-calibrating thresholds.

### Consequences
- Non-commercial research license only. Must be stated in README and `docs/LICENSES.md`. Replacement required before any commercial use.
- Processing speed will be slower than GPU. Target: measure at Week 7; optimize if needed.
- `model_version` is stored on every embedding row to enable controlled reprocessing when the model changes.

---

## ADR-003: PostgreSQL Job Queue (Not Redis/Celery) for Background Processing

**Date:** 2026-10-19
**Status:** Accepted

### Context
FaceFind needs a background job queue for: photo detection, selfie enrollment, matching, and cleanup jobs. Options considered: Redis + Celery, a managed queue (SQS), or a PostgreSQL-based queue.

### Decision
Use a `jobs` table in PostgreSQL with `FOR UPDATE SKIP LOCKED` for job claiming and worker polling.

### Rationale
- Eliminates an infrastructure dependency (no Redis needed).
- `FOR UPDATE SKIP LOCKED` is a battle-tested pattern for concurrent job workers.
- Job state is visible in the same database as all other application data — easier debugging.
- Free tier has no Redis; adding Redis would require another hosted service.
- At portfolio scale (hundreds to low thousands of photos per event), polling latency (~1–2 seconds) is acceptable.

### When to Switch
Switch to Redis/Celery or a managed queue if: processing latency becomes unacceptable at scale, or job throughput requires horizontal worker scaling (many workers competing for jobs). Document this decision then.

### Consequences
- Workers must poll (`SELECT ... FOR UPDATE SKIP LOCKED`). This is a busy-wait pattern under low load.
- Job idempotency must be enforced by the worker (not the queue) — see C-ENG-03 in CONSTRAINTS.md.

---

## ADR-004: Worker Uses a Dedicated Database Role (Not the Service Key)

**Date:** 2026-10-19
**Status:** Accepted (preferred) / Service Key (acceptable fallback)

### Context
The FastAPI worker needs database access that bypasses RLS (since it processes on behalf of multiple users). Options: use the Supabase service key (bypasses all RLS) or create a dedicated Postgres role with minimal grants.

### Decision
Prefer a dedicated `worker_role` with grants limited to: read/write on `jobs`, `photos`, `faces`, `enrollments`, `enrollment_embeddings`, `matches`. If setting this up proves too complex during Week 3, fall back to the service key with strict discipline.

### Rationale
- Principle of least privilege: the worker should only touch the tables it needs.
- If the worker is compromised, a scoped role limits blast radius.
- The service key fallback is acceptable for a portfolio project but must still enforce event-scoped access in every query.

### Worker Security Discipline (regardless of role)
- Every job payload carries `event_id`. Every worker query filters by it.
- Every write checks that the job's event matches the row's event.
- The worker exposes `/health` and `/worker/status` for monitoring; `POST /jobs/process-batch` requires `Authorization: Bearer <SUPABASE_SERVICE_KEY>` when `ENVIRONMENT=production`.

---

## ADR-005: Two-Threshold Matching (Auto-Accept + Review Band)

**Date:** 2026-10-19
**Status:** Accepted

### Context
A single threshold for face matching forces a binary choice between false matches and missed matches. FaceFind prioritizes not exposing a private photo to the wrong person.

### Decision
Implement two thresholds:
- **Auto-accept** (≥ 0.44, calibrated Week 6 / Day 40): match goes directly to the guest's gallery. (Initial dev placeholder was 0.50).
- **Review band** (0.35–0.44, calibrated Week 6 / Day 40): match is sent to the photographer's review queue; guest does not see it until the photographer accepts. (Initial dev placeholder was 0.35–0.50).
- **Below band** (< 0.35): not a match; not shown to anyone.

Final values were chosen from the Week 6 empirical precision/recall curve on a labeled test set (PR-AUC 0.9769, ROC-AUC 0.9880) per C-ML-01, achieving 100.0% auto-accept precision (0 false positives) and 96.36% overall recall with a 13.13% review queue workload. Operational defaults locked in `apps/worker/app/config.py` and `apps/worker/app/matching.py`.

### Rationale
- False matches (wrong person sees a photo) are treated as more harmful than missed matches (guest misses a photo).
- The review band gives the photographer a human-in-the-loop check for uncertain cases without overwhelming them with all low-confidence matches.
- Thresholds are configurable constants (not hard-coded), tied to `model_version`.

---

## ADR-006: Vite + React + TypeScript + Tailwind for the Frontend

**Date:** 2026-10-19
**Status:** Accepted

### Context
FaceFind needs a modern, fast frontend with strong typing. The project must be buildable and runnable by a stranger following the README.

### Decision
Use Vite (build tool), React 19, TypeScript (strict mode), and Tailwind CSS.

### Rationale
- Vite provides fast HMR and small production bundles.
- React is the most widely recognized frontend framework for hiring purposes (portfolio context).
- Strict TypeScript catches bugs at compile time and demonstrates engineering rigor.
- Tailwind allows rapid consistent styling without a component library dependency.

---

## ADR-007: Selfies Deleted After Enrollment; Embeddings Retained

**Date:** 2026-10-19
**Status:** Accepted

### Context
FaceFind processes biometric data. Retaining the original selfie images is riskier than retaining only the derived embeddings.

### Decision
Delete selfie image files from storage immediately after the worker successfully generates embeddings. Retain only the embedding vectors in the database.

### Rationale
- Embeddings are derived mathematical representations, not the original biometric image.
- This reduces liability: a storage breach exposes vectors (not photos) for enrolled users.
- This aligns with data minimization principles.

### Consequences
- If the embedding model changes, re-enrollment is necessary (selfies are gone).
- The consent notice must communicate this to guests.

---

## ADR-008: Join Code Stored as SHA-256 Hash (Never Plain Text)

**Date:** 2026-10-19
**Status:** Accepted

### Context
Event join codes are shared informally (text, WhatsApp). If the database is breached, plain-text codes expose all events.

### Decision
Store only `SHA-256(join_code)` in the database. The plain code is shown **once** to the photographer at creation and never stored.

### Rationale
- SHA-256 is collision-resistant and fast to verify.
- A 8-character random alphanumeric code (62^8 ≈ 218 trillion combinations) provides sufficient entropy against online brute-force when combined with rate limiting.

---

*Last updated: 2026-12-05 | ADR Owner: AK*
*To propose a new ADR: copy the template above, assign the next ADR number, set Status to "Proposed".*
