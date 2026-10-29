# FAILURE.md — FaceFind Failure Modes & Recovery (FMEA)

> **Version:** 1.0.0 | **Date:** 2026-10-27
> Graceful degradation strategies for third-party outages, network drops, worker crashes, and AI/model timeouts.

---

## Severity Scale
| Level | Response Time | User Impact |
|---|---|---|
| P0 — Critical | Immediate | Core flow blocked for all users |
| P1 — High | < 1 hour | Core flow broken for subset |
| P2 — Medium | < 4 hours | Non-critical feature broken |
| P3 — Low | Next session | Minor UX issue |

---

## FM-001: Supabase Outage (Hosted Platform Down)

**Severity:** P0
**Affected Flows:** All (auth, DB reads/writes, storage)
**Likelihood:** Low (Supabase SLA: 99.9%)

### Failure Mode
Supabase hosted project returns 503 or connection timeout. All auth, DB queries, and storage signed URLs fail.

### User-Facing Behavior
- Show a full-screen maintenance banner: *"FaceFind is temporarily unavailable. Please try again in a few minutes."*
- Do not show a spinner indefinitely — detect network/API failure after 10 seconds and show the banner.

### Recovery
1. Check Supabase status page: `https://status.supabase.com`
2. If regional: no action needed, wait for recovery.
3. If project paused (free-tier limit): reactivate from dashboard.
4. Alert: set up a simple uptime monitor (e.g., UptimeRobot free tier) to ping `/health`.

### Prevention
- Keep a `pg_dump` backup of the schema and seed data in the repo (`supabase/migrations/`).
- If this becomes production: enable PITR on a paid Supabase tier.

---

## FM-002: Worker Crash Mid-Job

**Severity:** P1
**Affected Flows:** Photo detection, selfie enrollment, matching
**Likelihood:** Medium (OOM, process kill, VPS restart)

### Failure Mode
Worker process is killed while a job is `status = 'running'`. Job stays in `running` state indefinitely.

### Recovery Design
1. **Staleness check:** Worker on startup (and periodically) runs:
   ```sql
   UPDATE jobs SET status = 'queued', run_after = now() + interval '30 seconds'
   WHERE status = 'running' AND started_at < now() - interval '10 minutes';
   ```
2. **Max attempts:** Jobs with `attempts >= 3` are marked `failed` (not retried further).
3. **Idempotency:** Worker deletes existing output before re-inserting (faces, embeddings). No duplicates on retry.

### User-Facing Behavior
- Photos show `processing` status; if stuck > 15 minutes, show a "Processing taking longer than expected" message.
- Photographer dashboard "retry-failed" button re-queues failed jobs.

---

## FM-003: InsightFace Model Load Failure

