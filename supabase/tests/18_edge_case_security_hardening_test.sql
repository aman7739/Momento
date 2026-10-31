-- pgTAP Test: 18_edge_case_security_hardening_test.sql
-- Description: Day 34 - Week 5 Edge Case Hardening, Failure Injection & Security Boundary Audit
-- Verifies state machine enforcement, input validation bounds, and strict cross-tenant privilege isolation.

BEGIN;
SELECT plan(14);

-- -----------------------------------------------------------------------------
-- Fixtures & Setup
-- -----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgtap;

-- Set local mock JWT claim
SET LOCAL "request.jwt.claims" = '{"sub": "u0000000-0000-0000-0000-000000000001", "role": "authenticated"}';

-- Create Photographer profile
INSERT INTO public.profiles (id, full_name, email, role)
VALUES (
  'u0000000-0000-0000-0000-000000000001',
  'Photographer Day34',
  'photographer34@example.com',
  'photographer'
)
ON CONFLICT (id) DO NOTHING;

-- Create Stranger profile
INSERT INTO public.profiles (id, full_name, email, role)
VALUES (
  'u0000000-0000-0000-0000-000000000099',
  'Stranger Malicious',
  'stranger34@example.com',
  'guest'
)
ON CONFLICT (id) DO NOTHING;

-- Create Guest Alice
INSERT INTO public.profiles (id, full_name, email, role)
VALUES (
  'u0000000-0000-0000-0000-000000000002',
  'Guest Alice 34',
  'alice34@example.com',
  'guest'
)
ON CONFLICT (id) DO NOTHING;

-- Create Active Event
INSERT INTO public.events (id, owner_id, name, status, retention_days)
VALUES (
  'e0000000-0000-0000-0000-000000000034',
  'u0000000-0000-0000-0000-000000000001',
  'Day 34 Active Event',
  'active',
  90
)
ON CONFLICT (id) DO NOTHING;

-- Create Closed Event
INSERT INTO public.events (id, owner_id, name, status, retention_days)
VALUES (
  'e0000000-0000-0000-0000-000000000035',
  'u0000000-0000-0000-0000-000000000001',
  'Day 34 Closed Event',
  'closed',
  90
)
ON CONFLICT (id) DO NOTHING;

-- Create Archived Event
INSERT INTO public.events (id, owner_id, name, status, retention_days)
VALUES (
  'e0000000-0000-0000-0000-000000000036',
  'u0000000-0000-0000-0000-000000000001',
  'Day 34 Archived Event',
  'archived',
  90
)
ON CONFLICT (id) DO NOTHING;

-- Add Guest Alice as active member of Active and Closed events
INSERT INTO public.event_members (event_id, user_id, status)
VALUES
  ('e0000000-0000-0000-0000-000000000034', 'u0000000-0000-0000-0000-000000000002', 'active'),
  ('e0000000-0000-0000-0000-000000000035', 'u0000000-0000-0000-0000-000000000002', 'active'),
  ('e0000000-0000-0000-0000-000000000036', 'u0000000-0000-0000-0000-000000000002', 'active')
ON CONFLICT (event_id, user_id) DO NOTHING;

-- Seed a match in the archived event for moderation testing
INSERT INTO public.enrollments (id, user_id, event_id, status)
VALUES ('en000000-0000-0000-0000-000000000036', 'u0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000036', 'complete')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.photos (id, event_id, storage_path, sha256_hash, processing_status)
VALUES ('p0000000-0000-0000-0000-000000000036', 'e0000000-0000-0000-0000-000000000036', 'originals/e36/p1.jpg', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'done')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.matches (id, enrollment_id, photo_id, event_id, similarity, status, source)
VALUES ('m0000000-0000-0000-0000-000000000036', 'en000000-0000-0000-0000-000000000036', 'p0000000-0000-0000-0000-000000000036', 'e0000000-0000-0000-0000-000000000036', 0.42, 'review', 'auto')
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- Tests 1 & 2: Ingestion Hardening - Upload blocked on Closed and Archived events
-- -----------------------------------------------------------------------------
SELECT throws_ok(
  $$
    SELECT public.complete_photo_upload(
      'p0000000-0000-0000-0000-000000000001'::uuid,
      'e0000000-0000-0000-0000-000000000035'::uuid,
      'originals/e35/p1.jpg',
      '1111111111111111111111111111111111111111111111111111111111111111'
    )
  $$,
  'Event is not active (status: closed). Cannot upload photos to closed or archived events.',
  'Test 1: complete_photo_upload throws exception on closed event'
);

