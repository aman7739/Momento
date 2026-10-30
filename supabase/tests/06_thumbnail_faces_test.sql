-- FaceFind pgTAP Test Suite: Day 18 - Thumbnail Path Persistence & Multi-Face Storage
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(6);

-- Fixtures:
-- Event 1: e0000000-0000-0000-0000-000000000001
-- Photo 70: p0000000-0000-0000-0000-000000000070
-- Job 70: j0000000-0000-0000-0000-000000000070

INSERT INTO public.photos (id, event_id, storage_path, sha256_hash, processing_status)
VALUES (
  'p0000000-0000-0000-0000-000000000070',
  'e0000000-0000-0000-0000-000000000001',
  'originals/e0000000-0000-0000-0000-000000000001/p70.jpg',
  '7070707070707070707070707070707070707070707070707070707070707070',
  'processing'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.jobs (id, event_id, type, status, payload)
VALUES (
  'j0000000-0000-0000-0000-000000000070',
  'e0000000-0000-0000-0000-000000000001',
  'detect',
  'running',
  jsonb_build_object('photo_id', 'p0000000-0000-0000-0000-000000000070')
)
ON CONFLICT (id) DO NOTHING;

--------------------------------------------------------------------------------
-- TEST 1: save_photo_faces updates thumbnail_path on photos table
--------------------------------------------------------------------------------
WITH vector_data AS (
  SELECT array_to_string(array_fill(0.05::numeric, ARRAY[512]), ',') AS vec_str
)
SELECT is(
  (
    SELECT (public.save_photo_faces(
      'j0000000-0000-0000-0000-000000000070',
      'p0000000-0000-0000-0000-000000000070',
      'e0000000-0000-0000-0000-000000000001',
      jsonb_build_array(
        jsonb_build_object(
          'embedding', '[' || vec_str || ']',
          'bbox', jsonb_build_object('x', 100, 'y', 120, 'w', 80, 'h', 80),
          'quality_score', 0.94,
          'matchable', true,
          'model_version', 'insightface-buffalo_l-v1'
        ),
        jsonb_build_object(
          'embedding', '[' || vec_str || ']',
          'bbox', jsonb_build_object('x', 240, 'y', 130, 'w', 85, 'h', 85),
          'quality_score', 0.91,
          'matchable', true,
          'model_version', 'insightface-buffalo_l-v1'
        )
      ),
      'thumbs/e0000000-0000-0000-0000-000000000001/p70.webp'
    )->>'faces_saved')::INT
    FROM vector_data
  ),
  2,
  'save_photo_faces saved 2 faces in multi-face photo'
);

--------------------------------------------------------------------------------
-- TEST 2: Verify thumbnail_path persisted on photo record
--------------------------------------------------------------------------------
SELECT is(
  (SELECT thumbnail_path FROM public.photos WHERE id = 'p0000000-0000-0000-0000-000000000070'),
  'thumbs/e0000000-0000-0000-0000-000000000001/p70.webp',
  'Photo thumbnail_path correctly persisted in photos table'
);

--------------------------------------------------------------------------------
-- TEST 3: Verify photo processing_status is 'done'
--------------------------------------------------------------------------------
SELECT is(
  (SELECT processing_status FROM public.photos WHERE id = 'p0000000-0000-0000-0000-000000000070'),
  'done'::public.photo_proc_status,
  'Photo processing_status is done'
);

--------------------------------------------------------------------------------
-- TEST 4: Verify exactly 2 faces exist for photo 70
--------------------------------------------------------------------------------
SELECT is(
  (SELECT count(*)::INT FROM public.faces WHERE photo_id = 'p0000000-0000-0000-0000-000000000070'),
  2,
  'Exactly 2 face rows exist for photo 70'
);

--------------------------------------------------------------------------------
-- TEST 5: Verify job 70 finished_at is populated
--------------------------------------------------------------------------------
SELECT ok(
  (SELECT finished_at IS NOT NULL FROM public.jobs WHERE id = 'j0000000-0000-0000-0000-000000000070'),
  'Job finished_at timestamp is populated'
);

--------------------------------------------------------------------------------
-- TEST 6: Zero faces call with thumbnail_path still updates thumbnail_path
--------------------------------------------------------------------------------
SELECT (public.save_photo_faces(
  'j0000000-0000-0000-0000-000000000070',
  'p0000000-0000-0000-0000-000000000070',
  'e0000000-0000-0000-0000-000000000001',
  '[]'::jsonb,
  'thumbs/e0000000-0000-0000-0000-000000000001/p70_v2.webp'
));

SELECT is(
  (SELECT thumbnail_path FROM public.photos WHERE id = 'p0000000-0000-0000-0000-000000000070'),
  'thumbs/e0000000-0000-0000-0000-000000000001/p70_v2.webp',
  'Zero-face photo still updates thumbnail_path'
);

SELECT * FROM finish();
ROLLBACK;
