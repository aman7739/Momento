# memory.md — FaceFind Persistent Project Memory

> **Purpose:** Chronological milestones, component inventory, color tokens, and state across all development phases.
> **Update rule:** Add an entry every time a component is built, a milestone is reached, or a design decision crystallizes into code.

---

## Project Identity

| Field | Value |
|---|---|
| Project Name | FaceFind |
| Type | Private consent-based event photo discovery platform |
| Owner | Aman Kumar (AK) |
| Started | 2026-10-27 (pre-building docs phase) |
| Target Completion | Week 8 (~8 weeks from Day 1) |
| Primary Stack | Vite + React + TypeScript + Tailwind + Supabase + FastAPI + InsightFace |

---

## Milestone Log (Chronological)

| Date | Milestone | Week | Notes |
|---|---|---|---|
| 2026-10-27 | Project report read and understood | Pre-W1 | 273-paragraph technical plan |
| 2026-10-27 | All 15 engineering contract docs created | Pre-W1 | MASTER_SPEC, ARCHITECTURE, CONSTRAINTS, DECISIONS, FLOW, DATA, FEATURE, VERSION_PIN, BUG, FAILURE, ROLLBACK, THREAT, SESSION_HANDOFF, memory.md, README.md |
| 2026-10-27 | Day 1 complete: Scaffolding, Git, Supabase migration | W1 | Initialized git, apps/web (Vite/TS/Tailwind), apps/worker (FastAPI), supabase config & pgvector migration |
| 2026-10-28 | Day 2 complete: Core tables, enums, triggers & seed | W1 | Created core tables migration (profiles, events, event_members, consents, join_attempts), auth trigger, seed.sql, and DB types |
| 2026-10-28 | Day 3 complete: Auth UI, routing & Zustand client state | W1 | Supabase client, auth store, useAuth hook, AuthGuard, Landing, Login, Signup, Navbar, EventList/JoinEvent |
| 2026-10-28 | Day 4 complete: Events & Join Codes | W1 | create_event RPC with SHA-256 hash, useEvent hook, CreateEvent page with one-time code modal, EventList & EventDetail |
| 2026-10-28 | Day 5 complete: Join Flow & RLS Policies | W1 | join_event RPC with rate limiting, approve/reject RPCs, is_event_owner/member, RLS on all tables, useMembership hook & review UI |
| 2026-10-28 | Day 6 complete: RLS Security Test Suites | W1 | pgTAP SQL test suite (9 tests) & Vitest client security contract tests (4/4 passed) |
| 2026-10-28 | Week 1 complete — `git tag week-1` | W1 | All 7 days of Week 1 completed, certified with quality gates, tagged week-1 |
| 2026-10-28 | Day 8 complete: Storage buckets & policies | W2 | Private buckets (originals, thumbs, selfies), ownership RLS policies, lib/storage.ts |
| 2026-10-29 | Day 9 complete: Photos & jobs migration, signed upload RPC | W2 | Photos & jobs tables, dedup index, get_signed_upload_urls RPC, lib/upload.ts, 18/18 tests passing |
| 2026-10-29 | Day 10 complete: Upload UI, Dropzone & Progress | W2 | Upload.tsx, UploadDropzone.tsx, ProgressBar.tsx, 4-concurrency upload cap, retry on failure, 27/27 tests passing |
| 2026-10-29 | Day 11 complete: Browser SHA-256 Hashing & Deduplication | W2 | lib/hash.ts, check_existing_hashes RPC, in-batch & event duplicate detection, duplicates summary UI, 36/36 tests passing |
| 2026-10-29 | Whole Application UI Overhaul | UI | Full redesign with Darkroom Precision aesthetic, shadcn components, web-design-guidelines compliance, 36/36 tests passing |
| 2026-10-29 | Day 12 complete: Upload Completion & Jobs Queue | W2 | Migration 20261008000000, complete_photo_upload, complete_upload_batch, get_event_photo_stats, 46/46 tests passing |
| 2026-10-29 | Day 13 complete: Upload Test Suite & Edge Cases | W2 | upload_edge_cases.test.ts, zero-byte rejection, 50MB bounds, network drops, HTTP 403, 62/62 tests passing |
| 2026-10-30 | Week 2 complete — `git tag week-2` | W2 | All 7 days of Week 2 completed, certified with quality gates, tagged week-2 |
| 2026-10-30 | Day 15 complete: Worker Scaffolding & Buffalo_L Setup | W3 | Dockerfile healthcheck, app/models.py InsightFace singleton, /health endpoint, worker test runner |
| 2026-10-30 | Day 16 complete: Worker Job Claim Engine | W3 | Migration 20261009000000, claim_jobs (FOR UPDATE SKIP LOCKED), complete/fail_job with backoff, reclaim_stale_jobs |
| 2026-10-30 | Day 17 complete: Face Detection Pipeline | W3 | Migration 20261010000000, faces table, HNSW vector index, save_photo_faces RPC, app/detection.py, C-ML-04 quality gates, FM-004 zero-face handling, 16/16 worker tests passing |
| 2026-10-30 | Day 18 complete: Thumbnail Generation & Multi-Face Extraction | W3 | Migration 20261011000000, save_photo_faces thumbnail_path support, app/imaging.py (EXIF, WebP thumbnail, face crop), storage upload to thumbs/ bucket, multi-face processing, 21/21 worker tests passing |
| 2026-10-30 | Day 19 complete: Background Polling Daemon & Lifespan Loop | W3 | app/daemon.py WorkerDaemon, FastAPI background task integration, /worker/status, adaptive polling & backoff, periodic stale job recovery, 26/26 worker tests passing |
| 2026-10-30 | Day 20 complete: End-to-End Worker Integration & Telemetry | W3 | app/metrics.py WorkerMetrics, latency benchmarking, full E2E pipeline verification (upload -> daemon -> detect -> embed -> thumbnail -> DB), real-time photo processing polling in EventDetail, 31/31 worker tests passing |
| 2026-10-30 | Week 3 complete — `git tag week-3` | W3 | All 7 days of Week 3 certified, 31/31 worker tests passing, 62/62 web tests passing, tagged week-3 |
| 2026-10-30 | Day 22 complete: Guest Selfie Enrollment & DPDP Consent Pipeline | W4 | Migration 20261012000000, enrollments/embeddings/matches schema, record_consent_and_enroll RPC, ConsentNotice v1.0, SelfieGuide, lib/enrollment.ts, useEnrollment hook, 74/74 web tests passing |
| 2026-10-30 | Day 23 complete: Worker Selfie Processing & Vector Pipeline | W4 | app/enrollment.py GuestEnrollmentProcessor, 512-dim ArcFace extraction, C-PERF-02 quality gate, C-PRIV-02/ADR-007 raw selfie purge, save_enrollment_embeddings RPC, 37/37 worker tests passing |
| 2026-10-30 | Day 24 complete: Vector Cosine Matching Engine & Classification | W4 | Migration 20261014000000, match_enrollment_against_photos RPC, match_photo_against_enrollments RPC, app/matching.py MatchingEngine, ADR-005 two-threshold classification, 43/43 worker tests passing |
| 2026-10-30 | Day 25 complete: Guest Private Gallery Backend & "Not Me" Flow | W4 | Migration 20261015000000, get_my_photos RPC with status filtering (auto/accepted only per C-SEC-06), 15-min signed URLs (C-SEC-04), get_photo_download_access RPC, report_match_not_me RPC, lib/gallery.ts, useMatches.ts hook, live MyPhotos.tsx integration, 83/83 web tests passing |
| 2026-10-30 | Day 26 complete: Gallery Modular Architecture, Batch Download & Inquiries | W4 | PhotoGrid.tsx, EmptyState.tsx, Lightbox.tsx, multi-select batch download runner, missing photo feedback pipeline (migration 20261016000000, guest_inquiries table, submit_guest_inquiry RPC, 11_guest_feedback_test.sql), 95/95 web tests passing |
| 2026-10-30 | Day 27 complete: End-to-End Guest Discovery Pipeline Integration | W4 | e2e_guest_flow.test.tsx, Worker E2E tests 44 & 45 (45/45 worker tests passing), 12_e2e_enrollment_matching_test.sql (12 pgTAP tests), 96/96 web tests passing |
| 2026-10-30 | Week 4 complete — `git tag week-4` | W4 | All 7 days of Week 4 certified: Selfie Enrollment, DPDP Consent v1.0, ArcFace Matching, Private Gallery, 45/45 worker tests passing, 96/96 web tests passing, tagged week-4 |
| 2026-10-31 | Day 29 complete: Photographer Review Queue & Match Moderation | W5 | Migration 20261017000000 (audit_log table, get_review_queue RPC, moderate_match RPC, get_review_queue_count RPC), ReviewQueue.tsx, ReviewCard.tsx, useReviewQueue hook, lib/moderation.ts, EventDetail integration, 111/111 web tests passing, 10 pgTAP tests |
| 2026-10-31 | Day 30 complete: Consent Withdrawal & Cascade Data Deletion | W5 | Migration 20261018000000 (withdraw_consent, verify_deletion, leave_event RPCs, audit_log integration), scripts/verify_deletion.py, lib/consent.ts, useMatches.withdrawUserConsent, MyPhotos permanent deletion dialog, 121/121 web tests passing, 10 pgTAP tests |
| 2026-10-31 | Day 31 complete: Event Lifecycle & Background Cleanup | W5 | Migration 20261019000000 (close_event, reopen_event, archive_event, purge_event_data, check_and_enqueue_expired_events), EventCleanupProcessor (apps/worker/app/cleanup.py), storage deletion across originals/thumbs/selfies, lib/events.ts, useEvent lifecycle methods, EventDetail lifecycle controls & confirmation dialogs, 132/132 web tests passing, 48/48 worker tests passing, 12 pgTAP tests (15_event_lifecycle_cleanup_test.sql) |
| 2026-10-31 | Day 32 complete: Retention Policies, Expiry & Compliance | W5 | Migration 20261020000000 (retention_days, set_event_retention_policy, get_audit_log, get_event_compliance_summary, get_upcoming_expiries, export_audit_trail), EventCleanupProcessor & WorkerDaemon expiry scanning, AuditLogViewer.tsx, ExpiryNoticeBanner.tsx, lib/compliance.ts, useAudit.ts, 142/142 web tests passing, 50/50 worker tests passing, 12 pgTAP tests (16_retention_audit_compliance_test.sql) |
| 2026-10-31 | Day 33 complete: End-to-End Review, Deletion & Lifecycle Certification | W5 | 17_e2e_week5_lifecycle_test.sql (14 pgTAP tests across 6 stages), e2e_week5_lifecycle.test.ts (5-stage full web integration test), Worker tests 51 & 52 for C-PRIV-02 raw selfie purge & C-PRIV-03 cascade purge (52/52 passing), 143/143 web tests passing across 20 suites, clean typecheck (0 errors) & clean build |
| 2026-11-01 | Day 34 complete: Edge Case Hardening, Failure Injection & Security Audit | W5 | Migration 20261021000000 (state machine checks for upload/enrollment/moderation on closed/archived events), StorageService.sweep_orphaned_files, 18_edge_case_security_hardening_test.sql (14 pgTAP tests), edge_cases_hardening.test.ts (13 web tests), Worker tests 53 & 54 (54/54 passing), 154/154 web tests passing across 21 suites, clean typecheck & build |
| 2026-11-01 | Day 35 complete: Week 5 Retrospective & Certification (`git tag week-5`) | W5 | Full audit of constraints (C-PRIV-01..05, C-SEC-01..06, C-ENG-01..05), all 7 days of Week 5 complete: Review Queue, Moderation, Consent Deletion, Event Lifecycle, Retention & Compliance, E2E Certification, Edge Cases Hardening. 156/156 web tests passing, 54/54 worker tests passing, tagged week-5 |
| 2026-11-01 | Day 36 complete: Evaluation Framework & Ground Truth Benchmark | W6 | Ground truth dataset schema & annotations, positive/negative/lookalike pair generator, CSV/JSON loader, threshold sweep metrics engine, scripts/run_evaluation.py, 60/60 worker tests passing |
| 2026-11-01 | Day 37 complete: Precision/Recall Calibration & Error Analysis | W6 | Calibrated auto-accept (0.44) and review band (0.36) thresholds, PR-AUC (0.9849), ROC-AUC (0.9923), condition error autopsy, docs/evaluation.md, 66/66 worker tests passing |
| 2026-11-01 | Day 38 complete: Multi-Selfie Ablation & Quality Gate Calibration | W6 | Best-of-Selfies vs Mean Centroid ablation, C-PERF-02 selfie count sensitivity (K=1..7), C-ML-04 quality gate validation, Section 7 append to docs/evaluation.md, ablation_study.json, 72/72 worker tests passing |
| 2026-11-01 | Day 39 complete: Robustness & Demographic Disparity Analysis | W6 | Condition stratification across lighting, pose, occlusions, scale, and demographic parity (NIST/ISO <=2.0x passed), Section 8 append to docs/evaluation.md, robustness_analysis.json, 78/78 worker tests passing |
| 2026-11-01 | Day 40 complete: Threshold Calibration Lock & Test Suite Consolidation | W6 | Locked empirical operational thresholds (T_auto=0.44, T_review=0.35) in apps/worker/app/config.py & matching.py per C-ML-01/C-ML-02/ADR-005; validation hardening in loader, calibration, ablation, robustness; consolidated 8-section pipeline; 84/84 worker tests passing (0 failures), 156/156 web tests passing |
| 2026-11-01 | Week 6 complete — `git tag week-6` | W6 | All 7 days of Week 6 completed & certified: Ground truth benchmark, calibration (T_auto=0.44, T_review=0.35 locked), multi-selfie ablation, robustness & fairness (NIST/ISO <=2.0x), evaluation hardening, 9-section docs/evaluation.md, 85/85 worker tests passing, 156/156 web tests passing, tagged week-6 |
| 2026-11-02 | Day 42 complete: Cross-User Penetration & Security Boundary Testing | W7 | Automated cross-user pentest suite (19_security_cross_user_pentest.sql 21 tests, cross_user_pentest.test.ts 22 tests), worker tests 86-90 (90/90 passing), C-SEC-06 biometric redaction in logger, cross-tenant isolation, 178/178 web tests passing |
| 2026-11-02 | Day 43 complete: Rate Limiting & Denial-of-Service (DoS) Defense Verification | W7 | Brute-force join lockout (C-SEC-05), sliding window expiry, upload batch caps (500 files, C-PERF-01/03), 4-worker upload concurrency (C-PERF-01), selfie bounds [3, 7] (C-PERF-02), worker queue flood clamping [1, 20] (C-ENG-04), exponential retry backoff (FM-002), terminal failure transition; 20_rate_limiting_dos_test.sql (17 pgTAP), rate_limiting_dos.test.ts (15 web tests, 193/193 across 23 suites), worker tests 91-95 (95/95 passing) |
| 2026-11-02 | Day 44 complete: Token Expiry, Revocation & Session Security Audit | W7 | C-SEC-04 hard expiry bounds (900s download, 600s upload), isSignedUrlExpired & isSignedUrlTampered validators, lib/session.ts (isSessionExpiredError, handleSessionExpiry), 21_token_session_security_test.sql (16 pgTAP), token_session_security.test.ts (13 web tests, 206/206 across 24 suites), worker tests 96-100 (100/100 passing, service key isolation, token/bearer sanitization in logger) |
| 2026-11-20 | Day 45 complete: Input Fuzzing, Injection Testing & Cryptographic Verification | W7 | Path traversal validation & sanitization (validateStoragePath/validate_storage_path), SQLi immunity across parameterized RPCs (create_event, join_event, get_my_photos), join code SHA-256 hashing & 32-char unambiguous alphabet, EXIF fuzzing resilience & WebP metadata stripping; 22_input_fuzzing_injection_test.sql (16 pgTAP), input_fuzzing_injection.test.ts (13 web tests, 219/219 across 25 suites), worker tests 101-105 (105/105 passing) |
| 2026-11-20 | Day 46 complete: Audit Logging, Tamper-Evident History & Regulatory Compliance Verification | W7 | Database append-only immutability trigger (`trg_audit_log_immutable`) on public.audit_log, biometric vector check constraint `chk_audit_log_no_biometrics` (C-SEC-06), DPDP notice versioning constraint `chk_consent_notice_version_nonempty` & consent immutability trigger (`trg_consent_immutability`), purge audit logging (`event_purged` in `purge_event_data`), client-side `verifyAuditExportIntegrity()` in `apps/web/src/lib/compliance.ts`, `23_audit_logging_compliance_test.sql` (16 pgTAP), `audit_logging_compliance.test.ts` (12 web tests, 231/231 across 26 suites), worker tests 106-110 (110/110 passing) |
| 2026-11-20 | Day 47 complete: Production Security Hardening & Penetration Testing Certification | W7 | Automated security audit runner scripts/run_security_audit.py (16/16 checks passing, 100% score), docs/security_report.md production certification report covering all 6 STRIDE pillars, OWASP ASVS Level 2, DPDP Act 2023 & GDPR, security_hardening_report.test.ts (8 web tests, 239/239 across 27 suites), worker tests 111-115 (115/115 passing), enhanced sanitize_log_dict in logger.py to scrub all keys containing embedding or vector, .gitignore dump exclusion |
| 2026-11-20 | Week 7 complete — `git tag week-7` | W7 | All 7 days of Week 7 completed & certified: Cross-User Pentest, DoS Defense, Token & Session Security, Input Fuzzing & Cryptography, Audit Logging & Immutability, Security Report, Week 7 Retrospective. 239 web tests passing, 116 worker tests passing, 23 pgTAP suites, 0 TS errors, 100% security audit score, tagged week-7 |
| 2026-11-20 | Day 49 complete: Cloud Infrastructure Provisioning & Supabase Hosted Migration | W8 | Production env templates (web/worker), scripts/apply_migrations.py (consolidated 23 migrations into docs/production_schema.sql), scripts/db_preflight.py (8/8 checks passing), deploy_database.sh, deployment_preflight.test.ts (5 web tests, 244/244 across 28 suites), worker tests 117-120 (120/120 passing), clean typecheck & build |
| 2026-11-20 | Day 50 complete: Production Worker Containerization & VPS Daemon Runbook | W8 | apps/worker/Dockerfile.production (multi-stage, facefind UID 1000, tini PID 1, /health probe), docker-compose.prod.yml (2 CPU, 4GB RAM, log rotation, no-new-privileges), deploy/systemd/facefind-worker.service (CPUQuota=200%, MemoryMax=4G, Restart=always), docs/vps_worker_runbook.md, apps/web/src/tests/worker_deployment.test.ts (4 tests, 248/248 web tests across 29 suites), worker tests 121-125 (125/125 passing), clean typecheck & build |
| 2026-11-21 | Day 51 complete: Web Client Production Build, CDN Routing & Vercel/Netlify Deployment Runbook | W8 | apps/web/vite.config.ts (vendor manual chunking, 0 chunk warnings), vercel.json & netlify.toml (SPA rewrites, HSTS, X-Frame-Options: DENY, 1-yr immutable assets), scripts/deploy_web_preflight.py (7/7 checks passing, 100% score), docs/web_deployment_runbook.md, web_deployment.test.ts (5 tests, 253/253 web tests across 30 suites), worker tests 126-130 (130/130 passing), clean typecheck & build |
| 2026-11-21 | Day 52 complete: End-to-End Production Verification & Hosted User Journey Smoke Testing | W8 | scripts/e2e_production_smoke.py (10/10 steps passed, 100% score), production_smoke_journey.test.ts (7 tests, 260/260 web tests across 31 suites), docs/production_smoke_report.md (Flows 1-9, C-PRIV-01..05, C-SEC-01..06, C-ML-01..04, C-PERF-01..05 certified), worker tests 131-135 (135/135 passing), clean typecheck & build |
| 2026-11-21 | Day 53 complete: Production Disaster Recovery, Dead-Letter Queue & Worker Failover Verification | W8 | scripts/test_failover_recovery.py (9/9 scenarios passed, 100% score), disaster_recovery.test.tsx (11 tests, 271/271 web tests across 32 suites), apps/web/src/lib/disaster_recovery.ts, apps/web/src/components/MaintenanceBanner.tsx, docs/disaster_recovery_runbook.md (FM-001..010, SOP-1..5), worker tests 136-140 (140/140 passing), clean typecheck & build |
| 2026-11-21 | Day 54 complete: System Architecture, Database ERD & Production API Documentation | W8 | docs/system_architecture_and_api.md (topology, 12-table ERD, 25+ RPC catalog, DPDP Section 6/8 compliance, CORS/security boundaries, ML calibration metrics, non-commercial licensing attributions), scripts/verify_system_docs.py (7/7 checks passed, 100% score), architecture_spec.test.ts (5 tests, 276/276 web tests across 33 suites), worker tests 141-145 (145/145 passing), clean typecheck & build |
| 2026-11-21 | Day 55 complete: Production Demo Walkthrough, Visual Storyboard & Interactive Demo Verification | W8 | docs/demo_walkthrough_guide.md (6-stage 2m30s walkthrough, FIND55 event, on-screen actions, narration, checklist, Q&A defense), scripts/generate_demo_assets.py (docs/demo_storyboard.json, 6/6 scenes certified, 100% score), demo_walkthrough.test.ts (9 tests, 285/285 web tests across 34 suites), worker tests 146-150 (150/150 passing), clean typecheck & build |
| 2026-11-21 | Day 56 complete: Final Polish, Root README.md Rewrite & v1.0.0 Release Certification | W8 | Root README.md complete rewrite (topology, badges, quick start, ML calibration, DPDP compliance, matrix), web & worker bumped to 1.0.0, scripts/verify_release_readiness.py (8/8 pillars, 100% score), release_readiness.test.ts (7 tests, 292/292 web tests across 35 suites), worker tests 151-155 (155/155 passing), tagged v1.0.0 & week-8 |
| 2026-12-04 | Hosted Supabase, Invite QR & Adaptive Calibration (`494dc28`..`6de7d12`) | Post-v1.0 | Upgraded `supabase-py` to `2.34.1`, applied hosted migrations (`20261102000000`..`20261106000000`) to `opnkxmvreinffpdhwtpz`, fixed GoTrue `navigatorLock` deadlock & logout resilience, added `EventInviteShareCard` QR + dynamic origin links, adaptive `Not-Me` feedback threshold calibration, solo-selfie preference, and `pydantic` pin fix |
| 2026-12-05 | Momento Darkroom/Day UI Redesign, Gallery Fixes & 375px Mobile (`4d3f316`..`1238be5`) | Post-v1.0 | Fixed ESLint 9 flat config, open-redirect validation in `Login.tsx`, async loop offloading in `daemon.py`, bearer guard on `/jobs/process-batch`; executed full darkroom UI redesign (`unslop`), added Night/Day `ThemeToggle` (`#161513` dark / `#F7F4EE` paper), upgraded Landing Contact Sheet with documentary samples & `BiometricMatrixCanvas`, fixed scrolled `MyPhotos` modal portals + Blob high-res downloads, and resolved `375px` mobile overflow; `297/297` web tests passing across `37` files |


