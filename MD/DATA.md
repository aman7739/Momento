# DATA.md — FaceFind Data Contracts

> **Version:** 1.0.0 | **Date:** 2026-12-05
> Canonical data models, JSON payload definitions, ownership rules, and cascade deletion policies.

---

## 1. Canonical Data Models

### 1.1 Profile
```typescript
interface Profile {
  id: string;           // UUID — matches auth.users.id
  display_name: string;
  avatar_url: string | null;
  role: 'photographer' | 'guest';
  created_at: string;   // ISO 8601
}
```
**Ownership:** Users own their own profile row. No other user can read it.
**Cascade:** Deleting `auth.users` cascades to `profiles` (FK ON DELETE CASCADE).

---

### 1.2 Event
```typescript
interface Event {
  id: string;                       // UUID
  owner_id: string;                 // Profile UUID
  name: string;
  event_date: string | null;        // ISO 8601 date
  join_code_hash: string;           // SHA-256 hex of the plain code
  code_expires_at: string | null;   // ISO 8601
  status: 'active' | 'closed' | 'archived';
  expires_at: string | null;        // ISO 8601 — triggers cleanup job
  created_at: string;
}
```
**Exposed to frontend:** All fields except `join_code_hash` (never sent to client).
**Plain code:** Returned once from `create_event()` RPC, not stored.

---

### 1.3 EventMember
```typescript
interface EventMember {
  id: string;
  event_id: string;
  user_id: string;
  status: 'pending' | 'active' | 'revoked' | 'left';
  joined_at: string;
}
```
**Uniqueness:** `(event_id, user_id)` — one membership per user per event.
**Cascade:** Deleting event cascades to event_members.

---

### 1.4 Photo
```typescript
interface Photo {
  id: string;
  event_id: string;
  storage_path: string;     // originals/{event_id}/{photo_id}.{ext}
  thumbnail_path: string | null;  // thumbs/{event_id}/{photo_id}.webp
  sha256_hash: string;      // hex — used for deduplication
  width: number | null;
  height: number | null;
  processing_status: 'uploaded' | 'queued' | 'processing' | 'done' | 'failed';
  created_at: string;
}
```
**Access:** Never exposed directly to guests. Guests receive only signed URLs via `get_my_photos()`.
**Cascade:** Deleting event cascades to photos; deleting photo cascades to faces and matches.

---

### 1.5 Face
```typescript
interface Face {
  id: string;
  event_id: string;
  photo_id: string;
  embedding: number[];      // float32[512] — cosine similarity space
  bbox: {
    x: number;
    y: number;
    w: number;
    h: number;
  } | null;
  quality_score: number | null;   // 0.0 – 1.0
  matchable: boolean;       // false = too small/blurry/extreme angle
  model_version: string;    // e.g. "insightface-buffalo_l-v1"
  created_at: string;
}
```
**Access:** Never exposed to any frontend client — photographer or guest.
**Cascade:** Deleting event cascades to faces.

---

### 1.6 Consent
```typescript
interface Consent {
  id: string;
  user_id: string;
  event_id: string;
  notice_version: string;   // e.g. "1.0"
  consented_at: string;
  withdrawn_at: string | null;
}
```
**Uniqueness:** `(user_id, event_id)` — one consent record per guest per event.
**Cascade:** Deleting event cascades to consents.

---

### 1.7 Enrollment
```typescript
interface Enrollment {
  id: string;
  user_id: string;
  event_id: string;
  status: 'pending' | 'complete' | 'failed' | 'withdrawn';
  created_at: string;
}
```
**Uniqueness:** `(user_id, event_id)`.
**Cascade:** Deleting event cascades to enrollments, which cascade to enrollment_embeddings and matches.

---

### 1.8 EnrollmentEmbedding
```typescript
interface EnrollmentEmbedding {
  id: string;
  enrollment_id: string;
  embedding: number[];        // float32[512]
  quality_score: number | null;
  model_version: string;
  created_at: string;
}
```
**Access:** Never exposed to any client.
**Deletion:** Deleted immediately on consent withdrawal. Also deleted at event expiry.
**Source selfie:** Deleted from storage after this row is inserted.

---

### 1.9 Match
```typescript
interface Match {
  id: string;
  enrollment_id: string;
  photo_id: string;
  face_id: string;
  event_id: string;
  similarity: number;         // cosine similarity, 0.0 – 1.0
  status: 'auto' | 'review' | 'accepted' | 'rejected';
  source: 'automatic' | 'photographer' | 'guest_report';
  model_version: string;
  created_at: string;
}
```
**Uniqueness:** `(enrollment_id, photo_id)` — one result per guest per photo.
**Guest visibility:** Only `status IN ('auto', 'accepted')` are returned to guests.
**Similarity score:** Never exposed to the guest (internal only).

---

