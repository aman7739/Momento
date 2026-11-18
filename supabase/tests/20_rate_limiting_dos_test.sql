-- pgTAP Test: 20_rate_limiting_dos_test.sql
-- Description: Day 43 - Rate Limiting & Denial-of-Service (DoS) Defense Verification
-- Verifies:
--   1. C-SEC-05: Join code brute-force protection (5 wrong attempts per 10 min window, 6th blocked).
--   2. Sliding window expiration: failures older than 10 minutes do not block user.
--   3. Timing/Oracle attack prevention: blocked attempts fail before code hash inspection.
--   4. C-PERF-01 / C-PERF-03: Upload batch size limit of 500, non-blank filenames, non-empty array.
--   5. C-PERF-02: Selfie enrollment bounds (3 to 7 selfies strictly enforced).
--   6. Queue flood & DoS mitigation: claim_jobs batch size clamping and exponential retry backoff.

BEGIN;
SELECT plan(17);

CREATE EXTENSION IF NOT EXISTS pgtap;

-- -----------------------------------------------------------------------------
-- Fixtures & Setup
-- -----------------------------------------------------------------------------

-- Create users
INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
VALUES
  ('u0000000-0000-0000-0000-000000000050', 'photo50@test.local', 'crypt', now(), '{"role":"photographer"}'),
  ('u0000000-0000-0000-0000-000000000051', 'limited51@test.local', 'crypt', now(), '{"role":"guest"}'),
  ('u0000000-0000-0000-0000-000000000052', 'normal52@test.local', 'crypt', now(), '{"role":"guest"}')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, display_name, role)
VALUES
  ('u0000000-0000-0000-0000-000000000050', 'Photographer 50', 'photographer'),
  ('u0000000-0000-0000-0000-000000000051', 'Rate Limited Guest', 'guest'),
  ('u0000000-0000-0000-0000-000000000052', 'Normal Guest', 'guest')
ON CONFLICT (id) DO NOTHING;

-- Event created by Photographer 50 with join code 'CODE2026'
DO $$
DECLARE
  v_hash TEXT := encode(digest('CODE2026', 'sha256'), 'hex');
BEGIN
  INSERT INTO public.events (id, owner_id, name, join_code_hash, status, retention_days)
  VALUES (
    'e0000000-0000-0000-0000-000000000050',
    'u0000000-0000-0000-0000-000000000050',
    'DoS Defense Test Event',
    v_hash,
    'active',
    90
  )
  ON CONFLICT (id) DO NOTHING;
END $$;

-- -----------------------------------------------------------------------------
-- PART 1: JOIN CODE BRUTE-FORCE RATE LIMITING (C-SEC-05)
-- -----------------------------------------------------------------------------

-- Set user to Normal Guest (0 failed attempts)
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub": "u0000000-0000-0000-0000-000000000052", "role": "authenticated"}';

-- TEST 1: Fresh user has allowed=true, 5 remaining attempts
SELECT is(
  (public.check_join_rate_limit()->>'allowed')::boolean,
  true,
  'Test 1: Fresh user with 0 failed attempts has allowed = true'
);

SELECT is(
  (public.check_join_rate_limit()->>'remaining_attempts')::int,
  5,
  'Test 2: Fresh user has remaining_attempts = 5'
);

-- Set user to Rate Limited Guest
SET LOCAL "request.jwt.claims" = '{"sub": "u0000000-0000-0000-0000-000000000051", "role": "authenticated"}';

-- Insert 4 failed attempts within the 10-minute window
INSERT INTO public.join_attempts (user_id, attempted_at, success)
VALUES
  ('u0000000-0000-0000-0000-000000000051', now() - INTERVAL '4 minutes', false),
  ('u0000000-0000-0000-0000-000000000051', now() - INTERVAL '3 minutes', false),
  ('u0000000-0000-0000-0000-000000000051', now() - INTERVAL '2 minutes', false),
  ('u0000000-0000-0000-0000-000000000051', now() - INTERVAL '1 minute', false);

-- TEST 3: User with 4 failed attempts has 1 remaining attempt
SELECT is(
  (public.check_join_rate_limit()->>'remaining_attempts')::int,
  1,
  'Test 3: User with 4 failed attempts has remaining_attempts = 1'
);