---

## Component Inventory

### Frontend Components (apps/web/src/)

| Component | File | Status | Week Built | Notes |
|---|---|---|---|---|
| App root | `App.tsx` | ✅ Built | W1 | BrowserRouter + AuthGuard + Route tree |
| Auth guard | `components/AuthGuard.tsx` | ✅ Built | W1 | Protects routes & enforces role-based access |
| Navbar | `components/Navbar.tsx` | ✅ Built | W1 | Brand, role pill, profile display, signout |
| Landing page | `pages/Landing.tsx` | ✅ Built | W1 | Value prop, privacy cards, dual role CTAs |
| Login / Signup | `pages/Login.tsx`, `pages/Signup.tsx` | ✅ Built | W1 | Supabase Auth + dev seed quick-fill |
| Event list | `pages/EventList.tsx` | ✅ Built | W1 | Photographer dashboard with active/closed event cards |
| Create event | `pages/CreateEvent.tsx` | ✅ Built | W1 | Event creation form + one-time code modal with copy button |
| Event detail | `pages/EventDetail.tsx` | ✅ Built | W1 | Event overview, stats tiles, and action bar |
| Upload page | `pages/Upload.tsx` | ✅ Built | W2 | Bulk upload queue, batch signed URLs, 4-concurrency cap, per-file retry |
| Review queue | `pages/ReviewQueue.tsx` | ✅ Built | W5 | Photographer review & match moderation |
| Join event | `pages/JoinEvent.tsx` | ✅ Built | W1/UI | Guest join flow with code input & membership tracking |
| Enrollment | `pages/Enroll.tsx` | ✅ Built | UI | DPDP v1.0 consent agreement + 3-7 selfie reference uploader |
| My photos | `pages/MyPhotos.tsx` | ✅ Built | UI | Guest gallery with match confidence & consent revocation dialog |
| UI: Button | `components/ui/button.tsx` | ✅ Built | UI | Accessible button with asChild, loading, amber/ghost/outline variants |
| UI: Badge | `components/ui/badge.tsx` | ✅ Built | UI | Amber, success, warning, destructive, secondary status badges |
| UI: Card | `components/ui/card.tsx` | ✅ Built | UI | Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter |
| UI: Input | `components/ui/input.tsx` | ✅ Built | UI | Accessible input, 44px min touch target, text-base mobile zoom prevention |
| UI: Alert | `components/ui/alert.tsx` | ✅ Built | UI | Alert, AlertTitle, AlertDescription with role="alert" & aria-live |
| UI: Dialog | `components/ui/dialog.tsx` | ✅ Built | UI | Accessible modal dialog with backdrop blur & Escape key listener |
| UI: Tabs | `components/ui/tabs.tsx` | ✅ Built | UI | Tabs, TabsList, TabsTrigger, TabsContent with ARIA tab semantics |
| Upload dropzone | `components/UploadDropzone.tsx` | ✅ Built | W2 | Drag/drop, multi-file select, type & size pre-validation |
| Photo grid | `components/PhotoGrid.tsx` | ✅ Built | W4 | Masonry/responsive thumbnail grid with multi-select support |
| Lightbox viewer | `components/Lightbox.tsx` | ✅ Built | W4 | Keyboard-navigable (Arrow/Esc) full-screen zoomable photo viewer |
| Consent notice | `components/ConsentNotice.tsx` | ✅ Built | W4 | DPDP biometric processing notice v1.0 |
| Progress bar | `components/ProgressBar.tsx` | ✅ Built | W2 | Per-file + batch progress with status variants & aria |
| Review card | `components/ReviewCard.tsx` | ✅ Built | W5 | Face box + controls, cropped face avatar, confidence badge |
| Audit log viewer | `components/AuditLogViewer.tsx` | ✅ Built | W5 | DPDP Article 8 compliance console, scorecard, action filters, JSON export |
| Expiry notice banner | `components/ExpiryNoticeBanner.tsx` | ✅ Built | W5 | Upcoming retention expiry warning banner with countdown and purge disclosure |
| Maintenance banner | `components/MaintenanceBanner.tsx` | ✅ Built | W8 | FM-001/FM-002 platform outage & offline resilience banner with countdown and retry |
| Theme toggle & store | `components/ThemeToggle.tsx`, `store/themeStore.ts` | ✅ Built | Post-v1.0 | Persistent Night (`#161513`) / Day (`#F7F4EE`) palette toggle (`momento-theme`) |
| Contact sheet matrix | `components/BiometricMatrixCanvas.tsx`, `components/ViewfinderMark.tsx` | ✅ Built | Post-v1.0 | 8 fps dot-glyph privacy abstraction (` ·:+▫▪`), flat brand mark & L-crop corners |
| Event invite QR share | `components/EventInviteShareCard.tsx`, `lib/inviteShare.ts` | ✅ Built | Post-v1.0 | Scannable `QRCodeSVG` invite pass & origin-aware shareable join links |
| Selfie guide | `components/SelfieGuide.tsx` | ✅ Built | W4 | Multi-angle & lighting guidance overlay |
| Event card | `components/EventCard.tsx` | 🔲 Planned | W1 | Summary card |
| Status badge | `components/StatusBadge.tsx` | 🔲 Planned | W1 | Colored status pill |
| Empty state | `components/EmptyState.tsx` | ✅ Built | W4 | Reusable accessible empty state with icon, title, description & actions |
| Supabase client | `lib/supabase.ts` | ✅ Built | W1 | Initialized with session persistence |
| SHA-256 hasher | `lib/hash.ts` | ✅ Built | W2 | Browser Web Crypto SHA-256, batch hashing, duplicate check |
| Upload helpers | `lib/upload.ts` | ✅ Built | W2 | Batch signed upload URLs, XHR upload with progress, concurrency runner |
| Enrollment helpers | `lib/enrollment.ts` | ✅ Built | W4 | Selfie validation, storage upload to selfies/, record_consent_and_enroll RPC |
| Gallery helpers | `lib/gallery.ts` | ✅ Built | W4 | fetchMyPhotos with 15-min signed URLs, getPhotoDownloadUrl, reportMatchNotMe |
| Moderation helpers | `lib/moderation.ts` | ✅ Built | W5 | fetchReviewQueue, moderateMatch, fetchReviewQueueCount with 15-min signed URLs |
| Consent helpers | `lib/consent.ts` | ✅ Built | W5 | withdrawConsent, verifyDataDeletion, leaveEvent RPC wrappers |
| Event helpers | `lib/events.ts` | ✅ Built | W5 | closeEvent, reopenEvent, archiveEvent, purgeEventData, checkExpiredEvents |
| Compliance helpers | `lib/compliance.ts` | ✅ Built | W5 | getAuditLog, getEventComplianceSummary, getUpcomingExpiries, setEventRetentionPolicy, exportAuditTrail |
| Disaster recovery helpers | `lib/disaster_recovery.ts` | ✅ Built | W8 | isStuckProcessing (>15m), calculateBackoffSeconds, isNetworkOrServiceUnavailable, requeueFailedJobs |
| Auth hook | `hooks/useAuth.ts` | ✅ Built | W1 | Auth state & role selectors hook |
| Event hook | `hooks/useEvent.ts` | ✅ Built | W1 | Event management hook (fetch/create/detail/lifecycle) |
| Membership hook | `hooks/useMembership.ts` | ✅ Built | W1 | Join event, list members, approve/reject |
| Enrollment hook | `hooks/useEnrollment.ts` | ✅ Built | W4 | Guest selfie enrollment state, upload progress, RPC execution |
| Matches hook | `hooks/useMatches.ts` | ✅ Built | W4 | Match results stream, cursor pagination, optimistic "Not Me", high-res download |
| Review queue hook | `hooks/useReviewQueue.ts` | ✅ Built | W5 | Queue stream, optimistic accept/reject moderation, count query |
| Audit hook | `hooks/useAudit.ts` | ✅ Built | W5 | Audit log stream, action filter, compliance scorecard, retention update, JSON export |
| Auth store | `store/authStore.ts` | ✅ Built | W1 | Zustand auth store |