### 1.10 Job
```typescript
interface Job {
  id: string;
  event_id: string;
  type: 'detect' | 'enroll' | 'match' | 'cleanup';
  status: 'queued' | 'running' | 'done' | 'failed';
  payload: JobPayload;
  attempts: number;
  run_after: string;          // ISO 8601 — for retry backoff
  started_at: string | null;
  finished_at: string | null;
  error: string | null;
  created_at: string;
}
```

---

## 2. Job Payload Schemas

### 2.1 Detect Job
```json
{
  "type": "detect",
  "event_id": "uuid",
  "photo_id": "uuid",
  "storage_path": "originals/event_id/photo_id.jpg"
}
```

### 2.2 Enroll Job
```json
{
  "type": "enroll",
  "event_id": "uuid",
  "enrollment_id": "uuid",
  "user_id": "uuid",
  "selfie_paths": [
    "selfies/event_id/user_id/1.jpg",
    "selfies/event_id/user_id/2.jpg",
    "selfies/event_id/user_id/3.jpg"
  ]
}
```

### 2.3 Match Job
```json
{
  "type": "match",
  "event_id": "uuid",
  "enrollment_id": "uuid"
}
```

### 2.4 Cleanup Job
```json
{
  "type": "cleanup",
  "event_id": "uuid",
  "scope": "event_expiry" | "member_withdrawal",
  "user_id": "uuid | null"
}
```

---

## 3. RPC Response Schemas

### 3.1 `create_event()` Response
```json
{
  "event_id": "uuid",
  "plain_code": "AB3KF7PQ",
  "expires_at": "2026-11-27T00:00:00Z"
}
```
> ⚠️ `plain_code` is returned once only. The caller must show and copy it immediately.

### 3.2 `get_my_photos()` Response
```json
{
  "photos": [
    {
      "photo_id": "uuid",
      "thumbnail_url": "https://...signed...",
      "thumbnail_expires_at": "2026-10-27T09:30:00Z",
      "status": "auto"
    }
  ],
  "next_cursor": "uuid | null",
  "total_count": 42
}
```
> ⚠️ `similarity` is intentionally excluded. No vector data leaves the server.

### 3.3 `get_signed_download_url()` Response
```json
{
  "photo_id": "uuid",
  "original_url": "https://...signed...",
  "expires_at": "2026-10-27T09:15:00Z"
}
```

---

## 4. Ownership Rules

| Resource | Owner | Can Read | Can Write | Can Delete |
|---|---|---|---|---|
| Profile | Self | Self | Self | Self |
| Event | Photographer | Photographer + active members (limited) | Photographer | Photographer |
| EventMember | Photographer | Self, Photographer | Photographer | Photographer |
| Photo | Photographer | Photographer only (guests via signed URLs) | Photographer | Photographer |
| Face | System (worker) | Nobody (frontend) | Worker only | Worker / Expiry job |
| Consent | Self | Self | Self | Self (via withdrawal) |
| Enrollment | Self | Self + Photographer | Self | Self (via withdrawal) |
| EnrollmentEmbedding | System (worker) | Nobody | Worker only | Worker / Withdrawal |
| Match | System (worker) | Self (filtered), Photographer | Worker, Photographer | System / Expiry |
| Job | System (worker) | Worker | Worker | Worker |

---

## 5. Cascade Deletion Policies

```
auth.users
  └─ profiles (CASCADE)
       └─ events (CASCADE, where owner_id)
            ├─ event_members (CASCADE)
            ├─ photos (CASCADE)
            │    ├─ faces (CASCADE)
            │    └─ matches (CASCADE)
            ├─ consents (CASCADE)
            ├─ enrollments (CASCADE)
            │    ├─ enrollment_embeddings (CASCADE)
            │    └─ matches (CASCADE, via enrollment_id)
            └─ jobs (CASCADE)

Storage cleanup (manual — must be triggered by cleanup job):
  originals/{event_id}/*  → deleted by cleanup job on expiry
  thumbs/{event_id}/*     → deleted by cleanup job on expiry
  selfies/*/              → deleted by worker after enrollment
```

> **Rule:** Database cascades handle rows. Storage objects must be explicitly deleted by the cleanup worker (no automatic cascade in S3-compatible storage).

---

## 6. Data Minimization Policy

| Data | Retention | Deleted When |
|---|---|---|
| Selfie images | Hours (post-enrollment) | After worker generates embeddings |
| Face embeddings (non-enrolled) | Event lifetime | Event expiry |
| Enrollment embeddings | Event lifetime or consent withdrawal | Event expiry OR withdrawal |
| Match results | Event lifetime | Event expiry OR enrollment withdrawal |
| Audit log | Indefinite (for portfolio) | Manual (see ROLLBACK.md) |
| Profiles | Account lifetime | User deletes account |

*Post-v1.0.0 adaptive feedback (`20261106000000_adaptive_feedback_calibration.sql`) records per-enrollment calibration signals on `Not-Me` feedback and solo-selfie preference without exposing biometric vectors to clients.*

---

*Last updated: 2026-12-05 | Data Contract Owner: AK*
