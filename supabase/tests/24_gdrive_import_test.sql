-- pgTAP Test: 24_gdrive_import_test.sql
-- Description: Google Drive folder import schema, RLS isolation, SSRF validation,
-- dual deduplication (external_file_id + sha256_hash), job heartbeat reclamation,
-- server-only external_file_id isolation, and event purge cleanup.

BEGIN;
SELECT plan(17);

CREATE EXTENSION IF NOT EXISTS pgtap;

-- 1. Fixtures
INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
VALUES
  ('d0000000-0000-0000-0000-000000000001', 'owner_drive@facefind.test', 'crypt', now(), '{"role":"photographer"}'),
  ('d0000000-0000-0000-0000-000000000002', 'guest_matched@facefind.test', 'crypt', now(), '{"role":"guest"}'),
  ('d0000000-0000-0000-0000-000000000003', 'guest_unmatched@facefind.test', 'crypt', now(), '{"role":"guest"}')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, display_name, role)
VALUES
  ('d0000000-0000-0000-0000-000000000001', 'Drive Owner', 'photographer'),
  ('d0000000-0000-0000-0000-000000000002', 'Matched Guest', 'guest'),
  ('d0000000-0000-0000-0000-000000000003', 'Unmatched Guest', 'guest')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.events (id, owner_id, name, join_code_hash, status)
