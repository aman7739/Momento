# CONSTRAINTS.md — FaceFind Non-Negotiable Rules

> **Version:** 1.0.0 | **Date:** 2026-10-27
> These are hard rules. They are not guidelines. Deviating from them requires a new ADR in DECISIONS.md and explicit sign-off.

---

## 1. Security — Credential & Key Rules

### C-SEC-01: No Secrets in Client Code
- `SUPABASE_SERVICE_KEY` and any API keys MUST only exist in server-side environment variables (worker `.env`, CI secrets).
- The frontend may only use `SUPABASE_ANON_KEY`.
- **Violation = immediate revert. No exceptions.**

### C-SEC-02: No Secrets in Git
```
# .gitignore MUST include:
.env
.env.local
.env.*.local
*.env
supabase/.env
apps/worker/.env
test-photos/
model-files/
```

### C-SEC-03: RLS is the Security Boundary
- Every table that holds user or event data MUST have `ROW LEVEL SECURITY ENABLED`.
- No table may be left without policies and still be readable by the anon or authenticated role.
- Verification: `SELECT tablename FROM pg_tables WHERE schemaname = 'public'` — every table must appear in `pg_policies`.

### C-SEC-04: Signed URLs Only for Storage
- No storage bucket may be set to public.
- Signed download URLs: max 15-minute expiry.
- Signed upload URLs: max 10-minute expiry.
- The URL must be issued server-side after an ownership/membership check.

### C-SEC-05: Rate Limiting on Join Codes
- Maximum 5 wrong code attempts per user per 10-minute window.
- The 6th attempt must return HTTP 429 / RLS block without revealing whether the code exists.
- Implemented via `join_attempts` table + database check.

### C-SEC-06: Embeddings Never Leave the Server
- Face embeddings and enrollment embeddings must never be serialized into any API response sent to the browser.
- The `/get_my_photos` RPC returns photo metadata and signed URLs — never similarity scores or vectors.

---

## 2. Privacy — Biometric Data Rules

### C-PRIV-01: Consent Before Processing
- No selfie may be passed to the face detection model until a `consents` row exists for that `(user_id, event_id)` pair.
- Joining an event does NOT constitute consent. Consent requires an explicit acceptance action on the ConsentNotice screen.

### C-PRIV-02: Selfies Deleted After Enrollment
- Selfie image files in the `selfies/` storage bucket MUST be deleted after embeddings are successfully generated.
- If embedding fails for a selfie, the file must still be deleted; the enrollment is marked failed for that selfie.
- Verification: storage bucket listing after enrollment must show zero files for that user/event.

### C-PRIV-03: Deletion is Complete
- Consent withdrawal: DELETE enrollment embeddings, DELETE all matches for that enrollment, DELETE storage selfie files (if any remain).
- Event expiry: DELETE photos, thumbnails, faces, all matches, all enrollments for that event.
- A verification script must confirm zero rows remain in each table for the deleted entity.

### C-PRIV-04: Notice Version Must Be Stored
- The `consents` table stores `notice_version` (a semantic version string).
- If the consent notice text changes, the version must be bumped and users re-consented.

### C-PRIV-05: Non-Enrolled Faces
- Faces of people who never enrolled are still embedded during detection (unavoidable for matching).
- These embeddings are NEVER returned to any user.
- They are DELETED at event expiry via the cleanup job.

---

## 3. Engineering — Code Quality Rules

### C-ENG-01: Strict TypeScript — Zero `any`
```json
// tsconfig.json must include:
{
  "compilerOptions": {
    "strict": true,
    "noImplicitAny": true,
    "strictNullChecks": true,
    "noUncheckedIndexedAccess": true
  }
}
```
- `npx tsc -b` must exit with code 0 before any PR merge.
- ESLint rule `@typescript-eslint/no-explicit-any: error` must be active.

