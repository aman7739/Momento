-- FaceFind pgTAP Test Suite: Day 33 - End-to-End Review, Deletion & Lifecycle Certification
-- (FLOW.md Flow 7, 8 & 9, FEATURE.md §8 & §9, CONSTRAINTS.md C-PRIV-01, C-PRIV-03, C-SEC-03, C-SEC-06)
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(14);

-- Fixtures:
-- User 1 (Photographer / Owner): u0000000-0000-0000-0000-000000000001
-- User 2 (Guest):                u0000000-0000-0000-0000-000000000002
-- User 3 (Guest 2):              u0000000-0000-0000-0000-000000000003
-- Dedicated E2E Event:           e0000000-0000-0000-0000-000000000088

--------------------------------------------------------------------------------
-- STAGE 1: Seed E2E Event, Photos, Faces, Enrollments, and Uncertain Matches
--------------------------------------------------------------------------------
INSERT INTO public.events (id, owner_id, name, event_date, status, expires_at, retention_days)
VALUES ('e0000000-0000-0000-0000-000000000088', 'u0000000-0000-0000-0000-000000000001', 'E2E Lifecycle Gala', '2026-11-20', 'active', now() + interval '90 days', 90)
ON CONFLICT (id) DO UPDATE SET status = 'active', retention_days = 90;

-- Active membership for Guest 2
INSERT INTO public.event_members (event_id, user_id, status)
VALUES ('e0000000-0000-0000-0000-000000000088', 'u0000000-0000-0000-0000-000000000002', 'active')
ON CONFLICT (event_id, user_id) DO UPDATE SET status = 'active';

-- Guest 2 Consent and Enrollment
INSERT INTO public.consents (user_id, event_id, notice_version, consented_at)
VALUES ('u0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000088', '1.0', now())
ON CONFLICT (user_id, event_id) DO UPDATE SET withdrawn_at = NULL;

INSERT INTO public.enrollments (id, user_id, event_id, status)
VALUES ('en000000-0000-0000-0000-000000000088', 'u0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000088', 'complete')
ON CONFLICT (id) DO UPDATE SET status = 'complete';

-- Insert Guest Reference Embedding
INSERT INTO public.enrollment_embeddings (id, enrollment_id, embedding, quality_score, model_version)
VALUES (
  'ee000000-0000-0000-0000-000000000088',
  'en000000-0000-0000-0000-000000000088',
  ('[' || string_agg('0.04419', ',') || ']')::vector(512),
  0.95,
  'insightface-buffalo_l-v1'
)
FROM generate_series(1, 512)
ON CONFLICT (id) DO NOTHING;

-- Seed Photo & Face
INSERT INTO public.photos (id, event_id, storage_path, thumbnail_path, sha256_hash, processing_status)
VALUES
  ('p0000000-0000-0000-0000-000000000088', 'e0000000-0000-0000-0000-000000000088', 'originals/e88/p88.jpg', 'thumbs/e88/p88.webp', 'hash8888', 'done'),
  ('p0000000-0000-0000-0000-000000000089', 'e0000000-0000-0000-0000-000000000088', 'originals/e88/p89.jpg', 'thumbs/e88/p89.webp', 'hash8989', 'done')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.faces (id, event_id, photo_id, bbox, embedding, matchable, model_version)
VALUES
  ('f0000000-0000-0000-0000-000000000088', 'e0000000-0000-0000-0000-000000000088', 'p0000000-0000-0000-0000-000000000088', '{"x": 10, "y": 10, "w": 40, "h": 40}', ('[' || string_agg('0.04419', ',') || ']')::vector(512), true, 'insightface-buffalo_l-v1'),
  ('f0000000-0000-0000-0000-000000000089', 'e0000000-0000-0000-0000-000000000088', 'p0000000-0000-0000-0000-000000000089', '{"x": 15, "y": 15, "w": 45, "h": 45}', ('[' || string_agg('0.04419', ',') || ']')::vector(512), true, 'insightface-buffalo_l-v1')
FROM generate_series(1, 512)
ON CONFLICT (id) DO NOTHING;

-- Seed 2 uncertain matches held in review queue (ADR-005: 0.35 - 0.50)
INSERT INTO public.matches (id, enrollment_id, photo_id, face_id, event_id, similarity, status, source, model_version)
VALUES
  ('m0000000-0000-0000-0000-000000000088', 'en000000-0000-0000-0000-000000000088', 'p0000000-0000-0000-0000-000000000088', 'f0000000-0000-0000-0000-000000000088', 'e0000000-0000-0000-0000-000000000088', 0.44, 'review', 'automatic', 'insightface-buffalo_l-v1'),
  ('m0000000-0000-0000-0000-000000000089', 'en000000-0000-0000-0000-000000000088', 'p0000000-0000-0000-0000-000000000089', 'f0000000-0000-0000-0000-000000000089', 'e0000000-0000-0000-0000-000000000088', 0.39, 'review', 'automatic', 'insightface-buffalo_l-v1')
ON CONFLICT (id) DO UPDATE SET status = 'review';

