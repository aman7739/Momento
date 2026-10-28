# SESSION_HANDOFF.md — FaceFind Handoff Ritual

> **Version:** 1.0.0 | **Date:** 2026-10-27
> Read this at the start of every dev session. Update it at the end. This is the single source of current state.

---

## Current Status

| Field | Value |
|---|---|
| **Current Week** | Week 1 — Foundation |
| **Current Day** | Day 2 complete (Ready for Day 3) |
| **Git Tag** | None yet |
| **Last Completed Task** | Day 2: Core tables migration (`profiles`, `events`, `event_members`, `consents`, `join_attempts`), `on_auth_user_created` trigger, seed users (`seed.sql`), and database TypeScript types |
| **Next Action** | Day 3: Auth UI (Supabase client init, Zustand auth store, AuthGuard, Login/Signup pages, protected routes) |
| **Blockers** | Docker Desktop required for local `supabase start` container execution |

---

## Quality Gates (Must Pass Before Session End)

| Gate | Command | Status |
|---|---|---|
| TypeScript typecheck | `npx tsc -b` | ⏳ Not yet (frontend not scaffolded) |
| RLS tests | `supabase test db` | ⏳ Not yet (supabase not initialized) |
| Worker tests | `pytest apps/worker/tests/` | ⏳ Not yet (worker not scaffolded) |
| Lint | `npm run lint` | ⏳ Not yet |

> **Rule:** Do not end a session with a failing gate. If you must stop mid-session, mark which gates are failing and why.

---

## Week-by-Week Progress

| Week | Status | Git Tag | Gate Result | Notes |
|---|---|---|---|---|
| Week 1 — Foundation | 🔲 Not started | — | — | |
| Week 2 — Upload | 🔲 Not started | — | — | |
| Week 3 — Worker | 🔲 Not started | — | — | |
| Week 4 — Enrollment | 🔲 Not started | — | — | |
| Week 5 — Review & Deletion | 🔲 Not started | — | — | |
| Week 6 — Evaluation | 🔲 Not started | — | — | |
| Week 7 — Security | 🔲 Not started | — | — | |
| Week 8 — Deployment | 🔲 Not started | — | — | |

---

## Day-by-Day Log

### Pre-Session — 2026-10-27
**What was done:**
- Read FaceFind Project Report (`FaceFind_Project_Report.docx`)
- Created all 15 engineering/product contract documents:
  - `MASTER_SPEC.md`, `ARCHITECTURE.md`, `CONSTRAINTS.md`, `DECISIONS.md`
  - `FLOW.md`, `DATA.md`, `FEATURE.md`, `VERSION_PIN.md`
  - `BUG.md`, `FAILURE.md`, `ROLLBACK.md`, `THREAT.md`
  - `SESSION_HANDOFF.md`, `memory.md`, `README.md`
- All documents are populated with FaceFind-specific content from the project report.

### Day 1 — 2026-10-27
**What was done:**
- Initialized git repository (`git init`).
- Created comprehensive `.gitignore` covering credentials, environment files, biometric data, model files, and build outputs.
- Scaffolded frontend in `apps/web`:
  - `package.json`, `tsconfig.json`, `tsconfig.node.json`, `vite.config.ts`
  - `tailwind.config.js`, `postcss.config.js`, `index.html`, `src/index.css`
  - `src/App.tsx`, `src/main.tsx`, `src/vite-env.d.ts`, `.env.example`
- Scaffolded backend worker in `apps/worker`:
  - `requirements.txt`, `Dockerfile`, `.env.example`, `app/main.py`, `app/config.py`
- Initialized Supabase setup in `supabase/`:
  - `config.toml`, migration `20261001000000_enable_pgvector.sql`
- Added `docker-compose.yml`, `docs/`, and `.github/workflows/ci.yml`.
- Staged and created initial Day 1 git commit.

**What was not done:**
- Local Docker container boot (`supabase start` requires Docker Desktop daemon running).
- `npm install` for frontend node_modules (can be run with `npm ci` in `apps/web`).

