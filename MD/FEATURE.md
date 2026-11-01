# FEATURE.md — FaceFind Feature Inventory

> **Version:** 1.0.0 | **Date:** 2026-10-27
> Definitive breakdown of what is built, what is planned, and what is explicitly out of scope. The source of truth for scope management.

---

## Legend
- ✅ **Built** — Implemented and tested
- 🔨 **Planned** — Scheduled for a specific week
- 🔭 **Post-v1.0** — Intentionally deferred; not in scope yet
- ❌ **Out of Scope** — Will not be built in this project

---

## 1. Authentication & User Management

| Feature | Status | Week | Notes |
|---|---|---|---|
| Email/password sign-up | 🔨 Planned | 1 | Supabase Auth |
| Email/password sign-in | 🔨 Planned | 1 | Supabase Auth |
| Auto-profile creation on sign-up | 🔨 Planned | 1 | DB trigger on auth.users |
| Protected routes (auth guard) | 🔨 Planned | 1 | `AuthGuard.tsx` wrapper |
| Session persistence on refresh | 🔨 Planned | 1 | Supabase client handles |
| Sign-out | 🔨 Planned | 1 | |
| Password reset | 🔭 Post-v1.0 | — | Low priority for portfolio |
| OAuth (Google / GitHub) | ❌ Out of Scope | — | Adds complexity; skip for v1 |
| Role selection at signup | 🔨 Planned | 1 | photographer / guest |
| Avatar upload | ❌ Out of Scope | — | Not needed |

---

## 2. Event Management (Photographer)

| Feature | Status | Week | Notes |
|---|---|---|---|
| Create event (name, date) | 🔨 Planned | 1 | |
| Generate 8-char join code (shown once) | 🔨 Planned | 1 | Code hashed in DB |
| Event list (own events) | 🔨 Planned | 1 | |
| Event detail page | 🔨 Planned | 1 | Status, member count, photo count |
| Approve / reject join requests | 🔨 Planned | 1 | |
| Revoke member access | 🔨 Planned | 5 | |
| Rotate join code | 🔨 Planned | 5 | Old hash replaced |
| Close event (stops new joins) | 🔨 Planned | 5 | |
| Archive event (triggers cleanup) | 🔨 Planned | 5 | |
| Event expiry (auto-cleanup) | 🔨 Planned | 5 | Cleanup job |
| Event analytics / stats | 🔭 Post-v1.0 | — | |
| Multiple photographers | ❌ Out of Scope | — | |

---

## 3. Photo Upload (Photographer)

| Feature | Status | Week | Notes |
|---|---|---|---|
| Drag-and-drop upload | 🔨 Planned | 2 | `UploadDropzone.tsx` |
| Multi-file select | 🔨 Planned | 2 | |
| Per-file upload progress | 🔨 Planned | 2 | `ProgressBar.tsx` |
| Concurrent upload limit (4) | 🔨 Planned | 2 | Enforced in upload helper |
| Retry on failure | 🔨 Planned | 2 | Per-file retry |
| SHA-256 deduplication (client-side) | 🔨 Planned | 2 | `hash.ts` |
| SHA-256 deduplication (server-side) | 🔨 Planned | 2 | DB unique constraint |
| File type validation (JPEG/PNG/WebP) | 🔨 Planned | 2 | |
| File size cap | 🔨 Planned | 2 | Configurable; suggest 20 MB |
| Duplicate summary report | 🔨 Planned | 2 | Show skipped count |
| Photo status count on event page | 🔨 Planned | 2 | uploaded / queued / done / failed |
| Retry-failed-uploads button | 🔨 Planned | 2 | |
| Signed upload URLs (short-lived) | 🔨 Planned | 2 | 10-min expiry |
| Photo metadata (width, height) | 🔨 Planned | 3 | Set by worker |
| Watermarking | ❌ Out of Scope | — | |
| Photo editing / cropping | ❌ Out of Scope | — | |

---

## 4. Face Detection & Embedding Pipeline (Worker)

