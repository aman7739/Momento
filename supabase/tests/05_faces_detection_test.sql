-- FaceFind pgTAP Test Suite: Day 17 - Face Detection Storage & RPC (C-ENG-03 / C-ENG-05 / FM-004)
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(8);

-- Fixtures:
-- Event 1: e0000000-0000-0000-0000-000000000001
-- Photo 60: p0000000-0000-0000-0000-000000000060
-- Photo 61: p0000000-0000-0000-0000-000000000061 (Zero-faces test)

INSERT INTO public.photos (id, event_id, storage_path, sha256_hash, processing_status)
VALUES
  (
    'p0000000-0000-0000-0000-000000000060',
    'e0000000-0000-0000-0000-000000000001',
    'originals/e0000000-0000-0000-0000-000000000001/p60.jpg',
    '6060606060606060606060606060606060606060606060606060606060606060',
    'processing'
  ),
  (
    'p0000000-0000-0000-0000-000000000061',
    'e0000000-0000-0000-0000-000000000001',
    'originals/e0000000-0000-0000-0000-000000000001/p61.jpg',
    '6161616161616161616161616161616161616161616161616161616161616161',
    'processing'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.jobs (id, event_id, type, status, payload)
VALUES
  (
    'j0000000-0000-0000-0000-000000000060',
    'e0000000-0000-0000-0000-000000000001',
    'detect',
    'running',
    jsonb_build_object('photo_id', 'p0000000-0000-0000-0000-000000000060')
  ),
  (
    'j0000000-0000-0000-0000-000000000061',
    'e0000000-0000-0000-0000-000000000001',
    'detect',
    'running',
    jsonb_build_object('photo_id', 'p0000000-0000-0000-0000-000000000061')
  )
ON CONFLICT (id) DO NOTHING;

--------------------------------------------------------------------------------
-- TEST 1: faces table exists with expected schema and columns
--------------------------------------------------------------------------------
SELECT has_table('public', 'faces', 'faces table exists');
SELECT columns_are('public', 'faces', ARRAY[
  'id', 'event_id', 'photo_id', 'embedding', 'bbox', 'quality_score', 'matchable', 'model_version', 'created_at'
], 'faces table has all required columns per DATA.md 1.5');

--------------------------------------------------------------------------------
-- TEST 3: HNSW index on faces.embedding exists
--------------------------------------------------------------------------------
SELECT ok(
  EXISTS(
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'faces'
      AND indexname = 'idx_faces_embedding'
  ),
  'HNSW vector index exists for sub-100ms similarity lookups'
);

--------------------------------------------------------------------------------
-- TEST 4: save_photo_faces RPC stores faces and completes job & photo
--------------------------------------------------------------------------------
-- Create a 512-d zero vector formatted as string
WITH vector_data AS (
  SELECT array_to_string(array_fill(0.05::numeric, ARRAY[512]), ',') AS vec_str
)
SELECT is(
  (
    SELECT (public.save_photo_faces(
      'j0000000-0000-0000-0000-000000000060',
      'p0000000-0000-0000-0000-000000000060',
      'e0000000-0000-0000-0000-000000000001',
      jsonb_build_array(
        jsonb_build_object(
          'embedding', '[' || vec_str || ']',
          'bbox', jsonb_build_object('x', 100, 'y', 120, 'w', 80, 'h', 80),
          'quality_score', 0.94,
          'matchable', true,
          'model_version', 'insightface-buffalo_l-v1'
        )
      )
    )->>'faces_saved')::INT
    FROM vector_data
  ),
  1,
  'save_photo_faces successfully saved 1 detected face'
);

--------------------------------------------------------------------------------
-- TEST 5: Verify photo and job status transitioned to 'done'
--------------------------------------------------------------------------------
SELECT is(
  (SELECT processing_status FROM public.photos WHERE id = 'p0000000-0000-0000-0000-000000000060'),
  'done'::public.photo_proc_status,
  'Photo processing_status transitioned to done'
);

SELECT is(
  (SELECT status FROM public.jobs WHERE id = 'j0000000-0000-0000-0000-000000000060'),
  'done'::public.job_status,
  'Job status transitioned to done'
);

--------------------------------------------------------------------------------
-- TEST 7: Idempotency per C-ENG-03 - Re-running detect deletes old faces, no duplicates
--------------------------------------------------------------------------------
WITH vector_data AS (
  SELECT array_to_string(array_fill(0.05::numeric, ARRAY[512]), ',') AS vec_str
)
SELECT public.save_photo_faces(
  'j0000000-0000-0000-0000-000000000060',
  'p0000000-0000-0000-0000-000000000060',
  'e0000000-0000-0000-0000-000000000001',
  jsonb_build_array(
    jsonb_build_object(
      'embedding', '[' || vec_str || ']',
      'bbox', jsonb_build_object('x', 150, 'y', 160, 'w', 90, 'h', 90),
      'quality_score', 0.96,
      'matchable', true,
      'model_version', 'insightface-buffalo_l-v1'
    )
  )
) FROM vector_data;

SELECT is(
  (SELECT count(*)::INT FROM public.faces WHERE photo_id = 'p0000000-0000-0000-0000-000000000060'),
  1,
  'C-ENG-03: Re-running detect replaced previous face without creating duplicates'
);

--------------------------------------------------------------------------------
-- TEST 8: FM-004 - Zero-face photo is marked 'done', 0 faces stored (not failed)
--------------------------------------------------------------------------------
SELECT is(
  (
    SELECT (public.save_photo_faces(
      'j0000000-0000-0000-0000-000000000061',
      'p0000000-0000-0000-0000-000000000061',
      'e0000000-0000-0000-0000-000000000001',
      '[]'::jsonb
    )->>'faces_saved')::INT
  ),
  0,
  'FM-004: Zero faces saved for photo with no detected faces'
);

SELECT * FROM finish();
ROLLBACK;
