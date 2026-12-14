-- FaceFind pgTAP Test Suite: Photos & Jobs Tables + get_signed_upload_urls RPC
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(10);

-- Fixtures:
-- User A (Photographer): a0000000-0000-0000-0000-000000000001
-- User B (Guest):        b0000000-0000-0000-0000-000000000002
-- Event 1:               e0000000-0000-0000-0000-000000000001 (Owned by A)
-- Event 2:               e0000000-0000-0000-0000-000000000002 (Owned by A)

INSERT INTO public.events (id, owner_id, name, join_code_hash, status)
VALUES 
  ('e0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Test Birthday Event', 'HASH2', 'active')
ON CONFLICT (id) DO NOTHING;

--------------------------------------------------------------------------------
-- TEST 1: RLS is enabled on photos and jobs tables
--------------------------------------------------------------------------------
SELECT ok(
  (SELECT rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename = 'photos') AND
  (SELECT rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename = 'jobs'),
  'RLS is enabled on photos and jobs tables'
);

--------------------------------------------------------------------------------
-- TEST 2: Unique deduplication constraint exists on (event_id, sha256_hash)
--------------------------------------------------------------------------------
SELECT col_is_unique(
  'public', 'photos', ARRAY['event_id', 'sha256_hash'],
  'photos table has unique constraint on (event_id, sha256_hash)'
);

--------------------------------------------------------------------------------
-- TEST 3: User A (Owner) can insert a photo
--------------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';

INSERT INTO public.photos (id, event_id, storage_path, sha256_hash, processing_status)
VALUES (
  'p0000000-0000-0000-0000-000000000001',
  'e0000000-0000-0000-0000-000000000001',
  'originals/e0000000-0000-0000-0000-000000000001/p0000000-0000-0000-0000-000000000001.jpg',
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  'uploaded'
);

SELECT is(
  (SELECT count(*)::int FROM public.photos WHERE id = 'p0000000-0000-0000-0000-000000000001'),
  1,
  'Event owner can insert a photo row into photos table'
);

--------------------------------------------------------------------------------
-- TEST 4: Deduplication blocks duplicate sha256_hash on same event
--------------------------------------------------------------------------------
SELECT throws_ok(
  $$
    INSERT INTO public.photos (id, event_id, storage_path, sha256_hash, processing_status)
    VALUES (
      'p0000000-0000-0000-0000-000000000002',
      'e0000000-0000-0000-0000-000000000001',
      'originals/e0000000-0000-0000-0000-000000000001/p0000000-0000-0000-0000-000000000002.jpg',
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      'uploaded'
    )
  $$,
  '23505', -- unique_violation SQLSTATE
  NULL,
  'Duplicate photo hash in the same event is rejected by unique constraint'
);

--------------------------------------------------------------------------------
-- TEST 5: Same sha256_hash in a different event succeeds (per-event dedup)
--------------------------------------------------------------------------------
INSERT INTO public.photos (id, event_id, storage_path, sha256_hash, processing_status)
VALUES (
  'p0000000-0000-0000-0000-000000000003',
  'e0000000-0000-0000-0000-000000000002',
  'originals/e0000000-0000-0000-0000-000000000002/p0000000-0000-0000-0000-000000000003.jpg',
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  'uploaded'
);

SELECT is(
  (SELECT count(*)::int FROM public.photos WHERE id = 'p0000000-0000-0000-0000-000000000003'),
  1,
  'Identical photo hash in a different event succeeds'
);

--------------------------------------------------------------------------------
-- TEST 6: User B (Guest) is blocked by RLS from reading photos table directly
--------------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated"}';

SELECT is(
  (SELECT count(*)::int FROM public.photos WHERE event_id = 'e0000000-0000-0000-0000-000000000001'),
  0,
  'Guest cannot see photos table rows directly (C-SEC-04)'
);

--------------------------------------------------------------------------------
-- TEST 7: User B (Guest) is blocked from calling get_signed_upload_urls
--------------------------------------------------------------------------------
SELECT throws_ok(
  $$
    SELECT * FROM public.get_signed_upload_urls(
      'e0000000-0000-0000-0000-000000000001'::uuid,
      ARRAY['photo1.jpg']
    )
  $$,
  'Not authorized: only event owner can request upload URLs',
  'Non-owner guest is rejected when requesting upload URLs'
);

--------------------------------------------------------------------------------
-- TEST 8: User A (Owner) successfully generates signed upload URLs
--------------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated"}';

SELECT is(
  (
    SELECT count(*)::int FROM public.get_signed_upload_urls(
      'e0000000-0000-0000-0000-000000000001'::uuid,
      ARRAY['ceremony.jpg', 'reception.png', 'toast.webp']
    )
  ),
  3,
  'Event owner generates 3 signed upload URLs for 3 valid files'
);

--------------------------------------------------------------------------------
-- TEST 9: get_signed_upload_urls output contains expected paths and signed URLs
--------------------------------------------------------------------------------
SELECT ok(
  (
    SELECT signed_url LIKE '/storage/v1/object/upload/sign/originals/e0000000-0000-0000-0000-000000000001/%?token=%'
    FROM public.get_signed_upload_urls(
      'e0000000-0000-0000-0000-000000000001'::uuid,
      ARRAY['sample.jpg']
    )
    LIMIT 1
  ),
  'Generated signed_url matches expected Supabase storage signed upload format'
);

--------------------------------------------------------------------------------
-- TEST 10: get_signed_upload_urls rejects unsupported extensions (e.g. .exe, .pdf)
--------------------------------------------------------------------------------
SELECT throws_ok(
  $$
    SELECT * FROM public.get_signed_upload_urls(
      'e0000000-0000-0000-0000-000000000001'::uuid,
      ARRAY['malicious.exe']
    )
  $$,
  'Unsupported file extension for "malicious.exe": allowed extensions are jpg, jpeg, png, webp, heic, heif, cr2, cr3, nef, arw, dng, raf, orf, rw2, pef, srw',
  'Rejects unsupported file extension'
);

SELECT * FROM finish();
ROLLBACK;
