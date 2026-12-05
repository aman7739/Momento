# ARCHITECTURE.md — FaceFind Engineering Topology

> **Version:** 1.0.0 | **Date:** 2026-12-05
> Canonical source of truth for system design, database schemas, RLS policies, edge functions, directory layout, and component architecture.

---

## 1. System Overview

```
┌─────────────────────────────────────────────────────────────┐
│                         BROWSER                             │
│   Vite + React + TypeScript + Tailwind  (apps/web)          │
│   Supabase Auth Client ─── Signed URL Requests              │
└────────────────┬──────────────────────────────┬─────────────┘
                 │ HTTPS / WS                   │ Signed URLs
     ┌───────────▼──────────┐         ┌─────────▼───────────┐
     │   Supabase Platform  │         │  Storage Buckets     │
     │  ┌────────────────┐  │         │  originals/ (priv)   │
     │  │  PostgreSQL 15  │  │         │  thumbs/   (priv)   │
     │  │  + pgvector     │  │         │  selfies/  (priv)   │
     │  │  + pgTAP        │  │         └─────────────────────┘
     │  └────────────────┘  │
     │  ┌────────────────┐  │         ┌─────────────────────┐
     │  │  Row-Level Sec │  │         │   FastAPI Worker     │
     │  │  (RLS Policies)│  │         │   (apps/worker)      │
     │  └────────────────┘  │  jobs   │   InsightFace / ONNX │
     │  ┌────────────────┐  │◄────────│   CPU-only, Docker   │
     │  │  Edge Functions│  │         │   /health endpoint   │
     │  │  (Deno runtime)│  │         └─────────────────────┘
     │  └────────────────┘  │
     └──────────────────────┘
```

---

## 2. Database Schema

### 2.1 Enumerations

```sql
CREATE TYPE event_status      AS ENUM ('active', 'closed', 'archived');
CREATE TYPE member_status     AS ENUM ('pending', 'active', 'revoked', 'left');
CREATE TYPE photo_proc_status AS ENUM ('uploaded', 'queued', 'processing', 'done', 'failed');
CREATE TYPE match_status      AS ENUM ('auto', 'review', 'accepted', 'rejected');
CREATE TYPE match_source      AS ENUM ('automatic', 'photographer', 'guest_report');
CREATE TYPE job_type          AS ENUM ('detect', 'enroll', 'match', 'cleanup');
CREATE TYPE job_status        AS ENUM ('queued', 'running', 'done', 'failed');
```

### 2.2 Core Tables

