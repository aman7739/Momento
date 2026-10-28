-- FaceFind pgTAP Test Suite: Row Level Security & Access Control
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(9);

-- Setup test fixtures
-- User A (Photographer): a0000000-0000-0000-0000-000000000001
-- User B (Guest):        b0000000-0000-0000-0000-000000000002
-- User C (Other Guest):  c0000000-0000-0000-0000-000000000003

INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
VALUES 
  ('c0000000-0000-0000-0000-000000000003', 'other@facefind.test', 'encrypted', now(), '{"display_name":"Other User","role":"guest"}')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, display_name, role)
VALUES ('c0000000-0000-0000-0000-000000000003', 'Other User', 'guest')
ON CONFLICT (id) DO NOTHING;

-- Test Event created by User A
DO $$
DECLARE
  v_hash TEXT := encode(digest('TESTCODE', 'sha256'), 'hex');
BEGIN
  INSERT INTO public.events (id, owner_id, name, join_code_hash, status)
  VALUES ('e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Test Wedding Event', v_hash, 'active')
  ON CONFLICT (id) DO NOTHING;
END $$;

--------------------------------------------------------------------------------
-- TEST 1: Verify RLS is enabled on all critical tables (C-SEC-03)
--------------------------------------------------------------------------------
SELECT ok(
  (SELECT rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename = 'events') AND
  (SELECT rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename = 'event_members') AND
  (SELECT rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename = 'profiles') AND
  (SELECT rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename = 'consents') AND
  (SELECT rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename = 'join_attempts'),
  'RLS is enabled on profiles, events, event_members, consents, and join_attempts'
);

--------------------------------------------------------------------------------
-- TEST 2: Anonymous user cannot read events table
--------------------------------------------------------------------------------
SET LOCAL ROLE anon;
SET LOCAL "request.jwt.claims" = '{}';

SELECT is(
  (SELECT count(*)::int FROM public.events),
  0,
  'Anon role cannot read any rows from events table'
);

--------------------------------------------------------------------------------
-- TEST 3: User B (Guest) cannot read User A event before approval
--------------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub": "b0000000-0000-0000-0000-000000000002", "role": "authenticated"}';

SELECT is(
  (SELECT count(*)::int FROM public.events WHERE id = 'e0000000-0000-0000-0000-000000000001'),
  0,
  'User B cannot read User A event before membership approval'
);

--------------------------------------------------------------------------------
-- TEST 4: User A (Photographer/Owner) can read their own event
--------------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';

SELECT is(
  (SELECT count(*)::int FROM public.events WHERE id = 'e0000000-0000-0000-0000-000000000001'),
  1,
  'User A can read their own created event'
);

--------------------------------------------------------------------------------
-- TEST 5: User B requests to join via join_event RPC -> status is pending
--------------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub": "b0000000-0000-0000-0000-000000000002", "role": "authenticated"}';

DO $$
BEGIN
  PERFORM public.join_event('TESTCODE');
END $$;

SELECT is(
  (SELECT status FROM public.event_members 
   WHERE event_id = 'e0000000-0000-0000-0000-000000000001' 
     AND user_id = 'b0000000-0000-0000-0000-000000000002'),
  'pending'::member_status,
  'User B joining creates a membership with pending status'
);

--------------------------------------------------------------------------------
-- TEST 6: User B cannot approve their own membership
--------------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub": "b0000000-0000-0000-0000-000000000002", "role": "authenticated"}';

SELECT throws_ok(
  format(
    'SELECT public.approve_member(%L::uuid)',
    (SELECT id FROM public.event_members WHERE user_id = 'b0000000-0000-0000-0000-000000000002' LIMIT 1)
  ),
  'Only the event photographer can approve members',
  'User B is blocked from approving their own membership'
);

--------------------------------------------------------------------------------
-- TEST 7: User A (Owner) can approve User B membership
--------------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}';

DO $$
DECLARE
  v_mid UUID;
BEGIN
  SELECT id INTO v_mid FROM public.event_members 
  WHERE user_id = 'b0000000-0000-0000-0000-000000000002' 
    AND event_id = 'e0000000-0000-0000-0000-000000000001';
  PERFORM public.approve_member(v_mid);
END $$;

SELECT is(
  (SELECT status FROM public.event_members 
   WHERE event_id = 'e0000000-0000-0000-0000-000000000001' 
     AND user_id = 'b0000000-0000-0000-0000-000000000002'),
  'active'::member_status,
  'User A approved User B membership to active'
);

--------------------------------------------------------------------------------
-- TEST 8: User B can read event once status is active
--------------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub": "b0000000-0000-0000-0000-000000000002", "role": "authenticated"}';

SELECT is(
  (SELECT count(*)::int FROM public.events WHERE id = 'e0000000-0000-0000-0000-000000000001'),
  1,
  'User B can read event once membership status is active'
);

--------------------------------------------------------------------------------
-- TEST 9: User C (stranger) cannot see User B membership row in event
--------------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub": "c0000000-0000-0000-0000-000000000003", "role": "authenticated"}';

SELECT is(
  (SELECT count(*)::int FROM public.event_members WHERE event_id = 'e0000000-0000-0000-0000-000000000001'),
  0,
  'User C cannot see any members of an event they do not belong to'
);

SELECT * FROM finish();
ROLLBACK;
