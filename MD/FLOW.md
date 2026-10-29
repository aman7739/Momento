# FLOW.md — FaceFind Behavioral Sequences

> **Version:** 1.0.0 | **Date:** 2026-10-27
> End-to-end user journeys and sequence diagrams for all primary flows. These define the behavioral contract between frontend, database, and worker.

---

## Flow 1: Photographer — Event Creation

```
Photographer                  Frontend                Supabase DB
    │                             │                        │
    │── Fill event form ─────────►│                        │
    │                             │── RPC: create_event() ─►│
    │                             │   (name, event_date)    │
    │                             │                        │── Generate random 8-char code
    │                             │                        │── Store SHA-256(code)
    │                             │                        │── INSERT INTO events
    │                             │◄── Returns plain code ─│  (shown once)
    │◄── Show code + copy btn ───│                        │
    │                             │                        │
    │── Optional: copy code ─────►│                        │
    │                             │                        │
```

**Rules:**
- Plain code is shown exactly once; refresh loses it.
- Database stores only the hash.
- Code expires after the configured window (default: 30 days or event date + 7 days).

---

## Flow 2: Guest — Joining an Event

```
Guest                   Frontend          Supabase DB         Photographer
  │                         │                  │                    │
  │── Enter join code ─────►│                  │                    │
  │                         │── RPC: join_event(code) ─────────────►│
  │                         │                  │── Check join_attempts (rate limit)
  │                         │                  │── Hash code, compare to stored hash
  │                         │                  │── Check code_expires_at
  │                         │                  │── Check event.status = 'active'
  │                         │                  │── INSERT event_members (status: pending)
  │                         │◄── "Awaiting approval" ──────────────│
  │◄── Awaiting screen ────│                  │                    │
  │                         │                  │─── Notify photographer (future) ─►│
  │                         │                  │                    │── Approve/Reject
  │                         │                  │◄─── update member status ─────────│
  │◄── Access granted ─────│◄── realtime push ─│                    │
```

**Rules:**
- Max 5 failed attempts per 10-minute window → 429 block.
- Wrong code never reveals whether the event exists.
- Pending members cannot access any event data.

---

## Flow 3: Photographer — Bulk Photo Upload

```
Photographer           Frontend (UploadDropzone)        Supabase DB         Storage
    │                              │                         │                  │
    │── Drag 500 photos ──────────►│                         │                  │
    │                              │── SHA-256 each file     │                  │
    │                              │── Validate type + size  │                  │
    │                              │── RPC: get_signed_urls()─►                 │
    │                              │   (event_id, filenames[])│                 │
    │                              │◄─ signed PUT URLs ───────│                 │
    │                              │                         │                  │
    │                              │── Upload batch (4 concur.) ───────────────►│
    │                              │── Per-file progress bar │                  │
    │◄── Progress feedback ────────│                         │                  │
    │                              │── On each complete:     │                  │
    │                              │── RPC: complete_upload()─►                 │
    │                              │   (photo_id, sha256)    │── INSERT photos  │
    │                              │                         │── INSERT jobs (detect)
    │                              │── Skip duplicates       │                  │
    │◄── Summary (done/dupes/fail)─│                         │                  │
```

**Rules:**
- SHA-256 checked client-side first; server also enforces uniqueness.
- Concurrent upload limit: 4 files.
- Failed uploads can be retried individually.

---

## Flow 4: Worker — Face Detection & Embedding

```
Worker (FastAPI)              Supabase DB                  Storage
     │                              │                          │
     │── Poll: claim detect job ───►│                          │
     │   (FOR UPDATE SKIP LOCKED)   │                          │
     │◄─ job payload (photo_id) ────│                          │
     │                              │                          │
     │── Fetch signed download URL ─►                          │
     │                              │                          │
     │── GET photo from storage ────────────────────────────►│
     │◄─ image bytes ───────────────────────────────────────│
     │                              │                          │
     │── Fix EXIF orientation       │                          │
     │── Resize for detection       │                          │
     │── Generate thumbnail         │                          │
     │── PUT thumbnail to storage ───────────────────────────►│
     │                              │                          │
     │── InsightFace: detect faces  │                          │
     │── For each face:             │                          │
     │   ├── Check quality gate     │                          │
     │   ├── Generate 512-dim embed │                          │
     │   └── INSERT INTO faces ────►│                          │
     │                              │── UPDATE photos: done    │
     │── UPDATE job: done ─────────►│                          │
     │                              │                          │
     │  [If worker crashes mid-job] │                          │
     │── On restart: retry job ────►│                          │
     │── DELETE existing faces for  │                          │
     │   that photo_id first ──────►│ (idempotency)            │
```

---

## Flow 5: Guest — Consent & Selfie Enrollment