SELECT throws_ok(
  $$
    SELECT public.complete_photo_upload(
      'p0000000-0000-0000-0000-000000000002'::uuid,
      'e0000000-0000-0000-0000-000000000036'::uuid,
      'originals/e36/p2.jpg',
      '2222222222222222222222222222222222222222222222222222222222222222'
    )
  $$,
  'Event is not active (status: archived). Cannot upload photos to closed or archived events.',
  'Test 2: complete_photo_upload throws exception on archived event'
);

-- -----------------------------------------------------------------------------
-- Test 3: Batch Upload Hardening on Closed Event
-- -----------------------------------------------------------------------------
SELECT throws_ok(
  $$
    SELECT public.complete_upload_batch(
      'e0000000-0000-0000-0000-000000000035'::uuid,
      '[{"photo_id": "p0000000-0000-0000-0000-000000000003", "storage_path": "originals/p3.jpg", "sha256_hash": "3333333333333333333333333333333333333333333333333333333333333333"}]'::jsonb
    )
  $$,
  'Event is not active (status: closed). Cannot upload photos to closed or archived events.',
  'Test 3: complete_upload_batch throws exception on closed event'
);

-- -----------------------------------------------------------------------------
-- Tests 4 & 5: Enrollment Hardening - Enrollment blocked on Closed and Archived events
-- -----------------------------------------------------------------------------
SET LOCAL "request.jwt.claims" = '{"sub": "u0000000-0000-0000-0000-000000000002", "role": "authenticated"}';

SELECT throws_ok(
  $$
    SELECT public.record_consent_and_enroll(
      'e0000000-0000-0000-0000-000000000035'::uuid,
      '1.0',
      ARRAY['selfies/e35/u2/s1.jpg', 'selfies/e35/u2/s2.jpg', 'selfies/e35/u2/s3.jpg']
    )
  $$,
  'Event is not active (status: closed). Cannot enroll in closed or archived events.',
  'Test 4: record_consent_and_enroll throws exception on closed event'
);

SELECT throws_ok(
  $$
    SELECT public.record_consent_and_enroll(
      'e0000000-0000-0000-0000-000000000036'::uuid,
      '1.0',
      ARRAY['selfies/e36/u2/s1.jpg', 'selfies/e36/u2/s2.jpg', 'selfies/e36/u2/s3.jpg']
    )
  $$,
  'Event is not active (status: archived). Cannot enroll in closed or archived events.',
  'Test 5: record_consent_and_enroll throws exception on archived event'
);

-- -----------------------------------------------------------------------------
-- Tests 6 & 7: Match Moderation Hardening - Blocked on archived event & invalid action
-- -----------------------------------------------------------------------------
SET LOCAL "request.jwt.claims" = '{"sub": "u0000000-0000-0000-0000-000000000001", "role": "authenticated"}';

SELECT throws_ok(
  $$
    SELECT public.moderate_match(
      'm0000000-0000-0000-0000-000000000036'::uuid,
      'accept'
    )
  $$,
  'Cannot moderate matches for an archived event',
  'Test 6: moderate_match throws exception on archived event'
);

SELECT throws_ok(
  $$
    SELECT public.moderate_match(
      'm0000000-0000-0000-0000-000000000036'::uuid,
      'unsupported_action'
    )
  $$,
  'Invalid moderation action: unsupported_action. Allowed actions: accept, reject',
  'Test 7: moderate_match throws exception on unsupported action'
);

