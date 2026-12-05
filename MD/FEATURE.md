# FEATURE.md — FaceFind Feature Inventory

> **Version:** 1.0.0 | **Date:** 2026-12-05
> Definitive breakdown of what is built, what is planned, and what is explicitly out of scope. The source of truth for scope management.

---

## Legend
- ✅ **Built** — Implemented and tested
- 🔨 **Planned** — Remaining / in queue
- 🔭 **Post-v1.0** — Intentionally deferred; not in scope yet
- ❌ **Out of Scope** — Will not be built in this project

---

## 1. Authentication & User Management

| Feature | Status | Week | Notes |
|---|---|---|---|
| Email/password sign-up | ✅ Built | 1 | Supabase Auth |
| Email/password sign-in | ✅ Built | 1 | Supabase Auth + open-redirect validation on `from` |
| Auto-profile creation on sign-up | ✅ Built | 1 | DB trigger on auth.users |
| Protected routes (auth guard) | ✅ Built | 1 | `AuthGuard.tsx` wrapper |
| Session persistence on refresh | ✅ Built | 1 | Supabase client + resilient logout / lock handling |
| Sign-out | ✅ Built | 1 | |
| Password reset | 🔭 Post-v1.0 | — | Low priority for portfolio |
| OAuth (Google / GitHub) | ❌ Out of Scope | — | Adds complexity; skip for v1 |
| Role selection at signup | ✅ Built | 1 | photographer / guest (`Signup.tsx`) |
| Avatar upload | ❌ Out of Scope | — | Not needed |

---

## 2. Event Management (Photographer)

| Feature | Status | Week | Notes |
|---|---|---|---|
| Create event (name, date) | ✅ Built | 1 | |
| Generate 8-char join code (shown once) | ✅ Built | 1 | Code hashed in DB + `EventInviteShareCard.tsx` QR pass |
| Event list (own events) | ✅ Built | 1 | |
| Event detail page | ✅ Built | 1 | Status, member count, photo count, compliance console |
| Approve / reject join requests | ✅ Built | 1 | |
| Revoke member access | ✅ Built | 5 | |
| Rotate join code | ✅ Built | 5 | Old hash replaced |
| Close event (stops new joins) | ✅ Built | 5 | |
| Archive event (triggers cleanup) | ✅ Built | 5 | |
| Event expiry (auto-cleanup) | ✅ Built | 5 | Cleanup job (`cleanup.py`) |
| Event analytics / stats | 🔭 Post-v1.0 | — | |
| Multiple photographers | ❌ Out of Scope | — | |

---

## 3. Photo Upload (Photographer)

| Feature | Status | Week | Notes |
|---|---|---|---|
| Drag-and-drop upload | ✅ Built | 2 | `UploadDropzone.tsx` |
| Multi-file select | ✅ Built | 2 | |
| Per-file upload progress | ✅ Built | 2 | `ProgressBar.tsx` |
| Concurrent upload limit (4) | ✅ Built | 2 | Enforced in upload helper |
| Retry on failure | ✅ Built | 2 | Per-file retry |
| SHA-256 deduplication (client-side) | ✅ Built | 2 | `hash.ts` |
| SHA-256 deduplication (server-side) | ✅ Built | 2 | DB unique constraint |
| File type validation (JPEG/PNG/WebP) | ✅ Built | 2 | |
| File size cap | ✅ Built | 2 | Configurable; 20 MB app cap (50 MB bucket ceiling) |
| Duplicate summary report | ✅ Built | 2 | Show skipped count |
| Photo status count on event page | ✅ Built | 2 | uploaded / queued / done / failed |
| Retry-failed-uploads button | ✅ Built | 2 | |
| Signed upload URLs (short-lived) | ✅ Built | 2 | 10-min expiry |
| Photo metadata (width, height) | ✅ Built | 3 | Set by worker |
| Watermarking | ❌ Out of Scope | — | |
| Photo editing / cropping | ❌ Out of Scope | — | |

---

## 4. Face Detection & Embedding Pipeline (Worker)

| Feature | Status | Week | Notes |
|---|---|---|---|
| Worker skeleton (FastAPI + Docker) | ✅ Built | 3/8 | Multi-stage `Dockerfile.production` + `docker-compose.prod.yml` |
| Job claim with `FOR UPDATE SKIP LOCKED` | ✅ Built | 3 | `jobs.py` / `claim_jobs` RPC |
| Job retry with exponential backoff | ✅ Built | 3 | |
| EXIF orientation fix | ✅ Built | 3 | `imaging.py` |
| Resize image for detection | ✅ Built | 3 | |
| Thumbnail generation + storage | ✅ Built | 3 | WebP format in `thumbs/` |
| InsightFace detection (faces + landmarks) | ✅ Built | 3 | `buffalo_l` (`SCRFD-2.5G`) |
| 512-dim ArcFace embedding per face | ✅ Built | 3 | `ArcFace-r50` |
| Quality scoring (size + blur + confidence) | ✅ Built | 3 | |
| Quality gate (`matchable` flag) | ✅ Built | 3 | Below threshold: stored, not matched |
| Zero-face photos handled gracefully | ✅ Built | 3 | Photo marked done, no faces |
| Worker idempotency | ✅ Built | 3 | Replace faces on retry |
| `/health` endpoint | ✅ Built | 3 | Non-blocking event loop (`asyncio.to_thread` in `daemon.py`) |
| Structured logging (no images/embeddings in logs) | ✅ Built | 3/7 | `logger.py` recursive scrubbing (`embedding`, `vector`, tokens) |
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
| Review queue UI | ✅ Built | 5 | `ReviewQueue.tsx` |
| Show face bounding box on photo | ✅ Built | 5 | `ReviewCard.tsx` |
| Accept / reject match | ✅ Built | 5 | Written to `audit_log` |
| Remove photo from distribution | ✅ Built | 5 | |
| Assign photo to guest manually | 🔭 Post-v1.0 | — | Complex edge case |
| Similarity score shown to photographer | 🔭 Post-v1.0 | — | Currently hidden; consider for UX |