| Feature | Status | Week | Notes |
|---|---|---|---|
| Worker skeleton (FastAPI + Docker) | 🔨 Planned | 3 | |
| Job claim with `FOR UPDATE SKIP LOCKED` | 🔨 Planned | 3 | |
| Job retry with exponential backoff | 🔨 Planned | 3 | |
| EXIF orientation fix | 🔨 Planned | 3 | |
| Resize image for detection | 🔨 Planned | 3 | |
| Thumbnail generation + storage | 🔨 Planned | 3 | WebP format |
| InsightFace detection (faces + landmarks) | 🔨 Planned | 3 | |
| 512-dim ArcFace embedding per face | 🔨 Planned | 3 | |
| Quality scoring (size + blur + confidence) | 🔨 Planned | 3 | |
| Quality gate (`matchable` flag) | 🔨 Planned | 3 | Below threshold: stored, not matched |
| Zero-face photos handled gracefully | 🔨 Planned | 3 | Photo marked done, no faces |
| Worker idempotency | 🔨 Planned | 3 | Replace faces on retry |
| `/health` endpoint | 🔨 Planned | 3 | |
| Structured logging (no images/embeddings in logs) | 🔨 Planned | 3 | |
| GPU acceleration | ❌ Out of Scope | — | v1 is CPU-only |
| Face clustering (unknown persons) | ❌ Out of Scope | — | |

---

## 5. Consent & Selfie Enrollment (Guest)

| Feature | Status | Week | Notes |
|---|---|---|---|
| Consent notice (DPDP-style) | ✅ Built | 4 | Version-tagged (`notice_version: '1.0'`) |
| Block enrollment before consent | ✅ Built | 4 | Hard gate in UI & RPC |
| Selfie upload UI (3–7 selfies) | ✅ Built | 4 | With guidance overlay (`Enroll.tsx`) |
| Selfie guidance overlay | ✅ Built | 4 | `SelfieGuide.tsx` |
| Reject enrollment < 3 usable selfies | ✅ Built | 4 | C-PERF-02 quality gate |
| Per-selfie pass/fail feedback | ✅ Built | 4 | Handled in worker & UI status |
| Worker embeds selfies + deletes files | ✅ Built | 4 | C-PRIV-02 & ADR-007 raw selfie purge |
| Enrollment status display | ✅ Built | 4 | pending / complete / failed |
| Multi-selfie re-enrollment | 🔭 Post-v1.0 | — | |
| Face quality feedback to guest | 🔭 Post-v1.0 | — | |

---

## 6. Face Matching

| Feature | Status | Week | Notes |
|---|---|---|---|
| Best-of-selfies matching strategy | ✅ Built | 4 | Max similarity across selfie embeddings |
| Two-threshold system (auto + review) | ✅ Built | 4 | ADR-005 (auto >=0.50, review 0.35-0.50) |
| Configurable threshold constants | ✅ Built | 4 | Tied to model_version |
| One result per guest per photo | ✅ Built | 4 | Unique constraint on matches(enrollment_id, photo_id) |
| Match job on new enrollment | ✅ Built | 4 | Enqueued by save_enrollment_embeddings |
| Match job on new photos | ✅ Built | 4 | Supported via match_photo_against_enrollments |
| Mean embedding strategy (ablation) | ✅ Built | 6 | `app/evaluation/ablation.py` for strategy comparison |
| Re-matching on model change | 🔭 Post-v1.0 | — | model_version tracking ready |
| Face blurring for non-match people | ❌ Out of Scope | — | |

---

## 7. My Photos (Guest Gallery)

| Feature | Status | Week | Notes |
|---|---|---|---|
| Thumbnail photo grid | ✅ Built | 4 | `PhotoGrid.tsx` |
| Paginated results | ✅ Built | 4 | Cursor-based timestamp pagination |
| Full-res preview / viewer | ✅ Built | 4 | `Lightbox.tsx` with zoom & arrow keys |
| Single photo download | ✅ Built | 4 | 15-min signed original URL (C-SEC-04) |
| Processing state (spinner) | ✅ Built | 4 | While worker matches run |
| Empty state | ✅ Built | 4 | `EmptyState.tsx` |
| "Not me" button | ✅ Built | 4 | FLOW.md Flow 6 false positive removal |
| "Missing photo" button | ✅ Built | 4 | Inquiries table & submit_guest_inquiry RPC |
| Select-multiple download | ✅ Built | 4 | Sequential batch signed download runner |
| Zip download | 🔭 Post-v1.0 | — | Client-side batch runner available |
| Sort / filter gallery | 🔭 Post-v1.0 | — | |
| Sharing (social) | ❌ Out of Scope | — | |

---

## 8. Photographer Review Queue