**Blockers / Decisions needed:**
- Ensure Docker Desktop is launched on the host before running `supabase start`.

### Day 2 — 2026-10-28
**What was done:**
- Authored migration `supabase/migrations/20261002000000_core_tables.sql`:
  - Enums: `event_status`, `member_status`, `photo_proc_status`, `match_status`, `match_source`, `job_type`, `job_status`.
  - Tables: `profiles` (with cascade to `auth.users`), `events`, `event_members` (unique constraint on `(event_id, user_id)`), `consents` (unique constraint on `(user_id, event_id)`), and `join_attempts`.
  - Function & Trigger: `public.handle_new_user()` on `auth.users` with `SECURITY DEFINER` and `SET search_path = public` to auto-populate user profiles.
- Authored `supabase/seed.sql` for seeding two local test users:
  - Photographer (`photographer@facefind.test`)
  - Guest (`guest@facefind.test`)
- Created TypeScript interfaces matching schema in `apps/web/src/types/database.ts`.
- Committed Day 2 deliverables to git.

**What was not done:**
- `supabase db reset` execution (waiting on Docker Desktop container runtime).

**Blockers / Decisions needed:**
- None. Ready for Day 3.

---

## Pre-Session Checklist (Run at Start of Every Session)

```bash
# 1. Pull latest changes
git pull origin main

# 2. Check current git tag
git describe --tags --always

# 3. Start local Supabase
supabase start
supabase status

# 4. Start frontend dev server
cd apps/web && npm run dev

# 5. Check TypeScript (should be 0 errors)
npx tsc -b

# 6. Run RLS tests (when initialized)
supabase test db

# 7. Check worker health (when initialized)
curl http://localhost:8000/health
```

---

## Post-Session Checklist (Run at End of Every Session)

```bash
# 1. Run TypeScript check
npx tsc -b
# Must exit 0

# 2. Run RLS tests
supabase test db
# All tests pass

# 3. Run worker tests
pytest apps/worker/tests/ -v
# All pass

# 4. Commit all changes
git add -A
git commit -m "Day N: [what was done]"

# 5. If week complete: tag and verify
git tag week-N
git push origin main --tags

# 6. Update this file:
#    - Update "Current Status" table at top
#    - Add entry to "Day-by-Day Log"
#    - Note any blockers or open questions

# 7. Run supabase db reset to verify migrations still apply cleanly
supabase db reset
```

---

## Open Questions (Resolve Before Week 4)

These are from DECISIONS.md — must be finalized before enrollment/matching starts:

| # | Question | Deadline | Status |
|---|---|---|---|
| 1 | Use `worker_role` (scoped grants) or service key for worker? | Before Day 15 (Week 3) | Open |
| 2 | Which InsightFace model pack? (`buffalo_l` or lighter) | Before Day 17 | Open |
| 3 | Final auto-accept threshold (placeholder: 0.50)? | After Week 6 evaluation | Deferred intentionally |
| 4 | Supabase hosted project created / free slot available? | Before Day 50 (Week 8) | Open |

---

## Environment Snapshot

```
Node:        (check: node --version)  → target: 20.18.0
npm:         (check: npm --version)   → target: 10.9.0
Python:      (check: python --version) → target: 3.11.9
Supabase CLI:(check: supabase --version) → target: 1.222.0
Docker:      (check: docker --version) → required for local stack
```

---

## Critical Context for AI Assistants

If an AI assistant is resuming this session, read these files in this order:
1. `SESSION_HANDOFF.md` ← you are here
2. `memory.md` — component inventory and milestones
3. `MASTER_SPEC.md` — product scope
4. `ARCHITECTURE.md` — database schemas and RLS
5. `CONSTRAINTS.md` — non-negotiable rules
6. `DECISIONS.md` — architectural decisions (prevent refactoring loops)
7. `FEATURE.md` — what's built vs planned vs out of scope

**Golden rule:** Do not fabricate test results. Do not skip RLS policy writes. Do not add out-of-scope features. If uncertain, check CONSTRAINTS.md first.

---

*Last updated: 2026-10-27 | Update this file at the end of every development session.*