### Worker Modules (apps/worker/app/)

| Module | File | Status | Week Built | Notes |
|---|---|---|---|---|
| App entry | `main.py` | ✅ Built | W3 | /health + /worker/status + lifespan loop |
| Job handler | `jobs.py` | ✅ Built | W3/W4 | Claim, complete, fail, save_photo_faces, save_enrollment_embeddings |
| Face processing | `detection.py` | ✅ Built | W3 | Buffalo_L detection, quality gate, 512-d ArcFace embed |
| Image processing | `imaging.py` | ✅ Built | W3 | EXIF correction, WebP thumbnail, face crop |
| Selfie enrollment | `enrollment.py` | ✅ Built | W4 | GuestEnrollmentProcessor, ArcFace extraction, C-PRIV-02 selfie purge |
| Worker daemon | `daemon.py` | ✅ Built | W3/W4/W5 | Polling loop, adaptive backoff, detect, enroll, match & cleanup routing |
| Telemetry | `metrics.py` | ✅ Built | W3 | Latency benchmarking, quality ratios |
| Matching | `matching.py` | ✅ Built | W4/W6 | Two-threshold matching engine (calibrated & locked: auto >=0.44, review 0.35-0.44) |
| Cleanup | `cleanup.py` | ✅ Built | W5 | EventCleanupProcessor: database purge & S3 bucket deletion |
| Storage | `storage.py` | ✅ Built | W3/W4/W5 | Download/upload helpers (originals, thumbs, selfies) & delete_event_storage |
| Config | `config.py` | ✅ Built | W3 | Pydantic settings |
| Evaluation Schema | `evaluation/schema.py` | ✅ Built | W6 | Ground truth dataset annotations, BoundingBox, HeadPose, Quality, Pairs, Enums |
| Evaluation Generator | `evaluation/generator.py` | ✅ Built | W6 | BenchmarkDatasetGenerator: 512-d unit vectors, multi-condition positive/negative pairs |
| Evaluation Loader | `evaluation/loader.py` | ✅ Built | W6 | GroundTruthLoader: JSON & CSV format serialization, condition filtering, schema validation |
| Evaluation Metrics | `evaluation/metrics.py` | ✅ Built | W6 | BenchmarkMetricsCalculator: PR curves, threshold sweeps, C-ML-02 search, ADR-005 evaluation |
| Calibration Engine | `evaluation/calibration.py` | ✅ Built | W6 | CalibrationEngine: AUC integration, C-ML-02 search, condition error autopsy, docs/evaluation.md generator |
| Ablation Engine | `evaluation/ablation.py` | ✅ Built | W6 | AblationEngine: Best-of-Selfies vs Mean Centroid, C-PERF-02 selfie sensitivity (K=1..7), C-ML-04 quality gating |
| Robustness Engine | `evaluation/robustness.py` | ✅ Built | W6 | RobustnessEngine: Environmental & pose stratification, scale bounds, demographic parity (NIST/ISO fairness) |
| Evaluation CLI | `scripts/run_evaluation.py` | ✅ Built | W6 | Standalone runner for evaluation benchmarks, threshold sweeps & condition breakdowns |

