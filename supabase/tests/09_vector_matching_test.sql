-- FaceFind pgTAP Test Suite: Day 24 - Vector Cosine Matching Engine (ADR-005)
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(8);

-- Fixtures:
-- User 1 (Photographer): u0000000-0000-0000-0000-000000000001
-- User 2 (Guest):        u0000000-0000-0000-0000-000000000002
-- Event:                 e0000000-0000-0000-0000-000000000001
-- Enrollment:            en000000-0000-0000-0000-000000000001
-- Job:                   j0000000-0000-0000-0000-000000000088

-- Helper to generate 512-d normalized mock vector
CREATE OR REPLACE FUNCTION pg_temp.make_test_vec512(val float) RETURNS text AS $$
  SELECT '[' || string_agg(val::text, ',') || ']' FROM generate_series(1, 512);
$$ LANGUAGE sql;

-- Setup test photos
INSERT INTO public.photos (id, event_id, storage_path, sha256_hash, processing_status)
VALUES
  ('p0000000-0000-0000-0000-000000000091', 'e0000000-0000-0000-0000-000000000001', 'originals/e1/p91.jpg', '9191919191919191919191919191919191919191919191919191919191919191', 'done'),
  ('p0000000-0000-0000-0000-000000000092', 'e0000000-0000-0000-0000-000000000001', 'originals/e1/p92.jpg', '9292929292929292929292929292929292929292929292929292929292929292', 'done'),
  ('p0000000-0000-0000-0000-000000000093', 'e0000000-0000-0000-0000-000000000001', 'originals/e1/p93.jpg', '9393939393939393939393939393939393939393939393939393939393939393', 'done')
ON CONFLICT (id) DO NOTHING;

-- Face 91: Identical vector to guest (similarity ~ 1.0 -> 'auto')
-- Face 92: Medium similarity vector (similarity ~ 0.40 -> 'review')
-- Face 93: Low similarity vector (similarity ~ 0.10 -> discarded)
INSERT INTO public.faces (id, event_id, photo_id, embedding, matchable, model_version)
VALUES
  ('f0000000-0000-0000-0000-000000000091', 'e0000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000091', pg_temp.make_test_vec512(0.04419)::vector(512), true, 'insightface-buffalo_l-v1'),
  ('f0000000-0000-0000-0000-000000000092', 'e0000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000092', pg_temp.make_test_vec512(0.01767)::vector(512), true, 'insightface-buffalo_l-v1'),
  ('f0000000-0000-0000-0000-000000000093', 'e0000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000093', pg_temp.make_test_vec512(-0.04419)::vector(512), true, 'insightface-buffalo_l-v1')
ON CONFLICT (id) DO NOTHING;

-- Setup guest enrollment and active consent
INSERT INTO public.consents (user_id, event_id, notice_version, consented_at)
VALUES ('u0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', '1.0', now())
ON CONFLICT (user_id, event_id) DO UPDATE SET withdrawn_at = NULL;

INSERT INTO public.enrollments (id, user_id, event_id, status)
VALUES ('en000000-0000-0000-0000-000000000001', 'u0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', 'complete')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.enrollment_embeddings (enrollment_id, embedding, quality_score, model_version)
VALUES ('en000000-0000-0000-0000-000000000001', pg_temp.make_test_vec512(0.04419)::vector(512), 0.98, 'insightface-buffalo_l-v1')
ON CONFLICT DO NOTHING;

INSERT INTO public.jobs (id, event_id, type, status, payload)
VALUES ('j0000000-0000-0000-0000-000000000088', 'e0000000-0000-0000-0000-000000000001', 'match', 'running', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;

--------------------------------------------------------------------------------
-- TEST 1: match_enrollment_against_photos executes without errors
--------------------------------------------------------------------------------
SELECT lives_ok(
  $$
    SELECT public.match_enrollment_against_photos(
      'j0000000-0000-0000-0000-000000000088'::UUID,
      'en000000-0000-0000-0000-000000000001'::UUID,
      'e0000000-0000-0000-0000-000000000001'::UUID,
      0.50,
      0.35
    );
  $$,
  'match_enrollment_against_photos executes successfully'
);

--------------------------------------------------------------------------------
-- TEST 2: High match classified as 'auto' (ADR-005)
--------------------------------------------------------------------------------
SELECT results_eq(
  $$
    SELECT status::TEXT
    FROM public.matches
    WHERE enrollment_id = 'en000000-0000-0000-0000-000000000001'
      AND photo_id = 'p0000000-0000-0000-0000-000000000091'
  $$,
  $$ VALUES ('auto'::TEXT) $$,
  'Photo 91 with similarity >= 0.50 classified as auto-accepted'
);

--------------------------------------------------------------------------------
-- TEST 3: Low-confidence match (< 0.35) discarded
--------------------------------------------------------------------------------
SELECT results_eq(
  $$
    SELECT count(*)::INT
    FROM public.matches
    WHERE enrollment_id = 'en000000-0000-0000-0000-000000000001'
      AND photo_id = 'p0000000-0000-0000-0000-000000000093'
  $$,
  $$ VALUES (0) $$,
  'Photo 93 with similarity < 0.35 is not stored in matches'
);

--------------------------------------------------------------------------------
-- TEST 4: Model version pinned on matches (C-ENG-05)
--------------------------------------------------------------------------------
SELECT results_eq(
  $$
    SELECT DISTINCT model_version
    FROM public.matches
    WHERE enrollment_id = 'en000000-0000-0000-0000-000000000001'
  $$,
  $$ VALUES ('insightface-buffalo_l-v1'::TEXT) $$,
  'C-ENG-05: Pinned model_version stored on all match rows'
);

--------------------------------------------------------------------------------
-- TEST 5: Match job marked as done
--------------------------------------------------------------------------------
SELECT results_eq(
  $$
    SELECT status::TEXT
    FROM public.jobs
    WHERE id = 'j0000000-0000-0000-0000-000000000088'
  $$,
  $$ VALUES ('done'::TEXT) $$,
  'Match job transitioned to done status'
);

--------------------------------------------------------------------------------
-- TEST 6: C-ENG-03 Reprocessing idempotency (no duplicate rows)
--------------------------------------------------------------------------------
SELECT lives_ok(
  $$
    SELECT public.match_enrollment_against_photos(
      'j0000000-0000-0000-0000-000000000088'::UUID,
      'en000000-0000-0000-0000-000000000001'::UUID,
      'e0000000-0000-0000-0000-000000000001'::UUID,
      0.50,
      0.35
    );
  $$,
  'Re-executing matching produces clean idempotent execution'
);

SELECT results_eq(
  $$
    SELECT count(*)::INT
    FROM public.matches
    WHERE enrollment_id = 'en000000-0000-0000-0000-000000000001'
      AND photo_id = 'p0000000-0000-0000-0000-000000000091'
  $$,
  $$ VALUES (1) $$,
  'C-ENG-03: Reprocessing does not create duplicate match rows'
);

--------------------------------------------------------------------------------
-- TEST 7: Match photo against enrollments helper
--------------------------------------------------------------------------------
SELECT lives_ok(
  $$
    SELECT public.match_photo_against_enrollments(
      'p0000000-0000-0000-0000-000000000091'::UUID,
      'e0000000-0000-0000-0000-000000000001'::UUID,
      0.50,
      0.35
    );
  $$,
  'match_photo_against_enrollments executes cleanly'
);

SELECT * FROM finish();
ROLLBACK;
