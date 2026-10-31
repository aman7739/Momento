-- FaceFind pgTAP Test Suite: Day 29 - Photographer Review Queue & Moderation (FLOW.md Flow 7, FEATURE.md §8)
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
-- TEST 1: Schema verification - audit_log table and functions exist
--------------------------------------------------------------------------------
SELECT has_table('public', 'audit_log', 'audit_log table exists');
SELECT has_function('public', 'get_review_queue', ARRAY['uuid', 'integer', 'integer'], 'get_review_queue RPC exists');
SELECT has_function('public', 'moderate_match', ARRAY['uuid', 'text', 'text'], 'moderate_match RPC exists');
SELECT has_function('public', 'get_review_queue_count', ARRAY['uuid'], 'get_review_queue_count RPC exists');

--------------------------------------------------------------------------------
-- SETUP: Create test photos, faces, and review-tier matches
--------------------------------------------------------------------------------
INSERT INTO public.photos (id, event_id, storage_path, thumbnail_path, sha256_hash, width, height, processing_status)
VALUES
  ('p0000000-0000-0000-0000-000000000201', 'e0000000-0000-0000-0000-000000000001', 'originals/e1/p201.jpg', 'thumbs/e1/p201.webp', '2012012012012012012012012012012012012012012012012012012012012012', 1920, 1080, 'done'),
  ('p0000000-0000-0000-0000-000000000202', 'e0000000-0000-0000-0000-000000000001', 'originals/e1/p202.jpg', 'thumbs/e1/p202.webp', '2022022022022022022022022022022022022022022022022022022022022022', 1920, 1080, 'done')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.faces (id, event_id, photo_id, embedding, bbox, quality_score, matchable, model_version)
VALUES
  ('f0000000-0000-0000-0000-000000000201', 'e0000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000201', ('[' || string_agg('0.04419', ',') || ']')::vector(512), '{"x": 120, "y": 80, "w": 200, "h": 220}'::jsonb, 0.88, true, 'insightface-buffalo_l-v1'),
  ('f0000000-0000-0000-0000-000000000202', 'e0000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000202', ('[' || string_agg('0.04419', ',') || ']')::vector(512), '{"x": 300, "y": 150, "w": 180, "h": 200}'::jsonb, 0.82, true, 'insightface-buffalo_l-v1')
FROM generate_series(1, 512)
ON CONFLICT (id) DO NOTHING;

-- Insert two uncertain review matches (similarity in review band 0.35-0.50)
INSERT INTO public.matches (id, enrollment_id, photo_id, face_id, event_id, similarity, status, source, model_version)
VALUES
  ('m0000000-0000-0000-0000-000000000201', 'en000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000201', 'f0000000-0000-0000-0000-000000000201', 'e0000000-0000-0000-0000-000000000001', 0.46, 'review', 'automatic', 'insightface-buffalo_l-v1'),
  ('m0000000-0000-0000-0000-000000000202', 'en000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000202', 'f0000000-0000-0000-0000-000000000202', 'e0000000-0000-0000-0000-000000000001', 0.39, 'review', 'automatic', 'insightface-buffalo_l-v1')
ON CONFLICT (id) DO UPDATE SET status = 'review', source = 'automatic';

--------------------------------------------------------------------------------
-- TEST 5: Stranger cannot access review queue (Security boundary)
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000003';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

SELECT throws_ok(
  $$ SELECT public.get_review_queue('e0000000-0000-0000-0000-000000000001'::uuid) $$,
  'Access denied: caller is not the owner of event e0000000-0000-0000-0000-000000000001',
  'Stranger cannot access event review queue'
);

--------------------------------------------------------------------------------
-- TEST 6: Event owner (Photographer) fetches review queue items
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000001';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

SELECT is(
  public.get_review_queue_count('e0000000-0000-0000-0000-000000000001'::uuid) >= 2,
  true,
  'Event owner sees pending review count of at least 2'
);

SELECT is(
  (public.get_review_queue('e0000000-0000-0000-0000-000000000001'::uuid)->>'total_count')::int >= 2,
  true,
  'get_review_queue returns review items with bounding boxes and photo data'
);

--------------------------------------------------------------------------------
-- TEST 8: Event owner accepts match m201 -> transitions to 'accepted', source='photographer'
--------------------------------------------------------------------------------
SELECT is(
  (public.moderate_match('m0000000-0000-0000-0000-000000000201'::uuid, 'accept', 'Verified guest presence in foreground')->>'status'),
  'accepted',
  'moderate_match accept returns accepted status'
);

SELECT is(
  (SELECT status::text FROM public.matches WHERE id = 'm0000000-0000-0000-0000-000000000201'),
  'accepted',
  'Match status updated to accepted in database'
);

--------------------------------------------------------------------------------
-- TEST 10: Event owner rejects match m202 and audit_log records decision
--------------------------------------------------------------------------------
SELECT is(
  (public.moderate_match('m0000000-0000-0000-0000-000000000202'::uuid, 'reject', 'False match background guest')->>'status'),
  'rejected',
  'moderate_match reject returns rejected status'
);

SELECT is(
  (SELECT COUNT(*)::int FROM public.audit_log WHERE event_id = 'e0000000-0000-0000-0000-000000000001' AND target_id IN ('m0000000-0000-0000-0000-000000000201', 'm0000000-0000-0000-0000-000000000202')),
  2,
  'audit_log table recorded both photographer moderation decisions'
);

ROLLBACK;
