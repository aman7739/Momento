# FaceFind

> A private, consent-based event photo discovery platform. Guests see only the photos they personally appear in — no shared gallery, no privacy trade-offs.

---

## 📁 Engineering & Architecture Documentation (`MD/`)

All project specifications, architectural contracts, design records, and session tracking documents are organized inside the [`MD/`](./MD/) directory:

| Document | Purpose |
|---|---|
| [`MD/SESSION_HANDOFF.md`](./MD/SESSION_HANDOFF.md) | Single source of truth for build plan progress, daily log, and quality gates |
| [`MD/memory.md`](./MD/memory.md) | Persistent project memory, milestones, component inventory, and design tokens |
| [`MD/MASTER_SPEC.md`](./MD/MASTER_SPEC.md) | Master product and engineering specification |
| [`MD/ARCHITECTURE.md`](./MD/ARCHITECTURE.md) | System architecture, schemas, indexes, and RLS policies |
| [`MD/CONSTRAINTS.md`](./MD/CONSTRAINTS.md) | Non-negotiable technical, security, and performance constraints |
| [`MD/DECISIONS.md`](./MD/DECISIONS.md) | Architectural Decision Records (ADRs) |
| [`MD/FLOW.md`](./MD/FLOW.md) | End-to-end user and system sequence flows |
| [`MD/DATA.md`](./MD/DATA.md) | Data dictionary, schemas, types, and cascade rules |
| [`MD/FEATURE.md`](./MD/FEATURE.md) | Feature matrix, status, and phased roadmap |
| [`MD/VERSION_PIN.md`](./MD/VERSION_PIN.md) | Strict dependency and package version pins |
| [`MD/THREAT.md`](./MD/THREAT.md) | Threat modeling and security controls |
| [`MD/FAILURE.md`](./MD/FAILURE.md) | Failure modes and recovery procedures |
| [`MD/BUG.md`](./MD/BUG.md) | Known issues, tracking, and resolutions |
| [`MD/ROLLBACK.md`](./MD/ROLLBACK.md) | Rollback checklists and safe state recovery |
| [`MD/README.md`](./MD/README.md) | Detailed technical introduction and setup guide |

---

## Quick Start (Local Web App)

```bash
# Start frontend development server
npm --prefix apps/web run dev

# Run Quality Gates
npm --prefix apps/web run typecheck
npm --prefix apps/web run test
npm --prefix apps/web run build
```