| Feature | Status | Week | Notes |
|---|---|---|---|
| Review queue UI | 🔨 Planned | 5 | `ReviewQueue.tsx` |
| Show face bounding box on photo | 🔨 Planned | 5 | |
| Accept / reject match | 🔨 Planned | 5 | Written to audit_log |
| Remove photo from distribution | 🔨 Planned | 5 | |
| Assign photo to guest manually | 🔭 Post-v1.0 | — | Complex edge case |
| Similarity score shown to photographer | 🔭 Post-v1.0 | — | Currently hidden; consider for UX |

---

## 9. Privacy & Data Lifecycle

| Feature | Status | Week | Notes |
|---|---|---|---|
| Consent withdrawal | 🔨 Planned | 5 | Full data deletion |
| Manual data deletion script | 🔨 Planned | 5 | For verification |
| Event expiry auto-cleanup | 🔨 Planned | 5 | Cleanup job |
| Leave event | 🔨 Planned | 5 | Guest-initiated |
| Audit log | 🔨 Planned | 5 | Photographer decisions |
| DPDP rights notice | 🔨 Planned | 4 | In ConsentNotice |
| Full account deletion | 🔭 Post-v1.0 | — | |

---

## 10. Evaluation Framework

| Feature | Status | Week | Notes |
|---|---|---|---|
| Labeled test dataset (300–500 photos) | ✅ Built | 6 | Generator & loader in `app/evaluation/` (consented photos outside Git) |
| Ground truth CSV | ✅ Built | 6 | photo_id + person_id pairs, condition tags, similarity, JSON/CSV round-trip |
| Condition tags (low light, sunglasses, etc.) | ✅ Built | 6 | LightingCondition, HeadPose (yaw/pitch/roll), OcclusionTag, QualityScore |
| Precision / recall / F1 at swept thresholds | ✅ Built | 6 | `BenchmarkMetricsCalculator.sweep_thresholds()` |
| Precision-recall curve | ✅ Built | 6 | High-granularity sweep table, PR-AUC (0.9849), ROC-AUC (0.9923) |
| Threshold selection and documentation | ✅ Built | 6 | Calibrated auto-accept (0.44) and review band (0.36) per C-ML-01 & C-ML-02 |
| Best-of-selfies vs mean embedding ablation | ✅ Built | 6 | Day 38 ablation study (`AblationEngine` & `docs/evaluation.md` §7) |
| Per-condition breakdown | ✅ Built | 6 | Stratified analysis across lighting, pose, occlusions, and lookalikes |
| Evaluation report (`docs/evaluation.md`) | ✅ Built | 6 | Generated by `CalibrationEngine.generate_markdown_report()` |

---

## 11. Testing & Security

| Feature | Status | Week | Notes |
|---|---|---|---|
| pgTAP RLS tests | 🔨 Planned | 1 | Cross-user, cross-event, pending member |
| Worker unit tests | 🔨 Planned | 3 | Idempotency, zero-face, retry |
| Automated cross-guest access tests | 🔨 Planned | 7 | |
| Expired/rotated code tests | 🔨 Planned | 7 | |
| Malformed upload tests | 🔨 Planned | 7 | |
| Direct storage path guessing tests | 🔨 Planned | 7 | |
| Deletion verification tests | 🔨 Planned | 7 | |
| GitHub Actions CI | 🔨 Planned | 7 | lint + tsc + unit + rls tests |
| E2E tests (Playwright) | 🔭 Post-v1.0 | — | |
| Load testing | 🔭 Post-v1.0 | — | |

---

## 12. Deployment & Documentation

| Feature | Status | Week | Notes |
|---|---|---|---|
| Local dev with supabase start + Docker Compose | 🔨 Planned | 7 | |
| Hosted Supabase project | 🔨 Planned | 8 | |
| Worker on VPS / container host | 🔨 Planned | 8 | CPU-only |
| Frontend on static host | 🔨 Planned | 8 | |
| README (setup + architecture + limitations) | 🔨 Planned | 8 | |
| Architecture diagram | 🔨 Planned | 8 | |
| Database diagram | 🔨 Planned | 8 | |
| Privacy + consent write-up | 🔨 Planned | 8 | |
| Demo event + two demo accounts | 🔨 Planned | 8 | |
| Demo video (2–3 minutes) | 🔨 Planned | 8 | |
| GitHub tags (week-1 through v1.0) | 🔨 Planned | 1→8 | End of each week |
| Cost estimator | ❌ Out of Scope | — | |
| Platform admin dashboard | ❌ Out of Scope | — | |

---

*Last updated: 2026-10-27 | Feature Owner: AK*
*Update Status column as development progresses.*
