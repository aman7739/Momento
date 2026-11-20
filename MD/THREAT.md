# THREAT.md — FaceFind Security Model

> **Version:** 1.0.0 | **Date:** 2026-10-27
> STRIDE threat matrix, prompt-injection defenses, SSRF/XSS protections, and credential boundaries.

---

## 1. Trust Boundaries

```
┌──────────────────────────────────────────────────────────────┐
│  UNTRUSTED ZONE                                              │
│  Browser (any user) ─── Public Internet ─── Anon Requests  │
└─────────────────────┬────────────────────────────────────────┘
                      │ JWT (anon key, user JWT)
┌─────────────────────▼───────────────────────────────────────┐
│  SEMI-TRUSTED ZONE                                           │
│  Supabase API Gateway ─── RLS Policies ─── Auth Middleware  │
└─────────────────────┬───────────────────────────────────────┘
                      │ Service Key (server-side only)
┌─────────────────────▼────────────────────────────────────────┐
│  TRUSTED ZONE                                                │
│  FastAPI Worker ─── PostgreSQL (worker_role or service key) │
│  Env vars only — credentials never leave this boundary      │
└──────────────────────────────────────────────────────────────┘
```

---

## 2. STRIDE Threat Matrix

### S — Spoofing (Identity)

| Threat | Attack Vector | Mitigation |
|---|---|---|
| Impersonate another user to access their photos | Forge another user's JWT | Supabase Auth validates JWTs server-side; RLS enforces `auth.uid()` |
| Replay expired JWT | Replay captured token | JWTs have short expiry; Supabase handles refresh |
| Brute-force join codes | Enumerate all codes | Rate limiter: 5 attempts per 10 min per user; SHA-256 hash comparison |
| Self-approve event membership | Call approve_member() with own member_id | `is_event_owner()` check in RLS policy; guest cannot call photographer RPCs |

### T — Tampering (Data Integrity)

| Threat | Attack Vector | Mitigation |
|---|---|---|
| Modify another user's match status | Direct REST call to `matches` table | RLS: guests can only SELECT their own matches, not UPDATE |
| Inject a malicious job payload (type confusion) | POST a crafted job | Worker reads only from the `jobs` table (no HTTP job creation endpoint) |
| Swap photo storage path to access another event | Guess `originals/event_b/...` path | Signed URLs are event-scoped; paths are opaque UUIDs; storage policies check ownership |
| Alter consent record post-consent | Direct PATCH to `consents` | RLS: INSERT only; no UPDATE policy on consents |

### R — Repudiation (Non-Deniability)

| Threat | Attack Vector | Mitigation |
|---|---|---|
| Photographer denies review decision | No audit trail | `audit_log` table records every accept/reject with `actor_id`, `action`, `target_id`, `created_at` |
| Guest denies consent | No timestamped proof | `consents` table stores `consented_at`, `notice_version`; immutable INSERT-only |

### I — Information Disclosure

| Threat | Attack Vector | Mitigation |
|---|---|---|
| Guest reads another guest's photos | Guess photo UUID or brute-force storage path | Signed URLs are short-lived; no direct bucket access; all access checked server-side |
| Leak face embeddings to browser | API returns embedding vector | `get_my_photos()` returns photo metadata + signed URLs only; embeddings never serialized to any response |
| Event members see other members' identities | List members API | RLS: members see only their own `event_members` row; owner sees all |
| Worker logs expose biometric data | Log formatter serializes face objects | Logging config excludes `embedding`, `vector` fields; validated in tests |
| Signed URL reveals storage path structure | URL inspection | UUIDs used as paths; structure reveals nothing sensitive |

### D — Denial of Service

| Threat | Attack Vector | Mitigation |
|---|---|---|
| Upload 10,000 large photos per event | Bypass client-side size cap | Server enforces signed URL batch size + photo size cap |
| Flood join code attempts | Script automated guesses | Rate limiter in `join_attempts` table (5/10min per user) |
| Submit thousands of enrollment jobs | Create multiple enrollments | `UNIQUE (user_id, event_id)` on enrollments; one enrollment per guest per event |
| Worker OOM via huge image | Upload a 500 MB image | File size cap enforced at signed URL stage; worker resizes before detection |

### E — Elevation of Privilege

| Threat | Attack Vector | Mitigation |
|---|---|---|
| Guest accesses photographer-only RPCs | Call `approve_member()` etc. | `is_event_owner()` check in every photographer RPC; guest JWT never grants owner privileges |
| Worker reads data outside its event | Bug in worker job handler | Every worker query filters by `event_id` from job payload; ADR-004 enforces this |
| Pending member accesses event data | Probe event data before approval | RLS: `is_event_member()` checks `status = 'active'` only |

---

## 3. Input Validation Rules

### 3.1 Photo Upload
```typescript
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

function validateFile(file: File): ValidationResult {
  if (!ALLOWED_TYPES.includes(file.type)) return { valid: false, reason: 'unsupported_type' };
  if (file.size > MAX_FILE_SIZE_BYTES) return { valid: false, reason: 'file_too_large' };
  return { valid: true };
}
```

### 3.2 Join Code
- Must be exactly 8 alphanumeric characters.
- Server hashes with SHA-256 before comparison.
- Rate-limited before hash computation to prevent oracle attacks.

