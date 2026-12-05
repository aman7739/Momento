# MASTER_SPEC.md — FaceFind Product Source of Truth

> **Version:** 1.0.0 | **Date:** 2026-12-05 | **Owner:** Aman Kumar (AK)
> This document is the single authoritative reference for product scope, design, and AI behavior. All engineering decisions must align with it.

---

## 1. Product Definition

**FaceFind** is a private, consent-based event photo discovery platform. Photographers upload event photos once; guests join via a unique code, consent to face matching, upload selfies, and receive only the photos they personally appear in.

### Core Value Proposition
- Guests never browse the full gallery — they see only their matches.
- Privacy is structural, not just promised.
- Accuracy is measured and reported, not assumed.

---

## 2. Scope

### 2.1 In Scope (v1.0)
| Feature | Status |
|---|---|
| Photographer auth & event creation | ✅ Complete (Week 1) |
| Join codes (hashed, rate-limited, expiring) | ✅ Complete (Week 1) |
| Bulk photo upload with deduplication | ✅ Complete (Week 2) |
| Face detection & 512-dim embedding pipeline | ✅ Complete (Week 3) |
| Consent screen (DPDP-compliant) | ✅ Complete (Week 4) |
| Selfie enrollment (3–7 selfies) | ✅ Complete (Week 4) |
| Two-threshold matching engine | ✅ Complete (Week 4/6, Calibrated & Locked) |
| Personal photo gallery (My Photos) | ✅ Complete (Week 4) |
| Photographer review queue | ✅ Complete (Week 5) |
| Guest feedback ("Not me" / "Missing photo") | ✅ Complete (Week 4) |
| Consent withdrawal & data deletion | ✅ Complete (Week 5) |
| Event lifecycle (close, revoke, expiry, cleanup) | ✅ Complete (Week 5) |
| Evaluation framework (precision/recall) | ✅ Complete (Week 6) |
| Security & access control tests | ✅ Complete (Week 7, Certified) |
| Deployment (Supabase hosted + Vercel + VPS/cloud worker) | 🔄 Partial (Supabase & Vercel live; 24/7 cloud worker hosting next) |

### 2.2 Out of Scope (v1.0 — Do Not Build)
- Social feed or public gallery
- Photo editing or watermarking
- In-app chat or messaging
- Payment processing
- Face clustering (grouping unknowns)
- Platform-admin role
- Cost estimator
- GPU-accelerated inference

> **Rule:** Do not add out-of-scope features until the core flow is finished and precision/recall numbers are measured.

---

## 3. Users & Roles

### Photographer (Event Owner)
- Creates and manages events
- Uploads all photos in bulk
- Approves or rejects join requests
- Reviews uncertain matches (review queue)
- Controls retention and event expiry
- Can remove any photo from distribution

### Guest
- Joins events via 8-character code
- Explicitly consents to face matching
- Uploads 3–7 selfies for enrollment
- Views and downloads only their matched photos
- Can report errors ("Not me") or missing photos
- Can withdraw consent and delete all their data

---

## 4. Design System (Night Darkroom / Day Archival Paper)

### 4.1 Color Palette (`apps/web/src/index.css`)
| Token | Night (`dark`) | Day (`light`) | Usage |
|---|---|---|---|
| `--rgb-deep` | `#12110F` | `#EDE6DA` | Deep frame / header strip |
| `--rgb-bg` | `#161513` | `#F7F4EE` | App background |
| `--rgb-surface` | `#1C1A18` | `#FDFBF7` | Cards, panels |
| `--rgb-surface-2` | `#262421` | `#EFE9DF` | Elevated surfaces |
| `--rgb-accent` | `#E5A032` | `#B46909` | Primary CTA, links, viewfinder reticles |
| `--rgb-accent-hover` | `#EDAE47` | `#9E5B07` | Hover states |
| `--rgb-success` | `#4CC38A` | `#15803D` | Match accepted, done |
| `--rgb-warning` | `#E5A032` | `#B46909` | Review queue, pending |
| `--rgb-danger` | `#E5484D` | `#DC2626` | Errors, rejections |
| `--rgb-text-primary` | `#EFE9DE` | `#1F1B16` | Body text |
| `--rgb-text-secondary` | `#B6AFA3` | `#5E554A` | Secondary copy |
| `--rgb-text-muted` | `#8A847A` | `#7B7266` | Secondary metadata |
| `--rgb-border` | `#2D2A26` | `#DED6C9` | Hairline borders, dividers |