```
Guest               Frontend              Supabase DB            Worker
  │                     │                      │                    │
  │── View consent ────►│                      │                    │
  │                     │── Show ConsentNotice │                    │
  │── Accept ──────────►│                      │                    │
  │                     │── INSERT consents ───►│                   │
  │                     │   (user_id, event_id, notice_version)     │
  │                     │                      │                    │
  │── Upload 3–7 selfies►│                     │                    │
  │                     │── GET signed upload URLs ────────────────►
  │                     │── PUT selfies to storage/selfies/{uid}/   │
  │                     │── INSERT enrollments ►│                   │
  │                     │── INSERT jobs (enroll)►│                  │
  │◄── "Processing..." ─│                      │                    │
  │                     │                      │──── claim job ────►│
  │                     │                      │                    │── Download selfies
  │                     │                      │                    │── Detect + embed each
  │                     │                      │                    │── Quality check (≥3 needed)
  │                     │                      │                    │── INSERT enrollment_embeddings
  │                     │                      │                    │── DELETE selfie storage files
  │                     │                      │◄─ UPDATE enrollment: complete
  │                     │                      │── INSERT jobs (match)
  │◄── "Ready to search"─│◄── realtime ────────│                   │
```

---

## Flow 6: Guest — Viewing My Photos

```
Guest                Frontend              Supabase DB            Storage
  │                      │                     │                     │
  │── Navigate to /my-photos ────────────────►│                     │
  │                      │── RPC: get_my_photos(event_id, cursor)   │
  │                      │                     │── Check enrollment exists
  │                      │                     │── JOIN matches WHERE status IN ('auto','accepted')
  │                      │                     │── ORDER BY created_at DESC
  │                      │                     │── LIMIT 20
  │                      │◄── photo_ids + metadata ────────────────│
  │                      │                     │                     │
  │                      │── For each photo:   │                     │
  │                      │── GET signed URL ─► │                     │
  │                      │◄── signed thumb URLs│                     │
  │◄── PhotoGrid renders─│                     │                     │
  │                      │                     │                     │
  │── Click photo ───────►│                    │                     │
  │                      │── GET signed original URL ──────────────►│
  │◄── Full-res preview ─│                    │                     │
  │                      │                     │                     │
  │── "Not me" button ───►│                   │                     │
  │                      │── UPDATE match:     │                     │
  │                      │   status='rejected', source='guest_report'│
  │◄── Photo hidden ─────│                     │                     │
```

---

## Flow 7: Photographer — Review Queue

```
Photographer           Frontend (ReviewQueue)        Supabase DB
    │                              │                      │
    │── Navigate to /review ──────►│                      │
    │                              │── SELECT matches WHERE status='review'
    │                              │── JOIN photos, faces  │
    │◄── Review cards (face box + photo preview) ────────│
    │                              │                      │
    │── Accept match ─────────────►│                      │
    │                              │── UPDATE match: status='accepted', source='photographer'
    │                              │── INSERT audit_log   │
    │◄── Card removed from queue ─│                      │
    │                              │                      │
    │── Reject match ─────────────►│                      │
    │                              │── UPDATE match: status='rejected'
    │                              │── INSERT audit_log   │
    │◄── Card removed from queue ─│                      │
    │                              │                      │
    │── Remove photo (all guests)─►│                     │
    │                              │── DELETE photo row   │
    │                              │── Storage cleanup job│
    │◄── Confirmed ───────────────│                      │
```

---

## Flow 8: Guest — Consent Withdrawal & Data Deletion

```
Guest                Frontend              Supabase DB            Storage
  │                      │                     │                     │
  │── Settings → Delete my data ────────────►│                     │
  │◄── Confirmation modal│                     │                     │
  │── Confirm ───────────►│                   │                     │
  │                      │── RPC: withdraw_consent(event_id)        │
  │                      │                     │── DELETE enrollment_embeddings
  │                      │                     │── DELETE matches WHERE enrollment_id = ...
  │                      │                     │── UPDATE consent: withdrawn_at = now()
  │                      │                     │── UPDATE enrollment: status = 'withdrawn'
  │                      │                     │── DELETE selfies from storage (if any remain)
  │◄── "Data deleted" ───│                    │                     │
  │                      │                     │                     │
  │  [Verification]      │                     │                     │
  │  (dev/script only)   │── verify_deletion() │                     │
  │                      │                     │── COUNT(*) = 0 for all tables
```

---

## Flow 9: Event Expiry Cleanup (Automated)

```
Worker (cleanup job)              Supabase DB                    Storage
        │                              │                              │
        │── Poll: claim cleanup job ───►│                             │
        │◄── job payload (event_id)    │                             │
        │                              │                              │
        │── DELETE FROM matches WHERE event_id = $1 ─────────────────►
        │── DELETE FROM enrollment_embeddings (cascade) ──────────────►
        │── DELETE FROM enrollments WHERE event_id = $1 ──────────────►
        │── DELETE FROM faces WHERE event_id = $1 ────────────────────►
        │── DELETE FROM photos WHERE event_id = $1 ───────────────────►
        │── List storage objects: originals/{event_id}/* ─────────────►│
        │── Delete each object ────────────────────────────────────────►│
        │── List + delete thumbs/{event_id}/* ────────────────────────►│
        │── UPDATE events: status = 'archived' ───────────────────────►│
        │── UPDATE job: done ───────────────────────────────────────►   │
```

---

*Last updated: 2026-10-27 | Flow Owner: AK*
