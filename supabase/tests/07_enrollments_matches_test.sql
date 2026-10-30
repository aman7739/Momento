-- FaceFind pgTAP Test Suite: Day 22 - Enrollments, Matches & DPDP Consent Pipeline
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(8);

-- Fixtures:
-- Photographer: u0000000-0000-0000-0000-000000000001
-- Guest:        u0000000-0000-0000-0000-000000000002
-- Event:        e0000000-0000-0000-0000-000000000001

--------------------------------------------------------------------------------
-- TEST 1: Schema verification for enrollments, enrollment_embeddings, matches
--------------------------------------------------------------------------------
SELECT has_table('public', 'enrollments', 'enrollments table exists');
SELECT has_table('public', 'enrollment_embeddings', 'enrollment_embeddings table exists');
SELECT has_table('public', 'matches', 'matches table exists');

--------------------------------------------------------------------------------
-- TEST 2: RLS enabled on enrollments and matches
--------------------------------------------------------------------------------
SELECT results_eq(
  $$
    SELECT relrowsecurity
    FROM pg_class
    WHERE relname = 'enrollments' AND relnamespace = 'public'::regnamespace
  $$,
  $$ VALUES (true) $$,
  'RLS is enabled on enrollments table'
);

--------------------------------------------------------------------------------
-- TEST 3: Calling record_consent_and_enroll without authentication raises error
--------------------------------------------------------------------------------
SELECT throws_ok(
  $$
    SELECT public.record_consent_and_enroll(
      'e0000000-0000-0000-0000-000000000001'::UUID,
      '1.0',
      ARRAY['s1.jpg', 's2.jpg', 's3.jpg']
    )
  $$,
  'Not authenticated',
  'record_consent_and_enroll strictly requires authenticated caller'
);

--------------------------------------------------------------------------------
-- TEST 4: Non-member guest is rejected from enrolling
--------------------------------------------------------------------------------
-- Switch context to Guest (u0000000-0000-0000-0000-000000000002)
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000002';

SELECT throws_ok(
  $$
    SELECT public.record_consent_and_enroll(
      'e0000000-0000-0000-0000-000000000099'::UUID, -- non-existent / non-joined event
      '1.0',
      ARRAY['s1.jpg', 's2.jpg', 's3.jpg']
    )
  $$,
  'You are not a member of this event. Join the event first.',
  'Guest cannot enroll in an event they have not joined'
);

--------------------------------------------------------------------------------
-- TEST 5: Active member guest can enroll with 3 to 7 selfies
--------------------------------------------------------------------------------
-- Set membership to active for test event
RESET ROLE;
INSERT INTO public.event_members (event_id, user_id, status)
VALUES (
  'e0000000-0000-0000-0000-000000000001',
  'u0000000-0000-0000-0000-000000000002',
  'active'
)
ON CONFLICT (event_id, user_id) DO UPDATE SET status = 'active';

-- Switch to guest
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000002';

-- Rejects fewer than 3 selfies (C-PERF-02)
SELECT throws_ok(
  $$
    SELECT public.record_consent_and_enroll(
      'e0000000-0000-0000-0000-000000000001'::UUID,
      '1.0',
      ARRAY['s1.jpg', 's2.jpg']
    )
  $$,
  'Enrollment requires between 3 and 7 selfies (received: 2)',
  'record_consent_and_enroll enforces minimum 3 selfies per C-PERF-02'
);

--------------------------------------------------------------------------------
-- TEST 6: Successful enrollment creates consent record (C-PRIV-01 & C-PRIV-04)
--------------------------------------------------------------------------------
SELECT lives_ok(
  $$
    SELECT public.record_consent_and_enroll(
      'e0000000-0000-0000-0000-000000000001'::UUID,
      '1.0',
      ARRAY[
        'selfies/e0000000-0000-0000-0000-000000000001/u0000000-0000-0000-0000-000000000002/1.jpg',
        'selfies/e0000000-0000-0000-0000-000000000001/u0000000-0000-0000-0000-000000000002/2.jpg',
        'selfies/e0000000-0000-0000-0000-000000000001/u0000000-0000-0000-0000-000000000002/3.jpg'
      ]
    )
  $$,
  'record_consent_and_enroll executes cleanly for active member with 3 selfies'
);

--------------------------------------------------------------------------------
-- TEST 7: Consent, enrollment and job persistence verification
--------------------------------------------------------------------------------
SELECT results_eq(
  $$
    SELECT notice_version
    FROM public.consents
    WHERE event_id = 'e0000000-0000-0000-0000-000000000001'
      AND user_id = 'u0000000-0000-0000-0000-000000000002'
  $$,
  $$ VALUES ('1.0'::TEXT) $$,
  'Consent record persisted with semantic notice_version 1.0 (C-PRIV-04)'
);

SELECT results_eq(
  $$
    SELECT status::TEXT
    FROM public.enrollments
    WHERE event_id = 'e0000000-0000-0000-0000-000000000001'
      AND user_id = 'u0000000-0000-0000-0000-000000000002'
  $$,
  $$ VALUES ('pending'::TEXT) $$,
  'Enrollment row created with status pending'
);

SELECT * FROM finish();
ROLLBACK;