```sql
-- User profiles (auto-created via trigger on auth.users)
CREATE TABLE profiles (
  id           UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  avatar_url   TEXT,
  role         TEXT DEFAULT 'guest',   -- 'photographer' | 'guest'
  created_at   TIMESTAMPTZ DEFAULT now()
);

-- Events (private photo sessions)
CREATE TABLE events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id        UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  event_date      DATE,
  join_code_hash  TEXT NOT NULL UNIQUE,  -- SHA-256 of the plain code
  code_expires_at TIMESTAMPTZ,
  status          event_status DEFAULT 'active',
  expires_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT now()
);

-- Event membership
CREATE TABLE event_members (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id   UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status     member_status DEFAULT 'pending',
  joined_at  TIMESTAMPTZ DEFAULT now(),
  UNIQUE (event_id, user_id)
);

-- Join code brute-force protection
CREATE TABLE join_attempts (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES profiles(id),
  event_id   UUID REFERENCES events(id),
  attempted_at TIMESTAMPTZ DEFAULT now(),
  success    BOOLEAN DEFAULT false
);

-- Consent records
CREATE TABLE consents (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  event_id       UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  notice_version TEXT NOT NULL,
  consented_at   TIMESTAMPTZ DEFAULT now(),
  withdrawn_at   TIMESTAMPTZ,
  UNIQUE (user_id, event_id)
);

-- Photos uploaded by photographer
CREATE TABLE photos (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id          UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  storage_path      TEXT NOT NULL,  -- originals/event_id/photo_id.ext
  thumbnail_path    TEXT,
  sha256_hash       TEXT NOT NULL,
  width             INT,
  height            INT,
  processing_status photo_proc_status DEFAULT 'uploaded',
  created_at        TIMESTAMPTZ DEFAULT now(),
  UNIQUE (event_id, sha256_hash)  -- deduplication
);

-- Detected faces with embeddings
CREATE TABLE faces (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  photo_id      UUID NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
  embedding     VECTOR(512) NOT NULL,
  bbox          JSONB,           -- {x, y, w, h}
  quality_score FLOAT,
  matchable     BOOLEAN DEFAULT true,
  model_version TEXT NOT NULL,
  created_at    TIMESTAMPTZ DEFAULT now()
);

-- Guest selfie enrollments
CREATE TABLE enrollments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  event_id   UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  status     TEXT DEFAULT 'pending',  -- pending | complete | failed
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (user_id, event_id)
);

-- Per-selfie embeddings (multiple per enrollment)
CREATE TABLE enrollment_embeddings (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id UUID NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  embedding     VECTOR(512) NOT NULL,
  quality_score FLOAT,
  model_version TEXT NOT NULL,
  created_at    TIMESTAMPTZ DEFAULT now()
);

-- Match results
CREATE TABLE matches (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id UUID NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
  photo_id      UUID NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
  face_id       UUID NOT NULL REFERENCES faces(id) ON DELETE CASCADE,
  event_id      UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  similarity    FLOAT NOT NULL,
  status        match_status DEFAULT 'auto',
  source        match_source DEFAULT 'automatic',
  model_version TEXT NOT NULL,
  created_at    TIMESTAMPTZ DEFAULT now(),
  UNIQUE (enrollment_id, photo_id)  -- one result per guest per photo
);

-- Audit log for photographer decisions
CREATE TABLE audit_log (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id    UUID REFERENCES events(id),
  actor_id    UUID REFERENCES profiles(id),
  action      TEXT NOT NULL,
  target_type TEXT,
  target_id   UUID,
  metadata    JSONB,
  created_at  TIMESTAMPTZ DEFAULT now()
);

-- Background job queue
CREATE TABLE jobs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id   UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  type       job_type NOT NULL,
  status     job_status DEFAULT 'queued',
  payload    JSONB NOT NULL,
  attempts   INT DEFAULT 0,
  run_after  TIMESTAMPTZ DEFAULT now(),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  error      TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);
```

### 2.3 Indexes

```sql
-- Vector similarity search (HNSW, cosine)
CREATE INDEX idx_faces_embedding ON faces
  USING hnsw (embedding vector_cosine_ops);

-- Scoped queries
CREATE INDEX idx_faces_event      ON faces(event_id);
CREATE INDEX idx_matches_enroll   ON matches(enrollment_id);
CREATE INDEX idx_photos_event_status ON photos(event_id, processing_status);
CREATE INDEX idx_jobs_status_run  ON jobs(status, run_after);
```

---

## 3. Security Helper Functions

```sql
-- Returns true if the calling user owns the event
CREATE OR REPLACE FUNCTION is_event_owner(eid UUID)
RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM events WHERE id = eid AND owner_id = auth.uid()
  );
$$;

-- Returns true if the calling user is an active member of the event
CREATE OR REPLACE FUNCTION is_event_member(eid UUID)
RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM event_members
    WHERE event_id = eid AND user_id = auth.uid() AND status = 'active'
  );
$$;
```

---

## 4. Row-Level Security (RLS) Policies

### events
```sql
ALTER TABLE events ENABLE ROW LEVEL SECURITY;

-- Owner sees all their events
CREATE POLICY "owner_select" ON events FOR SELECT
  USING (owner_id = auth.uid());

-- Active members see the event
CREATE POLICY "member_select" ON events FOR SELECT
  USING (is_event_member(id));

-- Only owner can insert/update/delete
CREATE POLICY "owner_mutate" ON events FOR ALL
  USING (owner_id = auth.uid());
```