### Database Migrations (supabase/migrations/)

| Migration | File | Status | Week |
|---|---|---|---|
| Enable pgvector | `20261001000000_enable_pgvector.sql` | ✅ Complete | W1 |
| Core tables | `20261002000000_core_tables.sql` | ✅ Complete | W1 |
| Create event RPC | `20261003000000_create_event_rpc.sql` | ✅ Complete | W1 |
| Join flow & RLS | `20261004000000_join_flow_rls.sql` | ✅ Complete | W1 |
| Storage buckets & policies | `20261005000000_storage_buckets.sql` | ✅ Complete | W2 |
| Photos + jobs | `20261006000000_photos_jobs.sql` | ✅ Complete | W2 |
| Check existing hashes RPC | `20261007000000_check_existing_hashes.sql` | ✅ Complete | W2 |
| Complete upload & jobs | `20261008000000_complete_upload_jobs.sql` | ✅ Complete | W2 |
| Worker job engine | `20261009000000_worker_job_engine.sql` | ✅ Complete | W3 |
| Faces detection table | `20261010000000_faces_table.sql` | ✅ Complete | W3 |
| Save faces thumbnail | `20261011000000_save_faces_thumbnail.sql` | ✅ Complete | W3 |
| Enrollments + matches | `20261012000000_enrollments_matches.sql` | ✅ Complete | W4 |
| Save enrollment embeddings | `20261013000000_save_enrollment_embeddings.sql` | ✅ Complete | W4 |
| Vector matching engine | `20261014000000_vector_matching_engine.sql` | ✅ Complete | W4 |
| Guest private gallery RPC | `20261015000000_get_my_photos_rpc.sql` | ✅ Complete | W4 |
| Guest inquiries schema | `20261016000000_guest_feedback.sql` | ✅ Complete | W4 |
| Review queue & audit log | `20261017000000_review_queue_moderation.sql` | ✅ Complete | W5 |
| Consent withdrawal & deletion | `20261018000000_consent_withdrawal_deletion.sql` | ✅ Complete | W5 |
| Event lifecycle & cleanup | `20261019000000_event_lifecycle_cleanup.sql` | ✅ Complete | W5 |
| Retention & compliance audit | `20261020000000_retention_audit_compliance.sql` | ✅ Complete | W5 |
| Edge case state hardening | `20261021000000_edge_case_hardening.sql` | ✅ Complete | W5 |
| Rate limiting hardening | `20261102000000_rate_limiting_hardening.sql` | ✅ Complete | W7 |
| Audit log immutability | `20261103000000_audit_log_immutability.sql` | ✅ Complete | W7 |
| Hosted extensions search path | `20261104000000_fix_hosted_extensions_search_path.sql` | ✅ Complete | Post-v1.0 |
| Hosted grants & RPCs fix | `20261105000000_fix_grants_and_hosted_rpcs.sql` | ✅ Complete | Post-v1.0 |
| Adaptive feedback calibration | `20261106000000_adaptive_feedback_calibration.sql` | ✅ Complete | Post-v1.0 |


