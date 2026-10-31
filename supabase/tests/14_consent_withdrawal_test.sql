-- FaceFind pgTAP Test Suite: Day 30 - Consent Withdrawal & Data Deletion (FLOW.md Flow 8, C-PRIV-01, C-PRIV-03)
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(10);

-- Fixtures:
-- User 1 (Photographer / Owner): u0000000-0000-0000-0000-000000000001
-- User 2 (Guest):                u0000000-0000-0000-0000-000000000002
-- User 3 (Stranger):             u0000000-0000-0000-0000-000000000003
-- Event:                         e0000000-0000-0000-0000-000000000001
-- Enrollment:                    en000000-0000-0000-0000-000000000001

--------------------------------------------------------------------------------
-- TEST 1: Functions exist
--------------------------------------------------------------------------------
SELECT has_function('public', 'withdraw_consent', ARRAY['uuid'], 'withdraw_consent RPC exists');
SELECT has_function('public', 'verify_deletion', ARRAY['uuid', 'uuid'], 'verify_deletion RPC exists');
SELECT has_function('public', 'leave_event', ARRAY['uuid'], 'leave_event RPC exists');

--------------------------------------------------------------------------------
-- SETUP: Re-seed guest enrollment, 3 reference embeddings, and 2 matches
--------------------------------------------------------------------------------
-- Ensure active consent and completed enrollment
INSERT INTO public.consents (user_id, event_id, notice_version, consented_at, withdrawn_at)
VALUES ('u0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', '1.0', now(), NULL)
ON CONFLICT (user_id, event_id) DO UPDATE SET withdrawn_at = NULL;

INSERT INTO public.enrollments (id, user_id, event_id, status)
VALUES ('en000000-0000-0000-0000-000000000001', 'u0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', 'complete')
ON CONFLICT (id) DO UPDATE SET status = 'complete';

-- Insert 3 512-d embeddings
INSERT INTO public.enrollment_embeddings (id, enrollment_id, embedding, quality_score, model_version)
SELECT
  ('ee000000-0000-0000-0000-00000000000' || i)::uuid,
  'en000000-0000-0000-0000-000000000001',
  ('[' || string_agg('0.04419', ',') || ']')::vector(512),
  0.92,
  'insightface-buffalo_l-v1'
FROM generate_series(1, 3) AS s(i), generate_series(1, 512)
GROUP BY i
ON CONFLICT (id) DO NOTHING;

-- Insert 2 matches
INSERT INTO public.matches (id, enrollment_id, photo_id, face_id, event_id, similarity, status, source, model_version)
VALUES
  ('m0000000-0000-0000-0000-000000000301', 'en000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000101', 'f0000000-0000-0000-0000-000000000101', 'e0000000-0000-0000-0000-000000000001', 0.94, 'auto', 'automatic', 'insightface-buffalo_l-v1'),
  ('m0000000-0000-0000-0000-000000000302', 'en000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000102', 'f0000000-0000-0000-0000-000000000102', 'e0000000-0000-0000-0000-000000000001', 0.89, 'accepted', 'photographer', 'insightface-buffalo_l-v1')
ON CONFLICT (id) DO NOTHING;

--------------------------------------------------------------------------------
-- TEST 4: Stranger cannot verify deletion for another guest without ownership
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000003';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

SELECT throws_ok(
  $$ SELECT public.verify_deletion('e0000000-0000-0000-0000-000000000001'::uuid, 'u0000000-0000-0000-0000-000000000002'::uuid) $$,
  'Access denied: caller cannot verify deletion for another user',
  'Stranger cannot verify deletion for another user'
);

--------------------------------------------------------------------------------
-- TEST 5: Guest executes withdraw_consent(e1)
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000002';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

SELECT is(
  (public.withdraw_consent('e0000000-0000-0000-0000-000000000001'::uuid)->>'success')::boolean,
  true,
  'withdraw_consent executes successfully'
);

--------------------------------------------------------------------------------
-- TEST 6: Complete cascade deletion verified in database (C-PRIV-03)
--------------------------------------------------------------------------------
SELECT is(
  (SELECT COUNT(*)::int FROM public.enrollment_embeddings WHERE enrollment_id = 'en000000-0000-0000-0000-000000000001'),
  0,
  'All reference vector embeddings are deleted from enrollment_embeddings'
);

SELECT is(
  (SELECT COUNT(*)::int FROM public.matches WHERE enrollment_id = 'en000000-0000-0000-0000-000000000001'),
  0,
  'All matches linking user to event photos are deleted from matches'
);

SELECT is(
  (SELECT (withdrawn_at IS NOT NULL) FROM public.consents WHERE user_id = 'u0000000-0000-0000-0000-000000000002' AND event_id = 'e0000000-0000-0000-0000-000000000001'),
  true,
  'consents.withdrawn_at timestamp is set'
);

--------------------------------------------------------------------------------
-- TEST 9: verify_deletion returns is_clean: true and zero counts
--------------------------------------------------------------------------------
SELECT is(
  (public.verify_deletion('e0000000-0000-0000-0000-000000000001'::uuid)->>'is_clean')::boolean,
  true,
  'verify_deletion reports is_clean: true'
);

--------------------------------------------------------------------------------
-- TEST 10: get_my_photos immediately rejects caller with consent_required
--------------------------------------------------------------------------------
SELECT is(
  (public.get_my_photos('e0000000-0000-0000-0000-000000000001'::uuid)->>'error'),
  'consent_required',
  'get_my_photos blocks access after consent withdrawal per C-PRIV-01'
);

ROLLBACK;