### event_members
```sql
ALTER TABLE event_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner_all" ON event_members FOR ALL
  USING (is_event_owner(event_id));

CREATE POLICY "self_select" ON event_members FOR SELECT
  USING (user_id = auth.uid());
```

### photos
```sql
ALTER TABLE photos ENABLE ROW LEVEL SECURITY;

-- Only the event owner can select/insert photos
CREATE POLICY "owner_all" ON photos FOR ALL
  USING (is_event_owner(event_id));

-- Guests CANNOT access photos directly (signed URL path only)
```

### faces
```sql
ALTER TABLE faces ENABLE ROW LEVEL SECURITY;

-- Faces are never exposed to guests directly
CREATE POLICY "owner_only" ON faces FOR ALL
  USING (is_event_owner(event_id));
```

### consents
```sql
ALTER TABLE consents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "self_only" ON consents FOR ALL
  USING (user_id = auth.uid());
```

### enrollments
```sql
ALTER TABLE enrollments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "self_or_owner" ON enrollments FOR SELECT
  USING (user_id = auth.uid() OR is_event_owner(event_id));

CREATE POLICY "self_insert" ON enrollments FOR INSERT
  WITH CHECK (user_id = auth.uid());
```

### matches
```sql
ALTER TABLE matches ENABLE ROW LEVEL SECURITY;

-- Guest sees only their own matches (via their enrollment)
CREATE POLICY "own_enrollment" ON matches FOR SELECT
  USING (
    enrollment_id IN (
      SELECT id FROM enrollments WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "owner_all" ON matches FOR ALL
  USING (is_event_owner(event_id));
```

---

## 5. Storage Buckets

| Bucket | Access | Path Convention |
|---|---|---|
| `originals` | Private | `{event_id}/{photo_id}.{ext}` |
| `thumbs` | Private | `{event_id}/{photo_id}.webp` |
| `selfies` | Private | `{event_id}/{user_id}/{selfie_n}.jpg` (deleted post-enrollment) |

**Signed URL expiry:** 15 minutes for downloads, 10 minutes for uploads.

---

## 6. Worker Architecture (FastAPI)

```
apps/worker/
  app/
    main.py       # /health, /worker/status, bearer-protected POST /jobs/process-batch, lifespan
    daemon.py     # WorkerDaemon loop offloading sync polling/cleanup via asyncio.to_thread
    jobs.py       # claim_jobs(), complete/fail backoff, save_photo_faces, save_enrollment_embeddings
    detection.py  # Buffalo_L face detection, quality gate, 512-dim ArcFace embedding
    imaging.py    # EXIF correction, WebP thumbnails, face crops
    enrollment.py # GuestEnrollmentProcessor + C-PRIV-02 raw selfie deletion
    matching.py   # MatchingEngine cosine similarity & dual thresholds (0.44 / 0.35)
    processor.py  # Job routing & processing coordinator
    cleanup.py    # EventCleanupProcessor: DB cascade + Storage deletion
    storage.py    # Signed download/upload & event storage sweep
    models.py     # InsightFace singleton loader
    metrics.py    # Latency & quality telemetry
    logger.py     # Structured logging with biometric/token redaction
    config.py     # Pydantic settings
    evaluation/   # Ground truth loader, sweep metrics, calibration, ablation, robustness
  tests/
  Dockerfile.production
```

### Job Claim Query (prevents double-processing)
```sql
UPDATE jobs
SET status = 'running', started_at = now(), attempts = attempts + 1
WHERE id = (
  SELECT id FROM jobs
  WHERE status = 'queued' AND run_after <= now()
  ORDER BY run_after ASC
  FOR UPDATE SKIP LOCKED
  LIMIT 1
)
RETURNING *;
```

---

## 7. Key Postgres RPCs (Edge Functions / DB Functions)