**Severity:** P0 (worker can't start)
**Affected Flows:** All face processing
**Likelihood:** Low (model file missing or corrupt)

### Failure Mode
Model files not present or ONNX Runtime fails to load them.

### Recovery
1. `/health` endpoint returns `503` when model isn't loaded.
2. Worker does not accept jobs if model is not initialized.
3. Fix: check `onnxruntime-tools` compatibility, re-download model pack.

### Prevention
- Health check is part of Docker startup: `HEALTHCHECK CMD curl -f http://localhost:8000/health || exit 1`.
- Add model file checksum verification at startup.

---

## FM-004: Face Detection Returns Zero Faces (Normal Case)

**Severity:** P3 (expected behavior)
**Affected Flows:** Photo detection pipeline

### Failure Mode / Normal Case
Some photos contain no detectable faces (landscape, objects, backs of heads).

### Behavior
- `faces` table: zero rows for that `photo_id`.
- `photos.processing_status` → `done` (not `failed`).
- Photo is internally complete but will never match any guest.
- Guest will not see this photo (since no match row is created — correct behavior).

### User-Facing Behavior
- No special handling needed. Photo is "done" but simply never appears in any guest's gallery.

---

## FM-005: Enrollment Fails — Fewer than 3 Usable Selfies

**Severity:** P2
**Affected Flows:** Guest enrollment

### Failure Mode
Guest uploads 3–7 selfies but fewer than 3 pass the quality gate (too small, too blurry, no face detected).

### Behavior
- Worker reports per-selfie pass/fail result.
- `enrollments.status` → `failed`.
- Guest sees which selfies failed with a reason.
- Guest can re-upload selfies.

### User-Facing Behavior
- Show selfie guidance: *"Please use a clear, well-lit, front-facing photo without sunglasses."*
- Allow retry without requiring re-consent (consent remains valid).

---

## FM-006: Storage Signed URL Expiration During Download

**Severity:** P3
**Affected Flows:** Guest photo download

### Failure Mode
Guest loads the My Photos page, but waits > 15 minutes before clicking a photo. The signed URL is expired.

### Behavior
- Storage returns `403` or `404` on the expired URL.

### Recovery Design
- Frontend: detect `4xx` on image load; show a refresh icon.
- On refresh: re-request a new signed URL from `get_signed_download_url()`.
- Display: placeholder while loading + graceful error state.

---

## FM-007: Upload SHA-256 Collision (Deduplication Edge Case)

**Severity:** P3
**Affected Flows:** Photo upload

### Failure Mode
Two different photos at a different event have the same SHA-256 hash (cryptographically near-impossible but handled).

### Behavior
- The `UNIQUE (event_id, sha256_hash)` constraint is per-event, so cross-event collisions don't block anything.
- Within the same event, a true collision would incorrectly skip the second photo.
- Probability: negligible for portfolio scale.

### Mitigation
- Log and alert if duplication is skipped for a file not actually present in storage (hash collision vs genuine duplicate).

---

## FM-008: Join Code Rate Limit Triggers for Legitimate User

**Severity:** P2
**Affected Flows:** Guest join

### Failure Mode
Guest enters the wrong code 5 times (typo, different event), gets rate-limited, but has the correct code.

### User-Facing Behavior
- Show: *"Too many attempts. Please wait 10 minutes before trying again."*
- Timer countdown visible.
- Optionally: show photographer contact info (photographer's display name).

### Recovery
- Rate limit is per `(user_id, window)`, not per IP, so a VPN change won't bypass it.
- After 10 minutes, attempts reset automatically.

---

## FM-009: Network Drop During Multi-File Upload

**Severity:** P2
**Affected Flows:** Photo upload

### Failure Mode
Internet drops mid-upload with 50 of 500 photos uploaded.

### Behavior
- Files in-flight: upload fails, status = `failed`.
- Files not yet started: remain in the queue.
- Files completed: `photos` row + `jobs` row already inserted (safe).

### Recovery Design
- Retry button re-attempts only the failed files (not the whole batch).
- SHA-256 deduplication means re-uploading already-completed files is a no-op.

---

## FM-010: Database Migration Fails (Corrupt Migration)

**Severity:** P0 (during development)
**Affected Flows:** Schema initialization

### Failure Mode
`supabase db reset` or migration push fails due to a SQL error.

### Recovery
1. Fix the SQL in the migration file.
2. Run `supabase db reset` again (resets local state completely).
3. For hosted: `supabase db push --dry-run` first to validate.

### Prevention
- Run `supabase db reset` after every Day's work (as recommended in Appendix C).
- Test migrations in isolation before tagging a week.

---

## FM-011: Match Job Runs Before All Photos Are Processed

**Severity:** P2
**Affected Flows:** Face matching completeness

### Failure Mode
A match job runs for an enrollment immediately after enrollment, but 300 photos are still in the detect queue.

### Behavior (Accepted)
- Matching runs against only the photos with `faces` rows at that moment.
- A new match job is queued each time a detect job completes (to catch photos processed after enrollment).
- Eventual consistency: guest's gallery fills in as more photos are processed.

### User-Facing Behavior
- Show a "Still processing photos..." indicator if `photos.processing_status != 'done'` count > 0.
- Guest understands more results may appear.

---

*Last updated: 2026-10-27 | FMEA Owner: AK*