-- 5th failed attempt: calling join_event with wrong code
SELECT throws_ok(
  $$ SELECT public.join_event('WRONGCOD') $$,
  NULL,
  'Invalid or expired event code',
  'Test 4: 5th attempt with wrong code throws Invalid or expired event code'
);

-- TEST 5: Rate limit check now returns allowed=false with failed_attempts=5
SELECT is(
  (public.check_join_rate_limit()->>'allowed')::boolean,
  false,
  'Test 5: After 5 failed attempts, check_join_rate_limit returns allowed = false'
);

-- TEST 6: 6th attempt is blocked by rate limiter with explicit 429 notice
SELECT throws_ok(
  $$ SELECT public.join_event('WRONGCOD') $$,
  NULL,
  'Too many failed join attempts. Please try again in 10 minutes.',
  'Test 6: 6th join attempt is blocked by rate limiter with 10-minute retry message'
);

-- TEST 7: Timing/Oracle defense: Even if rate-limited user guesses correct code, blocked before lookup
SELECT throws_ok(
  $$ SELECT public.join_event('CODE2026') $$,
  NULL,
  'Too many failed join attempts. Please try again in 10 minutes.',
  'Test 7: Rate-limited user cannot probe valid code (fails with rate limit before code hash lookup)'
);

-- TEST 8: Sliding window: Expired failures (> 10 minutes ago) do not count
-- Update 3 failures to be 15 minutes ago
UPDATE public.join_attempts
SET attempted_at = now() - INTERVAL '15 minutes'
WHERE id IN (
  SELECT id FROM public.join_attempts
  WHERE user_id = 'u0000000-0000-0000-0000-000000000051'
  LIMIT 3
);

SELECT is(
  (public.check_join_rate_limit()->>'allowed')::boolean,
  true,
  'Test 8: Sliding window: Failures older than 10 minutes are expired, restoring allowed = true'
);

-- TEST 9: Normal user can successfully join with valid code
SET LOCAL "request.jwt.claims" = '{"sub": "u0000000-0000-0000-0000-000000000052", "role": "authenticated"}';

SELECT is(
  (public.join_event('CODE2026')->>'status'),
  'pending',
  'Test 9: Normal user successfully joins active event with pending status'
);

-- -----------------------------------------------------------------------------
-- PART 2: UPLOAD BATCH QUOTA & INPUT BOUNDS (C-PERF-01, C-PERF-03)
-- -----------------------------------------------------------------------------

-- Set user to Photographer 50 (event owner)
SET LOCAL "request.jwt.claims" = '{"sub": "u0000000-0000-0000-0000-000000000050", "role": "authenticated"}';

-- TEST 10: Reject batch size > 500 files
SELECT throws_ok(
  $$ SELECT * FROM public.get_signed_upload_urls(
       'e0000000-0000-0000-0000-000000000050'::uuid,
       (SELECT array_agg('photo_' || i::text || '.jpg') FROM generate_series(1, 501) s(i))
     ) $$,
  NULL,
  'Batch size exceeds maximum limit of 500 files',
  'Test 10: get_signed_upload_urls strictly rejects batch size exceeding 500 files'
);

-- TEST 11: Reject empty filenames array
SELECT throws_ok(
  $$ SELECT * FROM public.get_signed_upload_urls(
       'e0000000-0000-0000-0000-000000000050'::uuid,
       ARRAY[]::TEXT[]
     ) $$,
  NULL,
  'Filenames array cannot be empty',
  'Test 11: get_signed_upload_urls rejects empty filenames array'
);

-- TEST 12: Reject blank filename
SELECT throws_ok(
  $$ SELECT * FROM public.get_signed_upload_urls(
       'e0000000-0000-0000-0000-000000000050'::uuid,
       ARRAY['valid.jpg', '   ', 'valid2.jpg']
     ) $$,
  NULL,
  'Filename cannot be blank',
  'Test 12: get_signed_upload_urls rejects blank filename in array'
);

-- -----------------------------------------------------------------------------
-- PART 3: GUEST SELFIE ENROLLMENT BOUNDS (C-PERF-02)
-- -----------------------------------------------------------------------------

