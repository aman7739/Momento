# Architectural Decision Log

For the full list of Architectural Decision Records (ADRs), see [`../DECISIONS.md`](../DECISIONS.md).

## Summary of Core Decisions
- **ADR-01**: PostgreSQL + pgvector for vector storage (single source of truth with relational integrity and RLS).
- **ADR-02**: InsightFace (buffalo_l / buffalo_sc) on CPU for face detection & 512-dim embedding generation.
- **ADR-03**: Two-threshold matching engine (High threshold $\ge 0.65$ auto-match, Low threshold $\ge 0.50$ review queue).
- **ADR-04**: Asynchronous job queue in PostgreSQL with `FOR UPDATE SKIP LOCKED`.
- **ADR-05**: Storage access via short-lived signed URLs only (15-min download, 10-min upload).
- **ADR-06**: DPDP & privacy-first design: consent required before enrollment, user-initiated complete biometric deletion.
