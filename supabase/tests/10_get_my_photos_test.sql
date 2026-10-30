-- FaceFind pgTAP Test Suite: Day 25 - Guest Private Gallery & RPCs (C-SEC-04, C-SEC-06, C-PRIV-01)
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(9);

-- Fixtures:
-- User 1 (Photographer): u0000000-0000-0000-0000-000000000001
-- User 2 (Guest):        u0000000-0000-0000-0000-000000000002
-- User 3 (Other Guest):  u0000000-0000-0000-0000-000000000003
-- Event:                 e0000000-0000-0000-0000-000000000001
-- Enrollment:            en000000-0000-0000-0000-000000000001

-- Setup test photos
INSERT INTO public.photos (id, event_id, storage_path, thumbnail_path, sha256_hash, processing_status)
VALUES
  ('p0000000-0000-0000-0000-000000000101', 'e0000000-0000-0000-0000-000000000001', 'originals/e1/p101.jpg', 'thumbs/e1/p101.webp', '1011011011011011011011011011011011011011011011011011011011011011', 'done'),
  ('p0000000-0000-0000-0000-000000000102', 'e0000000-0000-0000-0000-000000000001', 'originals/e1/p102.jpg', 'thumbs/e1/p102.webp', '1021021021021021021021021021021021021021021021021021021021021021', 'done'),
  ('p0000000-0000-0000-0000-000000000103', 'e0000000-0000-0000-0000-000000000001', 'originals/e1/p103.jpg', 'thumbs/e1/p103.webp', '1031031031031031031031031031031031031031031031031031031031031031', 'done'),
  ('p0000000-0000-0000-0000-000000000104', 'e0000000-0000-0000-0000-000000000001', 'originals/e1/p104.jpg', 'thumbs/e1/p104.webp', '1041041041041041041041041041041041041041041041041041041041041041', 'done')
ON CONFLICT (id) DO NOTHING;

-- Setup test faces
INSERT INTO public.faces (id, event_id, photo_id, embedding, matchable, model_version)
VALUES
  ('f0000000-0000-0000-0000-000000000101', 'e0000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000101', ('[' || string_agg('0.04419', ',') || ']')::vector(512), true, 'insightface-buffalo_l-v1'),
  ('f0000000-0000-0000-0000-000000000102', 'e0000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000102', ('[' || string_agg('0.04419', ',') || ']')::vector(512), true, 'insightface-buffalo_l-v1'),
  ('f0000000-0000-0000-0000-000000000103', 'e0000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000103', ('[' || string_agg('0.04419', ',') || ']')::vector(512), true, 'insightface-buffalo_l-v1'),
  ('f0000000-0000-0000-0000-000000000104', 'e0000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000104', ('[' || string_agg('0.04419', ',') || ']')::vector(512), true, 'insightface-buffalo_l-v1')
FROM generate_series(1, 512)
ON CONFLICT (id) DO NOTHING;

-- Setup guest enrollment and active consent
INSERT INTO public.consents (user_id, event_id, notice_version, consented_at)
VALUES ('u0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', '1.0', now())
ON CONFLICT (user_id, event_id) DO UPDATE SET withdrawn_at = NULL;

INSERT INTO public.enrollments (id, user_id, event_id, status)
VALUES ('en000000-0000-0000-0000-000000000001', 'u0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', 'complete')
ON CONFLICT (id) DO NOTHING;

-- Setup 4 matches with different statuses:
-- m101: 'auto' (must be returned)
-- m102: 'accepted' (must be returned)
-- m103: 'review' (must be hidden per DATA.md §1.9)
-- m104: 'rejected' (must be hidden per DATA.md §1.9)
INSERT INTO public.matches (id, enrollment_id, photo_id, face_id, event_id, similarity, status, source, model_version)
VALUES
  ('m0000000-0000-0000-0000-000000000101', 'en000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000101', 'f0000000-0000-0000-0000-000000000101', 'e0000000-0000-0000-0000-000000000001', 0.92, 'auto', 'automatic', 'insightface-buffalo_l-v1'),
  ('m0000000-0000-0000-0000-000000000102', 'en000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000102', 'f0000000-0000-0000-0000-000000000102', 'e0000000-0000-0000-0000-000000000001', 0.88, 'accepted', 'photographer', 'insightface-buffalo_l-v1'),
  ('m0000000-0000-0000-0000-000000000103', 'en000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000103', 'f0000000-0000-0000-0000-000000000103', 'e0000000-0000-0000-0000-000000000001', 0.42, 'review', 'automatic', 'insightface-buffalo_l-v1'),
  ('m0000000-0000-0000-0000-000000000104', 'en000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000104', 'f0000000-0000-0000-0000-000000000104', 'e0000000-0000-0000-0000-000000000001', 0.31, 'rejected', 'automatic', 'insightface-buffalo_l-v1')
ON CONFLICT (id) DO NOTHING;

--------------------------------------------------------------------------------
-- TEST 1: Functions exist
--------------------------------------------------------------------------------
SELECT has_function('public', 'get_my_photos', ARRAY['uuid', 'timestamp with time zone', 'integer'], 'get_my_photos function exists');
SELECT has_function('public', 'get_photo_download_access', ARRAY['uuid'], 'get_photo_download_access function exists');
SELECT has_function('public', 'report_match_not_me', ARRAY['uuid'], 'report_match_not_me function exists');

--------------------------------------------------------------------------------
-- TEST 4: get_my_photos returns only 'auto' and 'accepted' matches (excludes review & rejected)
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000002';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

SELECT is(
  (public.get_my_photos('e0000000-0000-0000-0000-000000000001'::uuid)->>'total_count')::int,
  2,
  'get_my_photos total_count counts only auto and accepted matches (excludes review and rejected)'
);

--------------------------------------------------------------------------------
-- TEST 5: C-SEC-06: No embeddings or similarity scores leaked in get_my_photos response
--------------------------------------------------------------------------------
SELECT ok(
  (public.get_my_photos('e0000000-0000-0000-0000-000000000001'::uuid)->'photos'->0->>'similarity') IS NULL,
  'C-SEC-06: Raw similarity score is strictly excluded from client response'
);

--------------------------------------------------------------------------------
-- TEST 6: get_photo_download_access grants access to matched photo
--------------------------------------------------------------------------------
SELECT is(
  (public.get_photo_download_access('p0000000-0000-0000-0000-000000000101'::uuid)->>'allowed')::boolean,
  true,
  'get_photo_download_access allows guest to download photo with auto match'
);

--------------------------------------------------------------------------------
-- TEST 7: get_photo_download_access denies access to review-status photo
--------------------------------------------------------------------------------
SELECT is(
  (public.get_photo_download_access('p0000000-0000-0000-0000-000000000103'::uuid)->>'allowed')::boolean,
  false,
  'get_photo_download_access denies guest access to photo with review-status match'
);

--------------------------------------------------------------------------------
-- TEST 8: report_match_not_me transitions match to rejected with source guest_report
--------------------------------------------------------------------------------
SELECT lives_ok(
  $$ SELECT public.report_match_not_me('m0000000-0000-0000-0000-000000000101'::uuid); $$,
  'report_match_not_me executes successfully for guest match'
);

SELECT is(
  status::text,
  'rejected',
  'Match status is transitioned to rejected after report_match_not_me'
) FROM public.matches WHERE id = 'm0000000-0000-0000-0000-000000000101';

SELECT * FROM finish();
ROLLBACK;