---

## 9. Privacy & Data Lifecycle

| Feature | Status | Week | Notes |
|---|---|---|---|
| Consent withdrawal | ✅ Built | 5 | Full transactional data deletion (`withdraw_consent`) |
| Manual data deletion script | ✅ Built | 5 | `scripts/verify_deletion.py` |
| Event expiry auto-cleanup | ✅ Built | 5 | Cleanup job (`cleanup.py`) |
| Leave event | ✅ Built | 5 | Guest-initiated (`leave_event` RPC) |
| Audit log | ✅ Built | 5/7 | Append-only immutable `audit_log` + `AuditLogViewer.tsx` JSON export |
| DPDP rights notice | ✅ Built | 4 | Versioned `ConsentNotice.tsx` (`v1.0`) |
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
| Threshold selection and documentation | ✅ Built | 6 | Calibrated auto-accept (0.44) and review band (0.35–0.44) per C-ML-01 & C-ML-02 |
| Best-of-selfies vs mean embedding ablation | ✅ Built | 6 | Day 38 ablation study (`AblationEngine` & `docs/evaluation.md` §7) |
| Per-condition breakdown | ✅ Built | 6 | Stratified analysis across lighting, pose, occlusions, and lookalikes |
| Evaluation report (`docs/evaluation.md`) | ✅ Built | 6 | Generated by `CalibrationEngine.generate_markdown_report()` |

---

## 11. Testing & Security

| Feature | Status | Week | Notes |
|---|---|---|---|
| pgTAP RLS tests | ✅ Built | 1–7 | 23 pgTAP suites in `supabase/tests/` |
| Worker unit tests | ✅ Built | 3–8 | 155/155 tests passing (`apps/worker/tests/run_tests.py`) |
| Automated cross-guest access tests | ✅ Built | 7 | `19_security_cross_user_pentest.sql` + `cross_user_pentest.test.ts` |
| Expired/rotated code tests | ✅ Built | 7 | `rate_limiting_dos.test.ts` & SQL rate-limit hardening |
| Malformed upload tests | ✅ Built | 2/7 | `upload_edge_cases.test.ts` & `input_fuzzing_injection.test.ts` |
| Direct storage path guessing tests | ✅ Built | 2/7 | `storage_contracts.test.ts` & RLS policies |
| Deletion verification tests | ✅ Built | 5/7 | `consent_withdrawal.test.ts` + `audit_logging_compliance.test.ts` |
| GitHub Actions CI | ✅ Built | 7/8 | `lint` + `typecheck` + `test` + `build` + worker checks (`.github/workflows/ci.yml`) |
| E2E tests (Playwright) | 🔭 Post-v1.0 | — | |
| Load testing | 🔭 Post-v1.0 | — | |

---

## 12. Deployment, UI Craft & Post-v1.0 Production Polish

| Feature | Status | Week | Notes |
|---|---|---|---|
| Local dev with supabase start + Docker Compose | ✅ Built | 7/8 | `docker-compose.prod.yml` verified healthy locally |
| Hosted Supabase project | ✅ Built | 8/Post | Live on `opnkxmvreinffpdhwtpz` (26 migrations applied) |
| Worker on VPS / container host | 🔨 Planned (24/7 cloud host) | 8/Post | `Dockerfile.production` ready; 24/7 free cloud deploy next |
| Frontend on static host | ✅ Built | 8/Post | Live on Vercel (`https://momento-e.vercel.app/`) |
| README (setup + architecture + limitations) | ✅ Built | 8/Post | Root `README.md` + `MD/` + `docs/` |
| Architecture diagram | ✅ Built | 8 | `docs/system_architecture_and_api.md` + `README.md` |
| Database diagram | ✅ Built | 8 | 12-table ERD in `docs/system_architecture_and_api.md` |
| Privacy + consent write-up | ✅ Built | 8 | DPDP Act 2023 + `docs/security_report.md` |
| Demo event + two demo accounts | ✅ Built | 8 | `docs/demo_walkthrough_guide.md` (`FIND55`) |
| Demo video (2–3 minutes) | ✅ Built | 8 | `docs/demo_walkthrough_guide.md` & `docs/demo_storyboard.json` |
| GitHub tags (`week-1` through `v1.0.0`) | ✅ Built | 1→8 | Tagged `week-1`..`week-8` and `v1.0.0` |
| Momento Darkroom / Day Paper UI & Toggle | ✅ Built | Post-v1.0 | Night (`#161513`) / Day (`#F7F4EE`) toggle (`ThemeToggle.tsx`), interactive Contact Sheet hero (`BiometricMatrixCanvas.tsx`), QR pass |
| Adaptive Not-Me threshold calibration | ✅ Built | Post-v1.0 | `20261106000000_adaptive_feedback_calibration.sql` |
| Mobile `375px` & Gallery Portal/Blob fixes | ✅ Built | Post-v1.0 | Portal modals, Blob high-res downloads, responsive Navbar/Signup/Tabs |
| Cost estimator | ❌ Out of Scope | — | |
| Platform admin dashboard | ❌ Out of Scope | — | |

---

*Last updated: 2026-12-05 | Feature Owner: AK*
*Update Status column as development progresses.*