VALUES (
  'e1000000-0000-0000-0000-000000000001',
  'd0000000-0000-0000-0000-000000000001',
  'Drive Test Gala',
  repeat('a', 64),
  'active'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.event_members (event_id, user_id, status)
VALUES
  ('e1000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'active'),
  ('e1000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000003', 'active')
ON CONFLICT (event_id, user_id) DO NOTHING;

INSERT INTO public.consents (user_id, event_id, notice_version, consented_at)
VALUES
  ('d0000000-0000-0000-0000-000000000002', 'e1000000-0000-0000-0000-000000000001', '1.0', now()),
  ('d0000000-0000-0000-0000-000000000003', 'e1000000-0000-0000-0000-000000000001', '1.0', now())
ON CONFLICT (user_id, event_id) DO NOTHING;

INSERT INTO public.enrollments (id, user_id, event_id, status)
VALUES
  ('en100000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000002', 'e1000000-0000-0000-0000-000000000001', 'complete'),
  ('en100000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000003', 'e1000000-0000-0000-0000-000000000001', 'complete')
ON CONFLICT (id) DO NOTHING;

-- Test 1: RLS is enabled on public.drive_imports
SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.drive_imports'::regclass),
  'RLS is enabled on public.drive_imports'
);

-- Test 2: Non-owner cannot enqueue drive import
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"d0000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
SELECT throws_ok(
  $$ SELECT public.enqueue_drive_import('e1000000-0000-0000-0000-000000000001', 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz', false); $$,
  'Not authorized: only event owner can import photos from Google Drive',
  'Non-owner is blocked from calling enqueue_drive_import'
);

-- Test 3: Owner cannot enqueue non-Drive SSRF URL
SELECT set_config('request.jwt.claims', '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
SELECT throws_ok(
  $$ SELECT public.enqueue_drive_import('e1000000-0000-0000-0000-000000000001', 'https://169.254.169.254/latest/meta-data/', false); $$,
  'Invalid URL: only https://drive.google.com/ folder links are supported',
  'enqueue_drive_import rejects non-Google-Drive URLs'
);

-- Test 4: Owner successfully enqueues valid Drive folder link with default include_subfolders=false
SELECT is(
  (public.enqueue_drive_import('e1000000-0000-0000-0000-000000000001', 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz?usp=sharing', false)->>'folder_id'),
  '1AbCdEfGhIjKlMnOpQrStUvWxYz',
  'enqueue_drive_import extracts valid Google Drive folder ID and enqueues job'
);

-- Test 5: Duplicate concurrent import for same folder is rejected
SELECT throws_ok(
  $$ SELECT public.enqueue_drive_import('e1000000-0000-0000-0000-000000000001', 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz', false); $$,
  'An import for this Google Drive folder is already queued or running',
  'Duplicate concurrent import of the same folder is blocked'
);

-- Test 6: Guest cannot read drive_imports rows via RLS
SELECT set_config('request.jwt.claims', '{"sub":"d0000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
SELECT is(
  (SELECT count(*)::int FROM public.drive_imports WHERE event_id = 'e1000000-0000-0000-0000-000000000001'),
  0,
  'Guests cannot select rows from public.drive_imports'
);

-- Test 7: Owner can read drive_imports row
SELECT set_config('request.jwt.claims', '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
SELECT is(
  (SELECT count(*)::int FROM public.drive_imports WHERE event_id = 'e1000000-0000-0000-0000-000000000001'),
  1,
  'Event owner can read their own drive_imports rows'
);

-- Switch to service_role for worker RPC checks
RESET ROLE;
SET LOCAL ROLE service_role;

-- Test 8: register_drive_photo inserts Drive photo and sets source_type='gdrive'
SELECT is(
  (public.register_drive_photo(
    'e1000000-0000-0000-0000-000000000001',
    'drive_file_1234567890',
    'IMG_4021.JPG',
    'image/jpeg',
    repeat('b', 64),
    4000,
    3000
  )->>'duplicate')::boolean,
  false,
  'register_drive_photo inserts new Drive-backed photo'
);

-- Test 9: Dual deduplication catches same external_file_id
SELECT is(
  (public.register_drive_photo(
    'e1000000-0000-0000-0000-000000000001',
    'drive_file_1234567890',
    'IMG_4021.JPG',
    'image/jpeg',
    repeat('c', 64),
    4000,
    3000
  )->>'duplicate')::boolean,
  true,
  'register_drive_photo deduplicates by external_file_id'
);

-- Test 10: Dual deduplication catches same sha256_hash under different external_file_id
SELECT is(
  (public.register_drive_photo(
    'e1000000-0000-0000-0000-000000000001',
    'drive_file_9999999999',
    'IMG_4021_COPY.JPG',
    'image/jpeg',
    repeat('b', 64),
    4000,
    3000
  )->>'duplicate')::boolean,
  true,
  'register_drive_photo deduplicates by authoritative byte sha256_hash'
);

-- Link a face and auto-match for Matched Guest
INSERT INTO public.faces (id, event_id, photo_id, embedding, bbox, quality_score, matchable, model_version)
SELECT
  'f1000000-0000-0000-0000-000000000001',
  'e1000000-0000-0000-0000-000000000001',
  p.id,
  (SELECT array_agg(0.044::real)::vector FROM generate_series(1, 512)),
  '{"x":10,"y":10,"w":100,"h":100}',
  0.95,
  true,
  'insightface-buffalo_l-v1'
FROM public.photos p
WHERE p.event_id = 'e1000000-0000-0000-0000-000000000001'
  AND p.external_file_id = 'drive_file_1234567890';

INSERT INTO public.matches (enrollment_id, photo_id, face_id, event_id, similarity, status, source, model_version)
SELECT
  'en100000-0000-0000-0000-000000000002',
  p.id,
  'f1000000-0000-0000-0000-000000000001',
  'e1000000-0000-0000-0000-000000000001',
  0.88,
  'auto',
  'automatic',
  'insightface-buffalo_l-v1'
FROM public.photos p
WHERE p.event_id = 'e1000000-0000-0000-0000-000000000001'
  AND p.external_file_id = 'drive_file_1234567890';

-- Test 11: get_photo_download_access allows matched guest WITHOUT leaking external_file_id
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"d0000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
SELECT is(
  (
    SELECT (res->>'allowed')::boolean AND NOT (res ? 'external_file_id')
    FROM (
      SELECT public.get_photo_download_access(p.id) AS res
      FROM public.photos p
      WHERE p.event_id = 'e1000000-0000-0000-0000-000000000001'
      LIMIT 1
    ) sub
  ),
  true,
  'get_photo_download_access grants matched guest access while never exposing external_file_id'
);

-- Test 12: get_photo_download_access blocks unmatched guest
SELECT set_config('request.jwt.claims', '{"sub":"d0000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
SELECT is(
  (
    SELECT (public.get_photo_download_access(p.id)->>'allowed')::boolean
    FROM public.photos p
    WHERE p.event_id = 'e1000000-0000-0000-0000-000000000001'
    LIMIT 1
  ),
  false,
  'get_photo_download_access denies unmatched guest'
);

-- Test 13: get_my_photos omits external_file_id for matched guest while returning source_type
SELECT set_config('request.jwt.claims', '{"sub":"d0000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
SELECT is(
  (
    SELECT (item->>'source_type' = 'gdrive') AND NOT (item ? 'external_file_id')
    FROM (
      SELECT (public.get_my_photos('e1000000-0000-0000-0000-000000000001', NULL, 20)->'photos'->0) AS item
    ) sub
  ),
  true,
  'get_my_photos returns source_type=gdrive and never exposes external_file_id'
);

-- Test 14: touch_job_heartbeat prevents active long-running import from stale reclamation
RESET ROLE;
SET LOCAL ROLE service_role;
UPDATE public.jobs
SET status = 'running',
    started_at = now() - interval '25 minutes',
    heartbeat_at = now()
WHERE event_id = 'e1000000-0000-0000-0000-000000000001'
  AND type = 'import_drive';

SELECT is(
  public.reclaim_stale_jobs(10),
  0,
  'reclaim_stale_jobs does not reclaim running job with fresh heartbeat_at'
);

-- Test 15: register_drive_photo accepts iPhone HEIC and Camera RAW MIME types
SELECT is(
  (
    (public.register_drive_photo(
      'e1000000-0000-0000-0000-000000000001',
      'drive_heic_1234567890',
      'IMG_5012.HEIC',
      'image/heic',
      repeat('d', 64),
      4032,
      3024
    )->>'duplicate')::boolean = false
    AND
    (public.register_drive_photo(
      'e1000000-0000-0000-0000-000000000001',
      'drive_raw_1234567890',
      'DSC_0421.CR2',
      'image/x-canon-cr2',
      repeat('e', 64),
      6000,
      4000
    )->>'duplicate')::boolean = false
  ),
  true,
  'register_drive_photo accepts iPhone HEIC and Camera RAW MIME types'
);

-- Test 16: register_drive_photo still rejects non-photo document MIME types
SELECT throws_ok(
  $$ SELECT public.register_drive_photo('e1000000-0000-0000-0000-000000000001', 'drive_pdf_1', 'brochure.pdf', 'application/pdf', repeat('f', 64)); $$,
  'Unsupported Drive image MIME type: application/pdf',
  'register_drive_photo rejects non-image MIME types like application/pdf'
);

-- Test 17: purge_event_data cleans up drive_imports along with photos/faces/matches
SELECT is(
  (public.purge_event_data('e1000000-0000-0000-0000-000000000001')->>'deleted_drive_imports')::int,
  1,
  'purge_event_data deletes drive_imports records on event expiry/archive'
);

SELECT * FROM finish();
ROLLBACK;