---

## Design System — Color Tokens (Night Darkroom / Day Archival Paper)

Implemented via RGB-channel variables (`--rgb-*`) in `apps/web/src/index.css` with `html[data-theme='dark']` (default) and `html[data-theme='light']`:

| CSS Variable | Night (Darkroom) | Day (Paper) | Tailwind Token | Usage |
|---|---|---|---|---|
| `--rgb-deep` | `#12110F` | `#EDE6DA` | `deep` | Deep frame / header strip |
| `--rgb-bg` | `#161513` | `#F7F4EE` | `bg` | App background |
| `--rgb-surface` | `#1C1A18` | `#FDFBF7` | `surface` | Cards, panels |
| `--rgb-surface-2` | `#262421` | `#EFE9DF` | `surface-2` | Elevated surfaces, inputs |
| `--rgb-accent` | `#E5A032` | `#B46909` | `accent` | CTAs, links, focus rings, viewfinder reticles |
| `--rgb-accent-hover` | `#EDAE47` | `#9E5B07` | `accent-hover` | Hover states |
| `--rgb-success` | `#4CC38A` | `#15803D` | `success` | Accepted matches, done state |
| `--rgb-warning` | `#E5A032` | `#B46909` | `warning` | Review queue, pending |
| `--rgb-danger` | `#E5484D` | `#DC2626` | `danger` | Errors, rejections |
| `--rgb-text-primary` | `#EFE9DE` | `#1F1B16` | `text-primary` | Body text |
| `--rgb-text-secondary` | `#B6AFA3` | `#5E554A` | `text-secondary` | Secondary prose |
| `--rgb-text-muted` | `#8A847A` | `#7B7266` | `text-muted` | Secondary metadata |
| `--rgb-border` | `#2D2A26` | `#DED6C9` | `border` | Hairline borders, dividers |