### 4.2 Typography
| Role | Font | Weight | Size |
|---|---|---|---|
| Display | Newsreader (serif) | 400–500 | 2rem–3.5rem |
| Heading / Body | Instrument Sans | 400–600 | 0.875rem–1.75rem |
| Mono / Code | JetBrains Mono | 400–500 | 0.75rem–0.875rem |

### 4.3 Spacing Scale
`4px · 8px · 12px · 16px · 24px · 32px · 48px · 64px`

### 4.4 Border Radius
`--radius-sm: 6px · --radius-md: 12px · --radius-lg: 20px · --radius-full: 9999px`

### 4.5 Animation Tokens
`--ease-craft: cubic-bezier(0.22, 1, 0.36, 1)` (respecting `prefers-reduced-motion: reduce`)

---

## 5. Pages & Component Inventory

### Pages
| Route | Page Component | Role |
|---|---|---|
| `/` | `Landing.tsx` | Marketing / onboarding + Contact Sheet hero |
| `/login` | `Login.tsx` | Auth (sign in) |
| `/signup` | `Signup.tsx` | Auth (sign up with Photographer / Guest role) |
| `/events` | `EventList.tsx` | Photographer dashboard |
| `/events/new` | `CreateEvent.tsx` | Create event form |
| `/events/:id` | `EventDetail.tsx` | Event overview + QR share + compliance |
| `/events/:id/upload` | `Upload.tsx` | Bulk photo upload |
| `/events/:id/review` | `ReviewQueue.tsx` | Photographer review |
| `/join` | `JoinEvent.tsx` | Guest join flow |
| `/enroll` | `Enroll.tsx` | Consent + selfie upload |
| `/my-photos` | `MyPhotos.tsx` | Guest photo gallery |

### Shared Components
| Component | Purpose |
|---|---|
| `UploadDropzone` | Drag/drop + multi-file + progress + retry |
| `PhotoGrid` | Responsive thumbnail grid with hover & multi-select |
| `Lightbox` | Portal full-screen preview & keyboard navigation |
| `ConsentNotice` | DPDP-compliant consent notice (`v1.0`) |
| `ProgressBar` | Per-file and batch progress |
| `ReviewCard` | Photographer review item (face box + controls) |
| `SelfieGuide` | Selfie upload guidance overlay |
| `AuthGuard` | Route protection wrapper |
| `Navbar` & `ThemeToggle` | Top navigation & Night/Day theme switcher |
| `BiometricMatrixCanvas` & `ViewfinderMark` | 8 fps dot-glyph privacy abstraction & optical viewfinder marks |
| `EventInviteShareCard` | Scannable QR pass & origin-aware invite link sharing |
| `AuditLogViewer`, `ExpiryNoticeBanner`, `MaintenanceBanner` | Compliance audit export, expiry warning & outage recovery |
| `EmptyState` | Empty gallery/queue state |

---

## 6. AI Guardrails

These rules govern any AI-assisted features (future scope):

1. **Zero fabrication** — AI cannot invent matches, infer identities, or suggest that a face belongs to someone it hasn't been enrolled by.
2. **No identity disclosure** — AI output must never name, label, or tag faces of non-enrolled people.
3. **Threshold honesty** — UI must state matching is probabilistic, not definitive.
4. **No cross-event inference** — embeddings from event A are never used to match in event B.
5. **Model version pinned** — every embedding row records `model_version`; a model change requires re-calibration before release.

---

## 7. Roadmap (Post v1.0)

| Phase | Feature |
|---|---|
| v1.1 | Zip download for multiple photos |
| v1.2 | Optional face-count gating (hold group photos for review) |
| v1.3 | GPU worker for faster processing at scale |
| v2.0 | Commercial model, license replacement, scale review |

---

## 8. Success Criteria (v1.0)

- [x] Photographer creates event, uploads photos, approves members, reviews uncertain matches
- [x] Guest joins, consents, enrolls, and sees only their own photos (Gallery Hide & Download verified live)
- [x] Cross-user and cross-event access attempts fail in automated tests (23 pgTAP suites + web/worker tests)
- [x] Precision and recall measured on labeled set, reported by condition (`docs/evaluation.md`)
- [x] Withdrawal and expiry remove all biometric data, verified by script (`verify_deletion.py` & tests)
- [ ] Live 24/7 cloud worker deployment & final stranger E2E walkthrough across hosted URL

---

*Last updated: 2026-12-05 | Next phase: 24/7 Free Cloud Hosting for `apps/worker`*
