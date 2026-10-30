-- FaceFind pgTAP Test Suite: Day 26 - Guest Inquiries & Feedback Pipeline (FEATURE.md §7)
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(7);

-- Fixtures:
-- User 1 (Photographer): u0000000-0000-0000-0000-000000000001
-- User 2 (Guest):        u0000000-0000-0000-0000-000000000002
-- User 3 (Non-member):   u0000000-0000-0000-0000-000000000003
-- Event:                 e0000000-0000-0000-0000-000000000001

--------------------------------------------------------------------------------
-- TEST 1: Table and Function exist
--------------------------------------------------------------------------------
SELECT has_table('public', 'guest_inquiries', 'guest_inquiries table exists');
SELECT has_function('public', 'submit_guest_inquiry', ARRAY['uuid', 'text', 'text'], 'submit_guest_inquiry function exists');

--------------------------------------------------------------------------------
-- TEST 3: Ensure User 2 is an approved event member
--------------------------------------------------------------------------------
INSERT INTO public.event_members (event_id, user_id, status)
VALUES ('e0000000-0000-0000-0000-000000000001', 'u0000000-0000-0000-0000-000000000002', 'active')
ON CONFLICT (event_id, user_id) DO UPDATE SET status = 'active';

--------------------------------------------------------------------------------
-- TEST 4: Guest member can submit missing photo inquiry via RPC
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000002';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

SELECT lives_ok(
  $$ SELECT public.submit_guest_inquiry('e0000000-0000-0000-0000-000000000001'::uuid, 'missing_photo', 'Looking for stage photo'); $$,
  'submit_guest_inquiry executes successfully for active event member'
);

SELECT is(
  COUNT(*)::int,
  1,
  'Guest inquiry successfully saved in database'
) FROM public.guest_inquiries
WHERE event_id = 'e0000000-0000-0000-0000-000000000001'
  AND user_id = 'u0000000-0000-0000-0000-000000000002';

--------------------------------------------------------------------------------
-- TEST 6: Non-member guest cannot submit inquiry for this event
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000003';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

SELECT throws_ok(
  $$ SELECT public.submit_guest_inquiry('e0000000-0000-0000-0000-000000000001'::uuid, 'missing_photo', 'I was never invited'); $$,
  'User u0000000-0000-0000-0000-000000000003 is not a member of event e0000000-0000-0000-0000-000000000001',
  'Non-member submission blocked by membership verification'
);

--------------------------------------------------------------------------------
-- TEST 7: Event Owner (Photographer) can view all inquiries for their event
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000001';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

SELECT cmp_ok(
  (SELECT COUNT(*)::int FROM public.guest_inquiries WHERE event_id = 'e0000000-0000-0000-0000-000000000001'),
  '>=',
  1,
  'Photographer can view guest inquiries for their event via RLS'
);

SELECT * FROM finish();
ROLLBACK;