---

## State Machine Summary

### Photo State
```
uploaded → queued → processing → done
                              → failed (retry available)
```

### Member State
```
(join request) → pending → active → revoked
                                  → left
```

### Match State
```
(worker creates) → auto     (→ guest gallery)
                → review    (→ photographer queue → accepted/rejected)
                → accepted  (→ guest gallery)
                → rejected  (hidden from guest)
```

### Enrollment State
```
(guest initiates) → pending → complete → withdrawn
                           → failed   (retry selfie upload)
```

### Job State
```
queued → running → done
       → running → failed (attempts >= 3: no more retries)
```

---

## Key Numbers & Thresholds (Empirically Calibrated in Week 6)

| Metric | Placeholder | Final Value (Week 6) |
|---|---|---|
| Auto-accept threshold | 0.50 | **0.44** (C-ML-02 target precision 100.0%, 0 FP) |
| Review band lower | 0.35 | **0.35** (C-ML-03 overall recall 96.36%, 13.1% queue) |
| Review band upper | 0.50 | **0.44** (matches auto-accept boundary) |
| Selfie minimum | 3 | Fixed |
| Selfie maximum | 7 | Fixed |
| Upload concurrency | 4 | Fixed |
| Signed URL expiry (download) | 15 min | Fixed |
| Signed URL expiry (upload) | 10 min | Fixed |
| Join code length | 8 chars | Fixed |
| Rate limit | 5 attempts / 10 min | Fixed |
| Max photo file size | 20 MB | Fixed |
| Embedding dimensions | 512 | Fixed (ArcFace) |

