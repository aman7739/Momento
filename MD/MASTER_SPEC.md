# MASTER_SPEC.md — FaceFind Product Source of Truth

> **Version:** 1.0.0 | **Date:** 2026-10-27 | **Owner:** Aman Kumar (AK)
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
| Deployment (Supabase hosted + VPS worker) | ⏳ Planned (Week 8) |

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

## 4. Design System

### 4.1 Color Palette
| Token | Value | Usage |
|---|---|---|
| `--color-bg` | `#0F0F13` | App background |
| `--color-surface` | `#1A1A24` | Cards, panels |
| `--color-surface-2` | `#22222F` | Elevated surfaces |
| `--color-accent` | `#6C63FF` | Primary CTA, links |
| `--color-accent-hover` | `#5A52E0` | Hover states |
| `--color-success` | `#22C55E` | Match accepted, done |
| `--color-warning` | `#F59E0B` | Review queue, pending |
| `--color-danger` | `#EF4444` | Errors, rejections |
| `--color-text-primary` | `#F1F1F5` | Body text |
| `--color-text-muted` | `#8888A0` | Secondary labels |
| `--color-border` | `#2E2E42` | Borders, dividers |

### 4.2 Typography
| Role | Font | Weight | Size |
|---|---|---|---|
| Display | Inter | 700 | 2rem–3rem |
| Heading | Inter | 600 | 1.25rem–1.75rem |
| Body | Inter | 400 | 0.875rem–1rem |
| Mono / Code | JetBrains Mono | 400 | 0.85rem |
| Label | Inter | 500 | 0.75rem |

### 4.3 Spacing Scale
`4px · 8px · 12px · 16px · 24px · 32px · 48px · 64px`

### 4.4 Border Radius
`--radius-sm: 6px · --radius-md: 12px · --radius-lg: 20px · --radius-full: 9999px`

### 4.5 Shadows
```css
--shadow-card: 0 4px 24px rgba(0,0,0,0.4);
--shadow-elevated: 0 8px 40px rgba(0,0,0,0.6);
--shadow-glow: 0 0 20px rgba(108,99,255,0.25);
```

### 4.6 Animation Tokens
```css
--transition-fast: 120ms ease;
--transition-base: 200ms ease;
--transition-slow: 350ms ease;
```

---

## 5. Pages & Component Inventory

### Pages
| Route | Page Component | Role |
|---|---|---|
| `/` | `Landing.tsx` | Marketing / onboarding |
| `/login` | `Login.tsx` | Auth (sign in / sign up) |
| `/events` | `EventList.tsx` | Photographer dashboard |
| `/events/new` | `CreateEvent.tsx` | Create event form |
| `/events/:id` | `EventDetail.tsx` | Event overview |
| `/events/:id/upload` | `Upload.tsx` | Bulk photo upload |
| `/events/:id/review` | `ReviewQueue.tsx` | Photographer review |
| `/join` | `JoinEvent.tsx` | Guest join flow |
| `/enroll` | `Enroll.tsx` | Consent + selfie upload |
| `/my-photos` | `MyPhotos.tsx` | Guest photo gallery |

### Shared Components
| Component | Purpose |
|---|---|
| `UploadDropzone` | Drag/drop + multi-file + progress + retry |
| `PhotoGrid` | Masonry thumbnail grid with hover preview |
| `ConsentNotice` | DPDP-compliant consent modal |
| `ProgressBar` | Per-file and batch progress |
| `ReviewCard` | Photographer review item (face box + controls) |
| `SelfieGuide` | Selfie upload guidance overlay |
| `AuthGuard` | Route protection wrapper |
| `EventCard` | Event summary card |
| `StatusBadge` | Colored status pill |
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

- [ ] Photographer creates event, uploads photos, approves members, reviews uncertain matches
- [ ] Guest joins, consents, enrolls, and sees only their own photos
- [ ] Cross-user and cross-event access attempts fail in automated tests
- [ ] Precision and recall measured on labeled set, reported by condition
- [ ] Withdrawal and expiry remove all biometric data, verified by script
- [ ] Live demo accessible to a stranger following the README

---

*Last updated: 2026-10-27 | Next review: After Week 4 completion*
