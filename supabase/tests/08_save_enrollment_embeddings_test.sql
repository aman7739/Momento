-- FaceFind pgTAP Test Suite: Day 23 - save_enrollment_embeddings RPC
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(8);

-- Fixtures:
-- User 2 (Guest): u0000000-0000-0000-0000-000000000002
-- Event:          e0000000-0000-0000-0000-000000000001
-- Enrollment:     en000000-0000-0000-0000-000000000001
-- Job:            j0000000-0000-0000-0000-000000000099

INSERT INTO public.enrollments (id, user_id, event_id, status)
VALUES (
  'en000000-0000-0000-0000-000000000001',
  'u0000000-0000-0000-0000-000000000002',
  'e0000000-0000-0000-0000-000000000001',
  'pending'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.jobs (id, event_id, type, status, payload)
VALUES (
  'j0000000-0000-0000-0000-000000000099',
  'e0000000-0000-0000-0000-000000000001',
  'enroll',
  'running',
  jsonb_build_object('enrollment_id', 'en000000-0000-0000-0000-000000000001')
)
ON CONFLICT (id) DO NOTHING;

--------------------------------------------------------------------------------
-- TEST 1: Calling without consent raises C-PRIV-01 violation
--------------------------------------------------------------------------------
-- Delete any existing consent first
DELETE FROM public.consents
WHERE user_id = 'u0000000-0000-0000-0000-000000000002'
  AND event_id = 'e0000000-0000-0000-0000-000000000001';

SELECT throws_ok(
  $$
    SELECT public.save_enrollment_embeddings(
      'j0000000-0000-0000-0000-000000000099'::UUID,
      'en000000-0000-0000-0000-000000000001'::UUID,
      'e0000000-0000-0000-0000-000000000001'::UUID,
      '[{"embedding": [0.1], "quality_score": 0.95}]'::JSONB,
      'complete'
    )
  $$,
  'C-PRIV-01 violation: No active consent found for user u0000000-0000-0000-0000-000000000002 in event e0000000-0000-0000-0000-000000000001',
  'save_enrollment_embeddings strictly blocks processing without active DPDP consent'
);

--------------------------------------------------------------------------------
-- TEST 2: Valid consent allows saving embeddings
--------------------------------------------------------------------------------
INSERT INTO public.consents (user_id, event_id, notice_version, consented_at)
VALUES (
  'u0000000-0000-0000-0000-000000000002',
  'e0000000-0000-0000-0000-000000000001',
  '1.0',
  now()
)
ON CONFLICT (user_id, event_id) DO UPDATE SET withdrawn_at = NULL;

-- Create dummy 512-dim vector
CREATE OR REPLACE FUNCTION pg_temp.make_test_vec512(val float) RETURNS text AS $$
  SELECT '[' || string_agg(val::text, ',') || ']' FROM generate_series(1, 512);
$$ LANGUAGE sql;

SELECT lives_ok(
  format($$
    SELECT public.save_enrollment_embeddings(
      'j0000000-0000-0000-0000-000000000099'::UUID,
      'en000000-0000-0000-0000-000000000001'::UUID,
      'e0000000-0000-0000-0000-000000000001'::UUID,
      jsonb_build_array(
        jsonb_build_object('embedding', %1$L::text, 'quality_score', 0.98, 'model_version', 'insightface-buffalo_l-v1'),
        jsonb_build_object('embedding', %1$L::text, 'quality_score', 0.95, 'model_version', 'insightface-buffalo_l-v1'),
        jsonb_build_object('embedding', %1$L::text, 'quality_score', 0.92, 'model_version', 'insightface-buffalo_l-v1')
      ),
      'complete'
    );
  $$, pg_temp.make_test_vec512(0.04419)),
  'save_enrollment_embeddings completes successfully with valid consent'
);

--------------------------------------------------------------------------------
-- TEST 3: Embeddings are persisted in enrollment_embeddings table
--------------------------------------------------------------------------------
SELECT results_eq(
  $$
    SELECT count(*)::INT
    FROM public.enrollment_embeddings
    WHERE enrollment_id = 'en000000-0000-0000-0000-000000000001'
  $$,
  $$ VALUES (3) $$,
  'All 3 reference selfie embeddings stored in enrollment_embeddings table'
);

--------------------------------------------------------------------------------
-- TEST 4: Model version pinned per C-ENG-05
--------------------------------------------------------------------------------
SELECT results_eq(
  $$
    SELECT DISTINCT model_version
    FROM public.enrollment_embeddings
    WHERE enrollment_id = 'en000000-0000-0000-0000-000000000001'
  $$,
  $$ VALUES ('insightface-buffalo_l-v1'::TEXT) $$,
  'C-ENG-05: Model version pinned on all enrollment_embeddings rows'
);

--------------------------------------------------------------------------------
-- TEST 5: Enrollment status updated to 'complete'
--------------------------------------------------------------------------------
SELECT results_eq(
  $$
    SELECT status::TEXT
    FROM public.enrollments
    WHERE id = 'en000000-0000-0000-0000-000000000001'
  $$,
  $$ VALUES ('complete'::TEXT) $$,
  'Enrollment status transitions to complete'
);

--------------------------------------------------------------------------------
-- TEST 6: Job status updated to 'done'
--------------------------------------------------------------------------------
SELECT results_eq(
  $$
    SELECT status::TEXT
    FROM public.jobs
    WHERE id = 'j0000000-0000-0000-0000-000000000099'
  $$,
  $$ VALUES ('done'::TEXT) $$,
  'Enroll job status transitions to done'
);

--------------------------------------------------------------------------------
-- TEST 7: Downstream match job enqueued (FLOW.md Flow 5 step 149)
--------------------------------------------------------------------------------
SELECT results_eq(
  $$
    SELECT count(*)::INT
    FROM public.jobs
    WHERE event_id = 'e0000000-0000-0000-0000-000000000001'
      AND type = 'match'
      AND status = 'queued'
      AND payload->>'enrollment_id' = 'en000000-0000-0000-0000-000000000001'
  $$,
  $$ VALUES (1) $$,
  'Downstream match job enqueued with correct payload'
);

--------------------------------------------------------------------------------
-- TEST 8: C-ENG-03 Idempotency: Prior embeddings purged on reprocessing
--------------------------------------------------------------------------------
SELECT lives_ok(
  format($$
    SELECT public.save_enrollment_embeddings(
      'j0000000-0000-0000-0000-000000000099'::UUID,
      'en000000-0000-0000-0000-000000000001'::UUID,
      'e0000000-0000-0000-0000-000000000001'::UUID,
      jsonb_build_array(
        jsonb_build_object('embedding', %1$L::text, 'quality_score', 0.99, 'model_version', 'insightface-buffalo_l-v1')
      ),
      'complete'
    );
  $$, pg_temp.make_test_vec512(0.04419)),
  'Reprocess enrollment succeeds'
);

SELECT results_eq(
  $$
    SELECT count(*)::INT
    FROM public.enrollment_embeddings
    WHERE enrollment_id = 'en000000-0000-0000-0000-000000000001'
  $$,
  $$ VALUES (1) $$,
  'C-ENG-03: Reprocessing cleanly purged old 3 embeddings before saving new 1'
);

SELECT * FROM finish();
ROLLBACK;