---

## Decisions Made (Summary)

| # | Decision | Log |
|---|---|---|
| ADR-001 | Supabase (PostgreSQL + pgvector + RLS) as primary backend | See DECISIONS.md |
| ADR-002 | InsightFace + ONNX CPU for face AI | See DECISIONS.md |
| ADR-003 | PostgreSQL job queue (not Redis) | See DECISIONS.md |
| ADR-004 | Dedicated worker DB role (preferred) | See DECISIONS.md |
| ADR-005 | Two-threshold matching system | See DECISIONS.md |
| ADR-006 | Vite + React + TypeScript + Tailwind frontend | See DECISIONS.md |
| ADR-007 | Delete selfies post-enrollment; retain embeddings | See DECISIONS.md |
| ADR-008 | Join code stored as SHA-256 hash only | See DECISIONS.md |

---

## Resume Bullets (Fill After Week 7 with Real Numbers)

```
Built FaceFind, a consent-based event photo platform where guests retrieve
only their own photos from a photographer's upload, using React, Supabase
(Postgres, pgvector, RLS), and a FastAPI face-matching worker.

Achieved X% precision and Y% recall on a Z-photo evaluation set;
processed 1,000 photos in T minutes on CPU-only worker.

Enforced per-user access with row-level security and signed URLs,
verified by an automated cross-user test suite.
```

---

## Interview Prep Checklist

- [ ] How do you choose the similarity threshold, and what happens at the wrong value?
- [ ] Why store embeddings instead of selfies?
- [ ] How do you prove one guest cannot see another's photos?
- [ ] What happens when the worker crashes halfway through a batch?
- [ ] Why a Postgres job queue instead of Redis, and when would you switch?
- [ ] What would change if this became a paid product (licensing, scale, legal)?
- [ ] Walk me through the consent withdrawal flow end-to-end.
- [ ] How does `FOR UPDATE SKIP LOCKED` work and why do you use it?

---

*Last updated: 2026-12-05 | Update this file after every session.*