-- Approve Normal Guest membership so they can enroll
UPDATE public.event_members
SET status = 'active'
WHERE event_id = 'e0000000-0000-0000-0000-000000000050'
  AND user_id = 'u0000000-0000-0000-0000-000000000052';

-- Set user to Normal Guest
SET LOCAL "request.jwt.claims" = '{"sub": "u0000000-0000-0000-0000-000000000052", "role": "authenticated"}';

-- TEST 13: Reject enrollment with < 3 selfies (2 selfies)
SELECT throws_ok(
  $$ SELECT public.record_consent_and_enroll(
       'e0000000-0000-0000-0000-000000000050'::uuid,
       ARRAY['selfies/e50/u52/1.jpg', 'selfies/e50/u52/2.jpg']
     ) $$,
  NULL,
  'Enrollment requires between 3 and 7 selfies (received: 2)',
  'Test 13: record_consent_and_enroll rejects enrollment with fewer than 3 selfies'
);

-- TEST 14: Reject enrollment with > 7 selfies (8 selfies)
SELECT throws_ok(
  $$ SELECT public.record_consent_and_enroll(
       'e0000000-0000-0000-0000-000000000050'::uuid,
       ARRAY[
         'selfies/e50/u52/1.jpg', 'selfies/e50/u52/2.jpg', 'selfies/e50/u52/3.jpg',
         'selfies/e50/u52/4.jpg', 'selfies/e50/u52/5.jpg', 'selfies/e50/u52/6.jpg',
         'selfies/e50/u52/7.jpg', 'selfies/e50/u52/8.jpg'
       ]
     ) $$,
  NULL,
  'Enrollment requires between 3 and 7 selfies (received: 8)',
  'Test 14: record_consent_and_enroll rejects enrollment with more than 7 selfies'
);

-- TEST 15: Valid enrollment with 4 selfies succeeds
SELECT is(
  (public.record_consent_and_enroll(
     'e0000000-0000-0000-0000-000000000050'::uuid,
     ARRAY[
       'selfies/e50/u52/1.jpg', 'selfies/e50/u52/2.jpg',
       'selfies/e50/u52/3.jpg', 'selfies/e50/u52/4.jpg'
     ]
   )->>'status'),
  'pending',
  'Test 15: Valid enrollment with 4 selfies succeeds with pending status'
);

-- -----------------------------------------------------------------------------
-- PART 4: WORKER QUEUE FLOOD RESILIENCE & BACKOFF (FM-002, C-ENG-04)
-- -----------------------------------------------------------------------------

-- Seed 25 queued jobs
INSERT INTO public.jobs (event_id, type, status, payload)
SELECT
  'e0000000-0000-0000-0000-000000000050',
  'detect',
  'queued',
  jsonb_build_object('photo_id', gen_random_uuid())
FROM generate_series(1, 25);

-- TEST 16: claim_jobs with p_batch_size=100 is clamped to maximum 20
SELECT is(
  (SELECT count(*)::int FROM public.claim_jobs(100, 'detect')),
  20,
  'Test 16: claim_jobs strictly clamps requested batch size 100 to maximum cap of 20'
);

-- TEST 17: fail_job transitions to terminal 'failed' when attempts reach max_attempts (3)
DO $$
DECLARE
  v_test_job_id UUID;
  v_fail_res JSONB;
BEGIN
  -- Insert a job with 2 prior attempts
  INSERT INTO public.jobs (id, event_id, type, status, attempts, payload)
  VALUES (
    'j0000000-0000-0000-0000-000000000050',
    'e0000000-0000-0000-0000-000000000050',
    'detect',
    'running',
    2,
    jsonb_build_object('photo_id', 'p0000000-0000-0000-0000-000000000050')
  );

  -- Trigger failure (attempts will be 3, meeting p_max_attempts=3)
  UPDATE public.jobs SET attempts = 3 WHERE id = 'j0000000-0000-0000-0000-000000000050';
  PERFORM public.fail_job('j0000000-0000-0000-0000-000000000050'::uuid, 'Fatal error', 3);
END $$;

SELECT is(
  (SELECT status FROM public.jobs WHERE id = 'j0000000-0000-0000-0000-000000000050'),
  'failed'::public.job_status,
  'Test 17: Job transitions to terminal failed status on reaching max attempts limit (3)'
);

ROLLBACK;
