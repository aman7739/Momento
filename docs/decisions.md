# FaceFind — Architectural Decision Records (ADRs)

> **Version:** 1.0.0 | **Date:** 2026-10-28 | **Owner:** Aman Kumar (AK)  
> Authoritative record of architectural and security decisions.

---

## ADR-001: Use Supabase (PostgreSQL + pgvector + RLS) as Primary Backend

**Status:** Accepted  
**Date:** 2026-10-19

### Context
FaceFind requires authentication, relational integrity for events and memberships, a vector similarity index for 512-dim face embeddings, row-level security as the primary access boundary, and private file storage.

### Decision
Use Supabase as the single unified backend, providing PostgreSQL 15, the `pgvector` extension, built-in Auth, Row Level Security, and private storage buckets.

### Rationale
- `pgvector` provides HNSW indexing for fast cosine similarity search without introducing an external vector database.
- RLS enforces data boundaries at the SQL level: guests cannot read another guest's data via any application bug.
- Supabase Auth eliminates custom JWT handling and session renewal complexity.
- Local Supabase CLI enables 100% free offline development in Docker without cloud quota limits.

---

## ADR-002: Use InsightFace + ONNX Runtime (CPU) for Face Detection & Embedding

**Status:** Accepted  
**Date:** 2026-10-19

### Context
FaceFind requires face detection, bounding box extraction, and 512-dimensional ArcFace embeddings running in a containerized Python worker on standard CPU hardware.

### Decision
Use InsightFace's pretrained detection and recognition pipeline (`buffalo_l` / `buffalo_sc`) with ONNX Runtime CPU.

### Rationale
- State-of-the-art ArcFace embeddings with proven discrimination on facial verification benchmarks.
- ONNX Runtime CPU delivers predictable inference times on consumer hardware without requiring dedicated GPU infrastructure.
- Model interface is isolated behind an `embed(image) -> vector` abstraction.

---

## ADR-003: PostgreSQL Job Queue with `FOR UPDATE SKIP LOCKED`

**Status:** Accepted  
**Date:** 2026-10-19

### Context
Background processing is required for photo detection, selfie enrollment, face matching, and scheduled data deletion.

### Decision
Use a `jobs` table in PostgreSQL with `FOR UPDATE SKIP LOCKED` for concurrent job claiming and worker polling.

### Rationale
- Eliminates Redis and Celery dependencies, keeping architecture simple and single-database.
- `FOR UPDATE SKIP LOCKED` natively prevents race conditions between parallel worker instances.
- Complete job observability directly in PostgreSQL alongside application data.

---

## ADR-004: Event-Scoped Worker Access Discipline

**Status:** Accepted  
**Date:** 2026-10-19

### Context
The background worker requires database access to process jobs across multiple events and users.

### Decision
The worker service enforces strict event-scoped querying: every job payload carries `event_id`, and all database reads and writes filter explicitly by `event_id`.

### Rationale
- Implements the principle of least privilege in data processing.
- Prevents cross-event vector leakage during batch face matching.
- Worker only exposes `/health`, `/worker/status`, and Bearer-authenticated (`SUPABASE_SERVICE_KEY` in `production`) `POST /jobs/process-batch`.

---

## ADR-005: Two-Threshold Matching (Auto-Accept + Review Band)

**Status:** Accepted
**Date:** 2026-10-19 (Calibrated 2026-11-01 / Day 40)

### Context
A single similarity threshold forces a trade-off between false matches (exposing a photo to the wrong guest) and missed matches. False matches violate guest privacy.

### Decision
Implement two calibrated similarity thresholds (replacing earlier 0.65/0.50 draft placeholders):
- **Auto-Accept** ($\ge 0.44$): Match is high confidence; automatically appears in guest's gallery (plus per-enrollment adaptive `Not-Me` feedback calibration in `20261106000000_adaptive_feedback_calibration.sql`).
- **Review Band** ($0.35 \le \text{similarity} < 0.44$): Match is uncertain; routed to photographer's review queue.
- **Below Band** ($< 0.35$): Rejected as non-match.

### Rationale
- Privacy-first: False positives are treated as critical privacy violations, while false negatives can be manually approved by the photographer.
- Threshold values are versioned and linked to `model_version`.

---

## ADR-006: Modern Frontend Stack (Vite + React 19 + TypeScript + Tailwind)

**Status:** Accepted
**Date:** 2026-10-19 (Visual System Updated 2026-12-05)

### Context
Need a fast, type-safe frontend with zero design system bloat.

### Decision
Use Vite 6, React 19, strict TypeScript, and Tailwind CSS.

### Rationale
- Rapid development with Instant HMR and optimized production builds.
- Strict TypeScript ensures data contract compliance with the database schema.
- Tailwind CSS powers dual Night Darkroom (`#161513`, `#1C1A18`, `#E5A032`) and Day Paper (`#F7F4EE`, `#FDFBF7`, `#B46909`) RGB-channel tokens (`momento-theme`).

---

## ADR-007: Selfie Deletion Post-Enrollment (Biometric Minimization)

**Status:** Accepted  
**Date:** 2026-10-19

### Context
Processing guest selfies involves biometric personal data under DPDP and privacy standards.

### Decision
Delete raw selfie images from storage immediately after 512-dim embeddings are extracted. Retain only mathematical embedding vectors.

### Rationale
- Minimizes biometric attack surface: storage breaches cannot leak guest face images.
- Complies with data minimization requirements of modern privacy regulations.

---

## ADR-008: Irreversible Join Code Storage (SHA-256 Hashing)

**Status:** Accepted  
**Date:** 2026-10-19

### Context
Event join codes are shared informally. If plain codes were stored in the database, a database leak would compromise all event access codes.

### Decision
Generate 8-character codes from 32 unambiguous characters (`23456789ABCDEFGHJKLMNPQRSTUVWXYZ`), store **only** `SHA-256(join_code)` in PostgreSQL, and show the plain code once to the photographer upon event creation.

### Rationale
- Prevents database-level code exposure.
- Unambiguous character set prevents human reading errors (`0/O`, `1/I`).
- Rate limiting (max 5 failed attempts per 10 minutes) protects against online brute-force guessing.