### 3.3 Event Name / Display Fields
- Max length: 255 characters.
- No HTML allowed in display fields — escape on render, not on input.
- Use `textContent` in React (default), never `dangerouslySetInnerHTML`.

---

## 4. XSS Prevention

| Risk | Location | Mitigation |
|---|---|---|
| Stored XSS via event name | Event detail page | React escapes by default; never use `dangerouslySetInnerHTML` |
| XSS via photo metadata | Photo gallery | All data rendered as text nodes; no HTML in photo metadata |
| XSS via error messages | Toast/notification | Error messages from API are sanitized before rendering |

**Policy:** Never use `dangerouslySetInnerHTML`. If rich text is needed in the future, use a sanitizer (DOMPurify) — but it is not needed for v1.0.

---

## 5. SSRF Prevention

FaceFind v1.0 does not make server-side HTTP requests to user-supplied URLs. SSRF surface is minimal.

| Potential Surface | Mitigation |
|---|---|
| Worker downloads photos from storage | Storage URLs are generated internally (Supabase signed URLs) — not user-supplied |
| Future webhook feature | Not in scope for v1.0 |

---

## 6. Credential Boundaries

| Credential | Storage | Used By | Must Never Appear In |
|---|---|---|---|
| `SUPABASE_ANON_KEY` | `apps/web/.env.local` | Frontend browser | Git, logs, error messages |
| `SUPABASE_SERVICE_KEY` | `apps/worker/.env` | Worker only | Frontend, Git, logs, CI output |
| `DATABASE_URL` | `apps/worker/.env` | Worker DB connection | Frontend, Git |
| `SUPABASE_JWT_SECRET` | Supabase dashboard only | Supabase auth | Anywhere in code |
| Model files | `apps/worker/models/` (git-ignored) | Worker | Git |

### `.gitignore` enforcement
```
.env
.env.local
.env.*.local
apps/worker/.env
apps/worker/models/
test-photos/
backups/
*.dump
```

### Pre-commit check (recommended)
Install `git-secrets` or `detect-secrets` to block committing credentials:
```bash
pip install detect-secrets
detect-secrets scan > .secrets.baseline
# Add to pre-commit hook
```

---

## 7. Prompt Injection Defense

FaceFind v1.0 does not use an LLM. Prompt injection is not a current threat surface.

For future AI features (v2+):
- AI inputs are structured data (embeddings, metadata), not free text.
- If free-text input is ever added (e.g., photo captions), it must be passed through a sanitizer before any AI processing.

---

## 8. Privacy Threat Model

| User Type | What They Can Access | What They Cannot Access |
|---|---|---|
| Unauthenticated | Nothing (all endpoints require auth) | Everything |
| Pending member | Nothing about the event | Event data, other members, photos |
| Active guest | Own enrollment, own matches, own photo signed URLs | Other guests' data, face embeddings, full photo list |
| Photographer | Event data, all members, review queue, audit log | Other photographers' events, face embeddings |
| Worker | Jobs, photos, faces, embeddings, matches (scoped to event) | Other events' data (enforced by discipline + role grants) |

---

## 9. Security Testing Checklist (Week 7)

- [x] Guest A cannot read guest B's enrollment, matches, photos via any query or RPC (Verified Day 42 in `19_security_cross_user_pentest.sql` & `cross_user_pentest.test.ts`)
- [x] User in event 1 cannot read anything from event 2 (Verified Day 42 cross-event boundary isolation)
- [x] Pending member sees nothing after joining (Verified in `01_rls_test.sql` & `rls_contracts.test.ts`)
- [x] Revoked member cannot access event after revocation (Verified in `18_edge_case_security_hardening_test.sql`)
- [x] Expired join code returns failure (not 200) (Verified in `18_edge_case_security_hardening_test.sql`)
- [x] 6th wrong code attempt is blocked (rate limit test) (Verified in `01_rls_test.sql` & `20_rate_limiting_dos_test.sql`)
- [x] Direct storage path request (no signed URL) returns 403 / barred by RLS (Verified Day 42 storage policies in `19_security_cross_user_pentest.sql`)
- [x] Path traversal sequences (`../`, `..\`, null bytes) strictly rejected by storage services (Verified Day 45 & 47 in `validateStoragePath` & Test 101)
- [x] Expired signed URL returns 403 / is rejected (Verified in `token_session_security.test.ts` & C-SEC-04 15m/10m bounds)
- [x] Unauthenticated request to any RPC returns 401 / Authentication required (Verified in `19_security_cross_user_pentest.sql` & `cross_user_pentest.test.ts`)
- [x] Worker logs contain no embedding data (Verified in `apps/worker/app/logger.py` `sanitize_log_dict` & Tests 86, 108, 114)
- [x] Audit log is append-only and cannot be altered or deleted by any user (Verified Day 46 in `trg_audit_log_immutable` & `23_audit_logging_compliance_test.sql`)
- [x] Database check constraint prevents biometrics from leaking into audit log metadata (Verified Day 46 in `chk_audit_log_no_biometrics`)
- [x] Automated security audit passes with 100% score (Verified Day 47 in `scripts/run_security_audit.py` & `docs/security_report.md`)

---

*Last updated: 2026-11-20 (Week 7 certified, `week-7`) | Security Owner: Antigravity AI Engineering Security Suite*