-- -----------------------------------------------------------------------------
-- Tests 8 & 9: Security Boundaries - Stranger blocked from moderation & queue retrieval
-- -----------------------------------------------------------------------------
SET LOCAL "request.jwt.claims" = '{"sub": "u0000000-0000-0000-0000-000000000099", "role": "authenticated"}';

SELECT throws_ok(
  $$
    SELECT public.moderate_match(
      'm0000000-0000-0000-0000-000000000036'::uuid,
      'reject'
    )
  $$,
  'Access denied: caller is not the owner of event e0000000-0000-0000-0000-000000000036',
  'Test 8: Stranger denied access to moderate_match'
);

SELECT throws_ok(
  $$
    SELECT public.get_review_queue(
      'e0000000-0000-0000-0000-000000000034'::uuid
    )
  $$,
  'Access denied: caller is not the owner of event e0000000-0000-0000-0000-000000000034',
  'Test 9: Stranger denied access to get_review_queue'
);

-- -----------------------------------------------------------------------------
-- Tests 10, 11 & 12: Retention Policy Bounds and Stranger Rejection
-- -----------------------------------------------------------------------------
SET LOCAL "request.jwt.claims" = '{"sub": "u0000000-0000-0000-0000-000000000001", "role": "authenticated"}';

SELECT throws_ok(
  $$
    SELECT public.set_event_retention_policy('e0000000-0000-0000-0000-000000000034'::uuid, 0)
  $$,
  'Invalid retention policy: must be between 1 and 365 days',
  'Test 10: Retention days = 0 rejected'
);

SELECT throws_ok(
  $$
    SELECT public.set_event_retention_policy('e0000000-0000-0000-0000-000000000034'::uuid, 366)
  $$,
  'Invalid retention policy: must be between 1 and 365 days',
  'Test 11: Retention days > 365 rejected'
);

SET LOCAL "request.jwt.claims" = '{"sub": "u0000000-0000-0000-0000-000000000099", "role": "authenticated"}';

SELECT throws_ok(
  $$
    SELECT public.set_event_retention_policy('e0000000-0000-0000-0000-000000000034'::uuid, 30)
  $$,
  'Access denied: caller is not the owner of event e0000000-0000-0000-0000-000000000034',
  'Test 12: Stranger denied access to set_event_retention_policy'
);

-- -----------------------------------------------------------------------------
-- Test 13: Stranger denied verification of another user's deletion
-- -----------------------------------------------------------------------------
SELECT throws_ok(
  $$
    SELECT public.verify_deletion(
      'e0000000-0000-0000-0000-000000000034'::uuid,
      'u0000000-0000-0000-0000-000000000002'::uuid
    )
  $$,
  'Access denied: caller cannot verify deletion for another user',
  'Test 13: Stranger denied access to verify another user deletion'
);

-- -----------------------------------------------------------------------------
-- Test 14: Consent Withdrawal Idempotency
-- -----------------------------------------------------------------------------
SET LOCAL "request.jwt.claims" = '{"sub": "u0000000-0000-0000-0000-000000000002", "role": "authenticated"}';

-- Enroll Alice in active event
SELECT public.record_consent_and_enroll(
  'e0000000-0000-0000-0000-000000000034'::uuid,
  '1.0',
  ARRAY['selfies/e34/u2/s1.jpg', 'selfies/e34/u2/s2.jpg', 'selfies/e34/u2/s3.jpg']
);

-- First withdrawal
SELECT public.withdraw_consent('e0000000-0000-0000-0000-000000000034'::uuid);

-- Second withdrawal (idempotent repeated call)
SELECT is(
  (public.withdraw_consent('e0000000-0000-0000-0000-000000000034'::uuid)->>'already_withdrawn')::boolean,
  true,
  'Test 14: Repeated consent withdrawal returns already_withdrawn = true idempotently'
);

SELECT * FROM finish();
ROLLBACK;