--------------------------------------------------------------------------------
-- STAGE 2: Photographer Review Queue & Moderation (Flow 7)
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000001';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

-- Step 2.1: Photographer fetches review queue
SELECT is(
  (public.get_review_queue('e0000000-0000-0000-0000-000000000088'::uuid)->>'total_count')::int,
  2,
  'Stage 2.1: Review queue accurately exposes 2 uncertain matches'
);

-- Step 2.2: Moderate match 88 -> accept
SELECT is(
  (public.moderate_match('m0000000-0000-0000-0000-000000000088'::uuid, 'accepted')->>'status')::text,
  'accepted',
  'Stage 2.2: Photographer accepts match 88'
);

-- Step 2.3: Moderate match 89 -> reject
SELECT is(
  (public.moderate_match('m0000000-0000-0000-0000-000000000089'::uuid, 'rejected')->>'status')::text,
  'rejected',
  'Stage 2.3: Photographer rejects match 89'
);

-- Step 2.4: Verify audit log recorded both moderation decisions
SELECT is(
  (SELECT count(*)::int FROM public.audit_log WHERE event_id = 'e0000000-0000-0000-0000-000000000088' AND action IN ('match_accepted', 'match_rejected')),
  2,
  'Stage 2.4: Audit trail records both photographer moderation decisions'
);

--------------------------------------------------------------------------------
-- STAGE 3: Guest Gallery Visibility Verification (C-SEC-06)
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000002';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

-- Guest should only see accepted match (photo 88), not rejected match (photo 89)
SELECT is(
  (public.get_my_photos('e0000000-0000-0000-0000-000000000088'::uuid)->>'total_count')::int,
  1,
  'Stage 3: Guest gallery only reveals accepted match (rejected match excluded per C-SEC-06)'
);

--------------------------------------------------------------------------------
-- STAGE 4: Guest Consent Withdrawal & Verification (Flow 8, C-PRIV-03)
--------------------------------------------------------------------------------
-- Guest executes consent withdrawal
SELECT is(
  (public.withdraw_consent('e0000000-0000-0000-0000-000000000088'::uuid)->>'success')::boolean,
  true,
  'Stage 4.1: Guest consent withdrawal executes successfully'
);

-- Deletion verification confirms clean state
SELECT is(
  (public.verify_deletion('e0000000-0000-0000-0000-000000000088'::uuid, 'u0000000-0000-0000-0000-000000000002'::uuid)->>'is_clean')::boolean,
  true,
  'Stage 4.2: verify_deletion confirms 0 residual embeddings and 0 residual matches'
);

-- Guest gallery is completely empty after withdrawal
SELECT is(
  (public.get_my_photos('e0000000-0000-0000-0000-000000000088'::uuid)->>'total_count')::int,
  0,
  'Stage 4.3: Guest gallery returns 0 photos after consent withdrawal'
);

--------------------------------------------------------------------------------
-- STAGE 5: Event Retention Policy & Compliance Auditing (Day 32)
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000001';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

-- Update retention policy to 30 days
SELECT is(
  (public.set_event_retention_policy('e0000000-0000-0000-0000-000000000088'::uuid, 30)->>'retention_days')::int,
  30,
  'Stage 5.1: Photographer updates event retention policy to 30 days'
);

-- Verify compliance summary reports consent withdrawal
SELECT is(
  (public.get_event_compliance_summary('e0000000-0000-0000-0000-000000000088'::uuid)->>'consents_withdrawn')::int,
  1,
  'Stage 5.2: Compliance summary reflects consent withdrawal count'
);

--------------------------------------------------------------------------------
-- STAGE 6: Event Lifecycle & Cascaded Purge (Flow 9, C-PRIV-03)
--------------------------------------------------------------------------------
-- Step 6.1: Close event
SELECT is(
  (public.close_event('e0000000-0000-0000-0000-000000000088'::uuid)->>'status')::text,
  'closed',
  'Stage 6.1: Photographer closes event'
);

-- Step 6.2: Archive event & enqueue cleanup job
SELECT is(
  (public.archive_event('e0000000-0000-0000-0000-000000000088'::uuid)->>'status')::text,
  'archived',
  'Stage 6.2: Photographer archives event and enqueues worker cleanup job'
);

-- Step 6.3: Purge event data
SELECT is(
  (public.purge_event_data('e0000000-0000-0000-0000-000000000088'::uuid)->>'success')::boolean,
  true,
  'Stage 6.3: purge_event_data executes cascade purge across all tables'
);

-- Step 6.4: Post-purge verification — photos, faces, and matches are completely purged
SELECT is(
  (SELECT count(*)::int FROM public.photos WHERE event_id = 'e0000000-0000-0000-0000-000000000088') +
  (SELECT count(*)::int FROM public.faces WHERE event_id = 'e0000000-0000-0000-0000-000000000088') +
  (SELECT count(*)::int FROM public.matches WHERE event_id = 'e0000000-0000-0000-0000-000000000088'),
  0,
  'Stage 6.4: Zero residual photos, faces, or matches remain in database post-purge (C-PRIV-03)'
);

SELECT * FROM finish();

ROLLBACK;
