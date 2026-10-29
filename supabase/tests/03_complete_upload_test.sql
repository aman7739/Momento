-- FaceFind pgTAP Test Suite: Day 12 - Upload Completion and Jobs Queue
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(8);

-- Fixtures:
-- User A (Photographer): a0000000-0000-0000-0000-000000000001
-- User B (Guest):        b0000000-0000-0000-0000-000000000002
-- Event 1:               e0000000-0000-0000-0000-000000000001 (Owned by A)

--------------------------------------------------------------------------------
-- TEST 1: Owner can call complete_photo_upload
--------------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';

SELECT lives_ok(
  $$
    SELECT public.complete_photo_upload(
      'p0000000-0000-0000-0000-000000000010'::UUID,
      'e0000000-0000-0000-0000-000000000001'::UUID,
      'originals/e0000000-0000-0000-0000-000000000001/p0000000-0000-0000-0000-000000000010.jpg',
      '1111111111111111111111111111111111111111111111111111111111111111',
      1920,
      1080
    )
  $$,
  'Owner can call complete_photo_upload successfully'
);

--------------------------------------------------------------------------------
-- TEST 2: Photo record exists with 'uploaded' status
--------------------------------------------------------------------------------
SELECT ok(
  EXISTS(
    SELECT 1 FROM public.photos
    WHERE id = 'p0000000-0000-0000-0000-000000000010'::UUID
      AND processing_status = 'uploaded'
      AND width = 1920
      AND height = 1080
  ),
  'Photo row was correctly inserted with uploaded status'
);

--------------------------------------------------------------------------------
-- TEST 3: Detect job was enqueued in jobs table with matching payload
--------------------------------------------------------------------------------
SELECT ok(
  EXISTS(
    SELECT 1 FROM public.jobs
    WHERE event_id = 'e0000000-0000-0000-0000-000000000001'::UUID
      AND type = 'detect'
      AND status = 'queued'
      AND (payload->>'photo_id') = 'p0000000-0000-0000-0000-000000000010'
  ),
  'Detect job was enqueued in jobs table with matching payload'
);

--------------------------------------------------------------------------------
-- TEST 4: Duplicate SHA-256 returns duplicate = true and does not create job
--------------------------------------------------------------------------------
SELECT is(
  (
    SELECT (public.complete_photo_upload(
      'p0000000-0000-0000-0000-000000000011'::UUID,
      'e0000000-0000-0000-0000-000000000001'::UUID,
      'originals/e0000000-0000-0000-0000-000000000001/p0000000-0000-0000-0000-000000000011.jpg',
      '1111111111111111111111111111111111111111111111111111111111111111'
    )->>'duplicate')::BOOLEAN
  ),
  true,
  'Duplicate SHA-256 upload returns duplicate: true'
);

--------------------------------------------------------------------------------
-- TEST 5: Owner can execute complete_upload_batch
--------------------------------------------------------------------------------
SELECT is(
  (
    SELECT (public.complete_upload_batch(
      'e0000000-0000-0000-0000-000000000001'::UUID,
      jsonb_build_array(
        jsonb_build_object(
          'photo_id', 'p0000000-0000-0000-0000-000000000021',
          'storage_path', 'originals/e0000000-0000-0000-0000-000000000001/p0000000-0000-0000-0000-000000000021.jpg',
          'sha256_hash', '2222222222222222222222222222222222222222222222222222222222222222',
          'width', 800,
          'height', 600
        ),
        jsonb_build_object(
          'photo_id', 'p0000000-0000-0000-0000-000000000022',
          'storage_path', 'originals/e0000000-0000-0000-0000-000000000001/p0000000-0000-0000-0000-000000000022.jpg',
          'sha256_hash', '3333333333333333333333333333333333333333333333333333333333333333',
          'width', 800,
          'height', 600
        )
      )
    )->>'inserted_count')::INT
  ),
  2,
  'complete_upload_batch inserts 2 non-duplicate items'
);

--------------------------------------------------------------------------------
-- TEST 6: Non-owner (Guest) cannot complete upload
--------------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated"}';

SELECT throws_ok(
  $$
    SELECT public.complete_photo_upload(
      'p0000000-0000-0000-0000-000000000099'::UUID,
      'e0000000-0000-0000-0000-000000000001'::UUID,
      'originals/e0000000-0000-0000-0000-000000000001/p0000000-0000-0000-0000-000000000099.jpg',
      '9999999999999999999999999999999999999999999999999999999999999999'
    )
  $$,
  'Not authorized: only event owner can record photo uploads',
  'Guest cannot complete photo uploads for events they do not own'
);

--------------------------------------------------------------------------------
-- TEST 7: get_event_photo_stats returns correct aggregated numbers
--------------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';

SELECT ok(
  (
    (public.get_event_photo_stats('e0000000-0000-0000-0000-000000000001'::UUID)->>'total')::INT >= 3
  ),
  'get_event_photo_stats returns total count of photos'
);

--------------------------------------------------------------------------------
-- TEST 8: Guest cannot query get_event_photo_stats
--------------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated"}';

SELECT throws_ok(
  $$
    SELECT public.get_event_photo_stats('e0000000-0000-0000-0000-000000000001'::UUID)
  $$,
  'Not authorized: only event owner can view event photo stats',
  'Guest cannot view event photo stats'
);

SELECT * FROM finish();

ROLLBACK;
