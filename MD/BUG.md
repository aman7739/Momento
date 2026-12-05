# BUG.md — FaceFind Defect Tracker

> **Version:** 1.0.0 | **Date:** 2026-12-05
> Catalog of discovered bugs, root causes, regression tests, and resolution status. All bugs must be logged here before being fixed.

---

## Legend
| Status | Meaning |
|---|---|
| 🔴 Open | Not fixed |
| 🟡 In Progress | Being worked on |
| 🟢 Fixed | Resolved and regression tested |
| ⚫ Won't Fix | Accepted limitation; documented |
| 🔵 Duplicate | Merged into another bug |

---

## Bug Template
```
### BUG-XXX: [Short title]
**Severity:** Critical / High / Medium / Low
**Status:** 🔴 Open
**Discovered:** YYYY-MM-DD (Week N, Day N)
**Component:** frontend | worker | database | storage | auth
**Reporter:** AK

**Description:**
What happens vs what should happen.

**Steps to Reproduce:**
1. ...

**Root Cause:**
_To be determined / Identified as ..._

**Fix:**
_Not yet applied / Applied in commit abc123_

**Regression Test:**
_None / Test name or SQL to verify_
```

---

## Bugs — Week 1 (Foundation)

*No bugs reported yet — Week 1 not started.*

---

## Bugs — Week 2 (Upload)

*No bugs reported yet.*

---

## Bugs — Week 3 (Worker)

*No bugs reported yet.*

---

## Bugs — Week 4 (Enrollment & Matching)

*No bugs reported yet.*

---

## Bugs — Week 5 (Review & Deletion)

*No bugs reported yet.*

---

## Bugs — Week 6 (Evaluation)

*No bugs reported yet.*

---

## Bugs — Week 7 (Security & Performance)

*No bugs reported yet.*

---

## Bugs — Week 8 (Deployment)

*Certified cleanly in Week 8; post-v1.0.0 live hardening fixes logged below.*

---

## Bugs — Post-v1.0.0 Live Deployment Hardening

### BUG-001: Auth Lock Deadlock & Hosted Supabase RPC/Grant Mismatches
**Severity:** High | **Status:** 🟢 Fixed (`476225e`, `4873b28`)
**Component:** frontend | database
**Fix:** Applied migrations `20261104000000_fix_hosted_extensions_search_path.sql` & `20261105000000_fix_grants_and_hosted_rpcs.sql`, resolved GoTrue `navigatorLock` deadlock, improved logout resilience, and fixed `JoinEvent` loading state.

### BUG-002: Scrolled `MyPhotos` Hide Modal Positioned Off-Screen & Cross-Origin Download Blocked
**Severity:** High | **Status:** 🟢 Fixed (`f908be4`)
**Component:** frontend
**Root Cause:** `.reveal-up` used `animation-fill-mode: both` (`transform: translateY(0)`) on `MyPhotos.tsx`'s outer wrapper, creating a containing block that trapped `fixed inset-0` modals (`Dialog`/`Lightbox`) off-screen when scrolled; cross-origin `<a target="_blank" download>` after async `await` opened inline or was blocked.
**Fix:** Switched `.reveal-up` to `backwards`, rendered `Dialog` and `Lightbox` via `createPortal(..., document.body)`, added viewport-fixed error toast, and implemented `triggerBrowserDownload` Blob download in `apps/web/src/lib/gallery.ts`. Verified live on `/my-photos`.

### BUG-003: `375px` Mobile Horizontal Overflow on Navbar, Signup & Floating Gallery Controls
**Severity:** Medium | **Status:** 🟢 Fixed (`1238be5`)
**Component:** frontend
**Fix:** Eliminated `Navbar.tsx`/`ThemeToggle.tsx` clipping/wrapping, stacked `Signup.tsx` role cards (`grid-cols-1 sm:grid-cols-2`), wrapped `TabsList`, bounded `MyPhotos.tsx` floating action/error bars to `left-4 right-4`, and truncated long filenames (`min-w-0`) in `Upload.tsx`. Verified `0` overflow on `/`, `/login`, `/signup` at `375x812`.

### BUG-004: Worker Event Loop Blocking & Open-Redirect Guard Gap
**Severity:** Medium | **Status:** 🟢 Fixed (`4d3f316`)
**Component:** worker | frontend
**Fix:** Offloaded sync `run_once()`, stale-job, and expiry checks in `apps/worker/app/daemon.py` via `asyncio.to_thread(...)`, enforced Bearer `SUPABASE_SERVICE_KEY` auth on `POST /jobs/process-batch` in `production`, and validated `from` in `Login.tsx` (`startsWith('/') && !startsWith('//')`).

---

## Known Anti-Patterns (Pre-emptive)

These are common pitfalls documented to prevent bugs before they occur.

### AP-001: Double Job Claims (Worker Concurrency)
**Risk:** Two worker instances claim the same job.
**Prevention:** `FOR UPDATE SKIP LOCKED` in the job claim query. Never use a simple `SELECT + UPDATE` pattern.

### AP-002: Orphaned Storage Objects on Delete
**Risk:** Deleting a `photos` row cascades in the DB but leaves the file in the `originals/` storage bucket.
**Prevention:** Always delete storage objects in the cleanup job before (or after) deleting DB rows. Run the verification script after any deletion flow.

### AP-003: Signed URL Race Condition
**Risk:** A signed URL is issued for a photo that is then deleted before the URL is used.
**Prevention:** URLs expire in 15 minutes. If a download returns 404, the frontend should show a graceful "photo unavailable" state rather than an error.

### AP-004: Non-Idempotent Detect Job
**Risk:** If a detect job is retried (after a worker crash), duplicate face rows are inserted for the same photo.
**Prevention:** Always `DELETE FROM faces WHERE photo_id = $1` before inserting new faces in the detect job handler.

### AP-005: Consent Version Mismatch
**Risk:** Guest consented to version 1.0 of the notice, but version 1.1 was deployed without re-consent.
**Prevention:** Bump `notice_version` whenever the consent text changes. Check `consents.notice_version` against the current version at enrollment time.

### AP-006: RLS Bypass via Worker Service Key
**Risk:** The worker service key bypasses all RLS. A bug in the worker could read/write any event's data.
**Prevention:** Every worker query must explicitly filter by `event_id` from the job payload. The test in ADR-004 verifies this.

### AP-007: Join Code Hash Timing Attack
**Risk:** Comparing the stored hash to the computed hash using Python's `==` is vulnerable to timing attacks.
**Prevention:** Use `hmac.compare_digest()` or compare hashes server-side in PostgreSQL (constant-time via `crypto` extension or pg_crypto).

### AP-008: Embedding Leakage in Logs
**Risk:** A structured log formatter serializes a face object including its 512-dim embedding array.
**Prevention:** The logging config must explicitly exclude any field named `embedding`, `vector`, or `embeddings`. Validate this in worker tests.

---

## Resolved Bugs (Archive)

*See BUG-001 through BUG-004 above (`476225e`, `4873b28`, `4d3f316`, `f908be4`, `1238be5`).*

---

*Last updated: 2026-12-05 | Bug tracker owner: AK*
*Add bugs in chronological order. Do not delete resolved bugs — mark them 🟢 Fixed.*