| RPC | Called By | Description |
|---|---|---|
| `create_event(name, date)` | Frontend | Creates event, generates+hashes join code, returns plain code once |
| `join_event(code)` | Frontend | Validates hash/expiry/status, creates pending membership |
| `approve_member(member_id)` | Photographer | Sets member status to active |
| `get_signed_upload_urls(event_id, filenames[])` | Frontend | Validates ownership, returns batch signed PUT URLs |
| `complete_upload(photo_id, sha256)` | Frontend | Inserts photo row, queues detect job |
| `get_my_photos(event_id, cursor, limit)` | Guest | Returns signed download URLs for matched photos only |
| `withdraw_consent(event_id)` | Guest | Deletes enrollment embeddings and all matches |

---

## 8. Directory Structure

```
facefind/
├── apps/
│   ├── web/                          # Vite + React + TypeScript + Tailwind
│   │   ├── src/
│   │   │   ├── pages/
│   │   │   │   ├── Landing.tsx
│   │   │   │   ├── Login.tsx
│   │   │   │   ├── EventList.tsx
│   │   │   │   ├── CreateEvent.tsx
│   │   │   │   ├── EventDetail.tsx
│   │   │   │   ├── Upload.tsx
│   │   │   │   ├── ReviewQueue.tsx
│   │   │   │   ├── JoinEvent.tsx
│   │   │   │   ├── Enroll.tsx
│   │   │   │   └── MyPhotos.tsx
│   │   │   ├── components/
│   │   │   │   ├── UploadDropzone.tsx
│   │   │   │   ├── PhotoGrid.tsx
│   │   │   │   ├── ConsentNotice.tsx
│   │   │   │   ├── ProgressBar.tsx
│   │   │   │   ├── ReviewCard.tsx
│   │   │   │   ├── SelfieGuide.tsx
│   │   │   │   ├── AuthGuard.tsx
│   │   │   │   ├── EventCard.tsx
│   │   │   │   ├── StatusBadge.tsx
│   │   │   │   └── EmptyState.tsx
│   │   │   ├── lib/
│   │   │   │   ├── supabase.ts       # Supabase client init
│   │   │   │   ├── hash.ts           # SHA-256 browser hashing
│   │   │   │   └── upload.ts         # Signed URL upload helpers
│   │   │   ├── hooks/
│   │   │   │   ├── useAuth.ts
│   │   │   │   ├── useEvent.ts
│   │   │   │   └── useMatches.ts
│   │   │   ├── store/
│   │   │   │   └── authStore.ts      # Zustand auth state
│   │   │   ├── App.tsx
│   │   │   └── main.tsx
│   │   ├── index.html
│   │   ├── vite.config.ts
│   │   ├── tsconfig.json
│   │   └── package.json
│   └── worker/                       # FastAPI + InsightFace
│       ├── app/
│       │   ├── main.py
│       │   ├── jobs.py
│       │   ├── faces.py
│       │   ├── matching.py
│       │   ├── cleanup.py
│       │   ├── storage.py
│       │   └── config.py
│       ├── tests/
│       │   ├── test_matching.py
│       │   ├── test_jobs.py
│       │   └── test_cleanup.py
│       ├── Dockerfile
│       └── requirements.txt
├── supabase/
│   ├── migrations/                   # 26 SQL migrations (`20261001000000` .. `20261106000000`)
│   ├── tests/                        # 23 pgTAP RLS & security SQL test suites
│   └── seed.sql
├── docs/
│   ├── decisions.md
│   ├── LICENSES.md
│   ├── evaluation.md
│   ├── system_architecture_and_api.md
│   ├── security_report.md
│   ├── disaster_recovery_runbook.md
│   ├── demo_walkthrough_guide.md
│   ├── demo_storyboard.json
│   ├── production_smoke_report.md
│   ├── vps_worker_runbook.md
│   └── web_deployment_runbook.md
├── docker-compose.yml
├── docker-compose.prod.yml
├── .github/
│   └── workflows/
│       └── ci.yml
└── README.md
```

---

*Last updated: 2026-12-05 | Architecture Owner: AK*
