-- FaceFind pgTAP Test Suite: Day 31 - Event Lifecycle Management & Automated Background Cleanup
-- (FLOW.md Flow 9, FEATURE.md §2 & §9, DATA.md §2.4 & §5, C-PRIV-03)
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(12);

-- Fixtures:
-- User 1 (Photographer / Owner): u0000000-0000-0000-0000-000000000001
-- User 2 (Guest):                u0000000-0000-0000-0000-000000000002
-- User 3 (Stranger):             u0000000-0000-0000-0000-000000000003
-- Event 1:                       e0000000-0000-0000-0000-000000000001
-- Event Lifecycle Test:          e0000000-0000-0000-0000-000000000099
-- Expired Event Test:            e0000000-0000-0000-0000-000000000098

--------------------------------------------------------------------------------
-- TEST 1: Functions exist
--------------------------------------------------------------------------------
SELECT has_function('public', 'close_event', ARRAY['uuid'], 'close_event RPC exists');
SELECT has_function('public', 'reopen_event', ARRAY['uuid'], 'reopen_event RPC exists');
SELECT has_function('public', 'archive_event', ARRAY['uuid'], 'archive_event RPC exists');
SELECT has_function('public', 'purge_event_data', ARRAY['uuid'], 'purge_event_data RPC exists');
SELECT has_function('public', 'check_and_enqueue_expired_events', ARRAY[]::text[], 'check_and_enqueue_expired_events RPC exists');

--------------------------------------------------------------------------------
-- SETUP: Create dedicated test events
--------------------------------------------------------------------------------
INSERT INTO public.events (id, owner_id, name, event_date, status, expires_at)
VALUES
  ('e0000000-0000-0000-0000-000000000099', 'u0000000-0000-0000-0000-000000000001', 'Lifecycle Test Event', '2026-11-01', 'active', now() + interval '30 days'),
  ('e0000000-0000-0000-0000-000000000098', 'u0000000-0000-0000-0000-000000000001', 'Expired Test Event', '2026-09-01', 'active', now() - interval '1 day')
ON CONFLICT (id) DO UPDATE SET status = 'active';

-- Seed photo and face for lifecycle test event
INSERT INTO public.photos (id, event_id, storage_path, sha256_hash, processing_status)
VALUES
  ('p0000000-0000-0000-0000-000000000099', 'e0000000-0000-0000-0000-000000000099', 'originals/e0000000-0000-0000-0000-000000000099/p99.jpg', 'hash99', 'done')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.faces (id, photo_id, event_id, bbox, embedding, quality_score)
VALUES
  ('f0000000-0000-0000-0000-000000000099', 'p0000000-0000-0000-0000-000000000099', 'e0000000-0000-0000-0000-000000000099', '{"x": 10, "y": 10, "w": 50, "h": 50}', ('[' || string_agg('0.04419', ',') || ']')::vector(512), 0.95)
FROM generate_series(1, 512)
ON CONFLICT (id) DO NOTHING;

--------------------------------------------------------------------------------
-- TEST 2: Stranger cannot close an event
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000003';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

SELECT throws_ok(
  $$ SELECT public.close_event('e0000000-0000-0000-0000-000000000099'::uuid) $$,
  'Access denied: caller is not the owner of event e0000000-0000-0000-0000-000000000099',
  'Stranger cannot close event'
);

--------------------------------------------------------------------------------
-- TEST 3: Owner closes event successfully & audit log is written
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000001';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

SELECT is(
  (public.close_event('e0000000-0000-0000-0000-000000000099'::uuid)->>'status')::text,
  'closed',
  'Owner close_event transitions status to closed'
);

SELECT is(
  (SELECT status::text FROM public.events WHERE id = 'e0000000-0000-0000-0000-000000000099'),
  'closed',
  'Event status in table is closed'
);

SELECT is(
  (SELECT count(*)::int FROM public.audit_log WHERE event_id = 'e0000000-0000-0000-0000-000000000099' AND action = 'event_closed'),
  1,
  'Audit log entry event_closed recorded'
);

--------------------------------------------------------------------------------
-- TEST 4: Owner reopens closed event
--------------------------------------------------------------------------------
SELECT is(
  (public.reopen_event('e0000000-0000-0000-0000-000000000099'::uuid)->>'status')::text,
  'active',
  'Owner reopen_event transitions status back to active'
);

--------------------------------------------------------------------------------
-- TEST 5: Owner archives event & enqueues cleanup job
--------------------------------------------------------------------------------
SELECT is(
  (public.archive_event('e0000000-0000-0000-0000-000000000099'::uuid)->>'status')::text,
  'archived',
  'Owner archive_event transitions status to archived'
);

SELECT is(
  (SELECT count(*)::int FROM public.jobs WHERE event_id = 'e0000000-0000-0000-0000-000000000099' AND type = 'cleanup' AND status = 'queued'),
  1,
  'Worker cleanup job queued upon event archiving'
);

--------------------------------------------------------------------------------
-- TEST 6: purge_event_data cascades deletions of photos, faces, matches
--------------------------------------------------------------------------------
SELECT is(
  (public.purge_event_data('e0000000-0000-0000-0000-000000000099'::uuid)->>'deleted_photos')::int,
  1,
  'purge_event_data deleted 1 photo'
);

SELECT is(
  (SELECT count(*)::int FROM public.photos WHERE event_id = 'e0000000-0000-0000-0000-000000000099'),
  0,
  'Zero residual photos in database for purged event'
);

--------------------------------------------------------------------------------
-- TEST 7: check_and_enqueue_expired_events automatically discovers expired event
--------------------------------------------------------------------------------
SELECT is(
  (public.check_and_enqueue_expired_events()->>'archived_events_count')::int >= 1,
  true,
  'check_and_enqueue_expired_events finds and archives expired event'
);

SELECT is(
  (SELECT status::text FROM public.events WHERE id = 'e0000000-0000-0000-0000-000000000098'),
  'archived',
  'Expired event status updated to archived by background scanner'
);

SELECT * FROM finish();

ROLLBACK;