### C-ENG-02: No Direct `supabase` Calls from Components
- Components may NOT call `supabase.from(...)` directly.
- All Supabase queries must go through custom hooks (`hooks/`) or service modules (`lib/`).
- This makes mocking possible and prevents scattered query logic.

### C-ENG-03: Worker Job Idempotency
- Reprocessing a photo (re-running a detect job) must DELETE existing face rows for that photo before inserting new ones.
- A crashed/retried job must produce identical results, not duplicate rows.
- Enforced by: `DELETE FROM faces WHERE photo_id = $1` before inserting in the detect job handler.

### C-ENG-04: `FOR UPDATE SKIP LOCKED` on Job Claims
- The worker job claim query MUST use `FOR UPDATE SKIP LOCKED` to prevent two worker instances from claiming the same job.
- No other locking mechanism is acceptable.

### C-ENG-05: Model Version on Every Embedding Row
- Every `faces` row and every `enrollment_embeddings` row MUST include `model_version`.
- If the model is upgraded, a migration script must mark old rows and trigger reprocessing.

---

## 4. ML — Matching Rules

### C-ML-01: No Hard-Coded Threshold as Truth
- Thresholds (auto-accept: ~0.50, review band: ~0.35–0.50) are **starting placeholders**.
- Final values MUST be chosen from the Week 6 precision/recall curve on a labeled test set.
- Hard-coding values without evaluation is a constraint violation.

### C-ML-02: Precision Target First
- Set precision target (98–99% at auto-accept) BEFORE choosing the threshold.
- Then choose the lowest threshold that meets it.
- Report the recall you achieve at that threshold.

### C-ML-03: False Match > Missed Match (Severity)
- A false match (wrong person sees a photo) is treated as more severe than a missed match (guest misses a photo they're in).
- When in doubt, route to review queue, not auto-accept.

### C-ML-04: Quality Gate is Mandatory
- Faces below quality thresholds (too small, too blurry, extreme profile angle) must be stored as `matchable = false`, not silently dropped.
- This preserves an audit trail.

---

## 5. Performance — Quota and Limits

### C-PERF-01: Upload Concurrency Cap
- Browser upload concurrency: maximum **4 simultaneous uploads**.
- This prevents saturating the signed URL endpoint and free-tier rate limits.

### C-PERF-02: Selfie Count Bounds
- Minimum: **3 usable selfies** (reject enrollment below this with clear feedback).
- Maximum: **7 selfies** (reject additional files silently after the cap).

### C-PERF-03: File Validation
- Accepted types: JPEG, PNG, WebP only.
- Maximum photo size: enforce a cap (suggest 20 MB per photo).
- SHA-256 deduplication: skip files whose hash already exists for the event.

### C-PERF-04: Supabase Free Tier Awareness
- Storage: ~1 GB total. Demo event photos should be compressed to 1–2 MB each.
- Database: 500 MB limit. Monitor with `pg_database_size()`.
- Connections: use connection pooling in the worker (PgBouncer or Supabase pool mode).

### C-PERF-05: Worker CPU-Only
- InsightFace runs CPU-only (ONNX Runtime CPU). GPU is out of scope for v1.0.
- Expected throughput: measure at Week 7. Target: process 1,000 photos in under 30 minutes on a 2-core VM.

---

## 6. Compliance

### C-COMP-01: DPDP Act 2023 (India)
- Consent notice must cover: purpose, who sees results, retention period, withdrawal rights, correction rights.
- A plain-language withdrawal mechanism must be accessible within the app.
- This report is a technical plan. Before any public/commercial use, seek legal review for the jurisdictions where the app is operated.

### C-COMP-02: InsightFace License
- InsightFace pretrained models are for **non-commercial research use**.
- Acceptable for a portfolio project; state this clearly in the README.
- If the project becomes a paid product: replace the model with a commercially licensed alternative before launch.
- License text, source URL, and check date must be recorded in `docs/LICENSES.md`.

---

*Last updated: 2026-10-27 | Constraints Owner: AK*
