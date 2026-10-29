# FaceFind

> A private, consent-based event photo discovery platform. Guests see only the photos they appear in — no shared gallery, no privacy trade-offs.

---

## Table of Contents
- [Problem](#problem)
- [Solution](#solution)
- [Architecture](#architecture)
- [Quick Start (Local)](#quick-start-local)
- [Developer Scripts](#developer-scripts)
- [Project Structure](#project-structure)
- [Documentation](#documentation)
- [Limitations](#limitations)
- [License Notice](#license-notice)

---

## Problem

At a wedding or family function, a photographer takes thousands of photos. Guests want only the photos they appear in — not a gallery of strangers. Manual distribution is slow, incomplete, and shares too much with too many people.

## Solution

1. Photographer creates a private event and uploads all photos.
2. Guests join with a unique code and consent to face matching.
3. Guests upload 3–7 selfies.
4. The system matches faces and shows each guest only their own photos.
5. No public gallery. No cross-guest visibility.

---

## Architecture

```
Browser (React/Vite)
  │
  ├── Supabase Auth (JWT)
  ├── Supabase DB (PostgreSQL + pgvector + RLS)
  └── Supabase Storage (private buckets, signed URLs only)
  
FastAPI Worker (Docker)
  ├── Claims jobs from PostgreSQL queue
  ├── Runs InsightFace (CPU) for face detection + embedding
  └── Writes face embeddings and match results to DB
```

Full topology: see [`ARCHITECTURE.md`](./ARCHITECTURE.md)

---

## Quick Start (Local)

### Prerequisites
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) ≥ 4 GB RAM
- [Node.js 20 LTS](https://nodejs.org/)
- [Python 3.11](https://www.python.org/)
- [Supabase CLI 1.222.0](https://supabase.com/docs/guides/cli)

### 1. Clone the repo
```bash
git clone https://github.com/yourusername/facefind.git
cd facefind
```

### 2. Start local Supabase
```bash
supabase start
supabase status
# Note the API URL and anon key from the output
```

### 3. Configure the frontend
```bash
cd apps/web
cp .env.example .env.local
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY from `supabase status`
```

### 4. Install frontend dependencies and run
```bash
npm ci
npm run dev
# → http://localhost:5173
```

### 5. Configure and start the worker
```bash
cd apps/worker
cp .env.example .env
# Fill in SUPABASE_URL, SUPABASE_SERVICE_KEY, and DATABASE_URL

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
# → http://localhost:8000/health
```

### 6. Run database tests
```bash
supabase test db
```

---

## Developer Scripts

| Command | Location | Description |
|---|---|---|
| `npm run dev` | `apps/web/` | Start Vite dev server |
| `npm run build` | `apps/web/` | TypeScript check + production build |
| `npm run lint` | `apps/web/` | ESLint (0 warnings allowed) |
| `npx tsc -b` | `apps/web/` | TypeScript type check (must exit 0) |
| `supabase start` | root | Start local Supabase stack |
| `supabase test db` | root | Run pgTAP RLS tests |
| `supabase db reset` | root | Reset DB + re-run all migrations |
| `supabase db push` | root | Push migrations to hosted project |
| `pytest tests/ -v` | `apps/worker/` | Run worker unit tests |
| `uvicorn app.main:app --reload` | `apps/worker/` | Start worker dev server |

---

## Project Structure

```
facefind/
├── apps/
│   ├── web/            # Vite + React + TypeScript + Tailwind
│   └── worker/         # FastAPI + InsightFace (Python)
├── supabase/
│   ├── migrations/     # SQL migrations (apply with supabase db reset)
│   └── tests/          # pgTAP RLS tests
├── docs/
│   ├── decisions.md    # Architectural decision log
│   ├── LICENSES.md     # Third-party license acknowledgments
│   ├── evaluation.md   # Precision/recall evaluation report (Week 6)
│   └── architecture.png
├── docker-compose.yml
└── .github/workflows/ci.yml
```

---

## Documentation

| File | Purpose |
|---|---|
| [`MASTER_SPEC.md`](./MASTER_SPEC.md) | Product scope, design system, and roadmap |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Database schemas, RLS policies, component layout |
| [`CONSTRAINTS.md`](./CONSTRAINTS.md) | Non-negotiable engineering and privacy rules |
| [`DECISIONS.md`](./DECISIONS.md) | Architectural decision records (ADRs) |
| [`FLOW.md`](./FLOW.md) | End-to-end sequence diagrams for every user flow |
| [`DATA.md`](./DATA.md) | Canonical data models and ownership rules |
| [`FEATURE.md`](./FEATURE.md) | Feature inventory (built / planned / out of scope) |
| [`VERSION_PIN.md`](./VERSION_PIN.md) | Exact pinned package versions |
| [`BUG.md`](./BUG.md) | Defect tracker |
| [`FAILURE.md`](./FAILURE.md) | Failure modes and recovery strategies |
| [`ROLLBACK.md`](./ROLLBACK.md) | Emergency rollback procedures |
| [`THREAT.md`](./THREAT.md) | STRIDE threat model and security controls |
| [`SESSION_HANDOFF.md`](./SESSION_HANDOFF.md) | Current status and session handoff checklist |
| [`memory.md`](./memory.md) | Persistent project memory and component inventory |

---

## Limitations

- **Face matching is probabilistic, not definitive.** Precision and recall are measured and reported (see `docs/evaluation.md`). Similarity scores are not proof of identity.
- **Group photos:** A photo matched for you may include other people. You will not see their identities, but they may receive the same photo.
- **Non-enrolled faces:** Faces of people who never enrolled are temporarily embedded during processing and deleted at event expiry.
- **CPU-only inference:** The worker runs on CPU (no GPU in v1.0). Processing speed is measured in `docs/evaluation.md`.
- **Portfolio scale:** Optimized for demo-scale events (hundreds to low thousands of photos). Not load-tested for large commercial events.
- **Non-commercial model license:** InsightFace pretrained models are for non-commercial research use. See `docs/LICENSES.md`. A commercially licensed model replacement is required before any paid use.

---

## License Notice

FaceFind source code: MIT License (see `LICENSE`).

Third-party components with additional license requirements:
- **InsightFace:** Non-commercial research use only. See `docs/LICENSES.md`.
- **ONNX Runtime:** MIT License.
- Full license inventory: [`docs/LICENSES.md`](./docs/LICENSES.md)

---

## Privacy & Consent

FaceFind is designed around consent:
- Guests must explicitly accept a consent notice before any face processing.
- Selfie images are deleted immediately after embeddings are generated.
- Guests can withdraw consent and delete all their data at any time.
- Event expiry deletes all photos, faces, matches, and embeddings.

This is a technical plan. Before any public or commercial use, review biometric data and data-protection regulations for your jurisdiction (e.g., DPDP Act 2023 for India).

---

*Built by Aman Kumar (AK) — 2026*
