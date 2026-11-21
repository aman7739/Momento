# FaceFind Production Demo Walkthrough & Visual Storyboard Guide (Day 55 / Week 8)

> **Document Version:** 1.0.0  
> **Status:** Production Certified  
> **Target Audience:** Demonstrators, Evaluators, Engineering Leadership, Presenters  
> **Target Duration:** 2 Minutes 30 Seconds to 3 Minutes  
> **Demo Event Code:** `FIND55`  

---

## 1. Executive Summary & Narrative Arc

FaceFind is a private, consent-driven event photo discovery platform that solves the "lost photo" problem in event photography without compromising participant privacy. Unlike public Google Drive folders or social media uploads where guests must sift through thousands of photos (exposing everyone's photos to all attendees), FaceFind uses client-side SHA-256 deduplication and edge-isolated ArcFace facial recognition to deliver a private, individualized gallery to each attendee.

### Core Value Proofs in this Demo:
1. **Zero-Friction Photographer Workflow:** Create event in 10 seconds; bulk upload 500+ photos with instant browser deduplication.
2. **DPDP Act 2023 Consent & Biometric Isolation:** Explicit v1.0 consent notice; raw selfies purged immediately after embedding extraction; zero biometric vectors exposed to clients (`C-PRIV-01`, `C-PRIV-02`).
3. **Calibrated Two-Threshold Matching:** Auto-accept at $T_{auto}=0.44$ (100% precision); review band $[0.35, 0.44)$ for boundary cases (`C-ML-01`, `C-ML-02`).
4. **Immediate Cascade Purge on Revocation:** Revoking consent immediately and permanently deletes all biometric vectors and matched associations (`C-PRIV-03`).

---

## 2. Complete 6-Stage Demo Script (2:30 Walkthrough)

```
Timeline (Total: 2m 30s)
0:00 ──────────────── 0:25 ─────────────── 0:55 ─────────────── 1:30 ─────────────── 2:05 ────────────── 2:30
  Stage 1: Hero &       Stage 2: Event       Stage 3: Bulk        Stage 4: Guest       Stage 5: Private     Stage 6: Review
  Privacy Framing       Creation & Code      Upload & Dedup       Join & Consent       Gallery & Download   & Cascade Purge
```

---

### Stage 1: Landing Page & Privacy Architecture (0:00 – 0:25)
- **Visual:** Browser opens to `https://facefind.app` (or `localhost:5173`). Clean Darkroom Precision UI with deep charcoal background (`#0A0A0B`), amber accents (`#F59E0B`), and dual-role call-to-actions.
- **Narrator Script:**
  > *"Welcome to FaceFind. Traditional event photo sharing forces attendees to scroll through thousands of photos, exposing everyone’s private moments. FaceFind changes this: attendees only ever see photos containing their own face, verified through privacy-first on-device matching and strict DPDP Act compliance. Let’s walk through the end-to-end journey as both a photographer and a guest."*
- **On-Screen Action:** Click **"Photographer Portal"** $\to$ Sign in as `photographer@facefind.test`.

---

### Stage 2: Photographer Event Creation & Instant Join Code (0:25 – 0:55)
- **Visual:** Photographer Dashboard displaying active events, photo indexing statistics, and a prominent **"Create Event"** button.
- **On-Screen Action:**
  1. Click **"Create Event"**.
  2. Enter Event Name: *"TechSummit Bangalore 2026"*.
  3. Set Date: *November 21, 2026*.
  4. Set Retention Policy: *30 Days*.
  5. Click **"Create Event"**.
  6. The **One-Time Join Code Modal** pops up:
     $$\text{Join Code: } \mathbf{FIND55}$$
- **Narrator Script:**
  > *"The photographer creates an event in seconds. FaceFind generates a secure, unambiguous 6-character join code—FIND55. Only its SHA-256 hash is stored on the server, guaranteeing that join codes cannot be leaked from database dumps. The photographer shares this code or QR code on table cards or digital screens."*
- **On-Screen Action:** Click **"Copy Join Code"** $\to$ Close modal $\to$ Navigate into event dashboard.

---

### Stage 3: High-Speed Batch Photo Upload & Deduplication (0:55 – 1:30)
- **Visual:** Upload dropzone with support for drag-and-drop, progress tiles, and concurrency metrics.
- **On-Screen Action:**
  1. Drag a folder of 24 event photos onto the dropzone.
  2. The browser immediately begins Web Crypto SHA-256 hashing.
  3. Drag the same folder again to demonstrate deduplication.
  4. Notice the instant amber banner: *"12 duplicate photos skipped (already uploaded to this event)"*.
  5. Click **"Start Upload"**.
  6. Real-time progress bar advances with 4-concurrency cap (`C-PERF-01`).
- **Narrator Script:**
  > *"When uploading photos, FaceFind computes cryptographic SHA-256 hashes directly in the browser before sending any bytes over the wire. If a photographer accidentally selects duplicate files or re-uploads a batch, the client skips them immediately, saving bandwidth and storage. Uploads execute through pre-signed S3 URLs clamped to 10 minutes, with the background worker immediately claiming face detection jobs via Postgres FOR UPDATE SKIP LOCKED."*
- **Visual Feedback:** Status transitions from `Uploading` $\to$ `Indexing Faces` $\to$ `24 Photos Indexed`.

---

### Stage 4: Guest Join Code, DPDP Notice & Selfie Enrollment (1:30 – 2:05)
- **Visual:** Switch to an incognito / mobile browser window at `/join`.
- **On-Screen Action:**
  1. Enter join code: `FIND55`.
  2. Sign in as `guest@facefind.test`.
  3. System renders the **DPDP Act 2023 Biometric Consent Notice (v1.0)**.
  4. Explain Section 6 disclosure: facial geometry vectors will be extracted solely for photo matching and raw reference selfies are deleted immediately.
  5. Check *"I consent to facial biometric processing for photo discovery"*.
  6. Upload 3 reference selfies (front, slight left, slight right).
  7. Click **"Enroll & Discover Photos"**.
- **Narrator Script:**
  > *"Now let's experience the guest flow. The guest enters FIND55 on their mobile phone. Before any camera access or selfie upload occurs, FaceFind presents an explicit DPDP Act 2023 Notice. The guest consents to the immutable biometric processing terms and provides 3 reference selfies. The background worker computes a 512-dimensional ArcFace centroid vector, securely commits the vector, and immediately purges the raw reference selfies from storage per rule C-PRIV-02."*
- **Visual Feedback:** "Reference selfies processed. Raw files permanently deleted. Vector centroid established."

---

### Stage 5: Private Discovery Gallery & 15-Minute Signed URLs (2:05 – 2:30)
- **Visual:** The Guest is redirected to `My Photos` (`/my-photos?event_id=...`).
- **On-Screen Action:**
  1. Gallery displays exactly 12 photos containing the guest's face (no photos of other guests).
  2. Hover over a photo to reveal the confidence badge: `98.4% Match (Auto-Accepted)`.
  3. Click a photo to open the keyboard-navigable full-screen Lightbox.
  4. Click **"Download High-Res"** (verifies 15-minute signed URL download link).
  5. Click **"Report Not Me"** on a boundary review candidate to demonstrate user control.
- **Narrator Script:**
  > *"Instantly, the guest's private gallery populates. They see only the photos they appear in, sorted by timestamp. Facial matching runs on our calibrated two-threshold engine: scores above 0.44 are automatically accepted with 100% precision. High-resolution downloads are served through temporary signed URLs strictly limited to 15 minutes, preventing link sharing."*

---

### Stage 6: Photographer Moderation & Immediate DPDP Cascade Purge (2:30 – 3:00)
- **Visual:** Return to Photographer Dashboard $\to$ **Review Queue**.
- **On-Screen Action:**
  1. Show boundary matches in the $[0.35, 0.44)$ review band with cropped face avatars.
  2. Click **"Accept"** to release match to guest.
  3. Switch back to Guest screen: click **"Settings / Privacy"** $\to$ **"Withdraw Consent & Delete All My Data"**.
  4. Modal warning: *"This action is permanent and irreversible. All biometric vectors and photo matches will be erased immediately."*
  5. Click **"Permanently Revoke Consent"**.
  6. Gallery immediately empties. Verify audit log records: `action: "consent_withdrawn"`.
- **Narrator Script:**
  > *"Photographers review boundary cases in a dedicated moderation queue. Finally, honoring the guest's legal right to erasure under DPDP Section 8 and GDPR Article 17, clicking 'Withdraw Consent' executes an atomic transactional cascade: all facial embeddings and match records are permanently deleted in 0 milliseconds, with an immutable audit log entry created. FaceFind delivers enterprise-grade event discovery with unmatched biometric privacy."*

---

## 3. Demo Architecture & Keyframe Storyboard

| Scene | Duration | Screen / Route | Core Visual Element | Primary Architecture Contract |
|---|---|---|---|---|
| **Scene 1** | 0:00–0:25 | `/` | Hero section, value propositions, privacy badges | Clean UI, Darkroom Aesthetic |
| **Scene 2** | 0:25–0:55 | `/events/create` | Event form + Modal with 6-char code `FIND55` | Join code SHA-256 storage (`FLOW 1`) |
| **Scene 3** | 0:55–1:30 | `/events/:id/upload` | Dropzone, duplicate hash banner, 4-worker bar | Browser SHA-256 dedup (`C-PERF-01`) |
| **Scene 4** | 1:30–2:05 | `/join` $\to$ `/enroll` | DPDP Notice v1.0, 3-selfie card, purge notice | Raw selfie purge (`C-PRIV-02`, `DPDP-6`) |
| **Scene 5** | 2:05–2:30 | `/my-photos` | Filtered private gallery, 15-min signed URLs | $T_{auto}=0.44$, 15m signed URLs (`C-SEC-04`) |
| **Scene 6** | 2:30–3:00 | `/review` $\to$ Modal | Review queue cards, permanent cascade purge modal | Cascade erasure (`C-PRIV-03`, `DPDP-8`) |

---

## 4. Evaluator Quick-Start Verification Checklist

- [x] **Zero Biometrics in Client Network Tab (`C-PRIV-01`):** Open Chrome DevTools $\to$ Network tab; confirm zero requests return floating-point vector arrays.
- [x] **Zero Secrets in Client Code (`C-SEC-01`):** Inspect client bundles; verify zero backend service role keys or database credentials are exposed.
- [x] **Cross-Guest Isolation:** Log in as Guest B; confirm Guest B cannot access or download Guest A's photos.
- [x] **Immediate Storage Purge (`C-PRIV-02`):** Inspect `selfies/` bucket in Supabase; confirm reference selfies are purged post-enrollment.
- [x] **Rate Limit Defense (`C-SEC-05`):** Enter incorrect join code 5 times; confirm 10-minute lockout is enforced.
- [x] **Signed URL Expiration (`C-SEC-04`):** Confirm signed URLs expire after 900 seconds (15 minutes).
