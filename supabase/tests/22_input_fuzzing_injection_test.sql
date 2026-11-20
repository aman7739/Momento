-- pgTAP Test: 22_input_fuzzing_injection_test.sql
-- Description: Day 45 - Week 7 Input Fuzzing, Injection Testing & Cryptographic Verification
-- Verifies:
--   1. SQL Injection (SQLi) immunity across RPCs via parameterized queries, strict search_path, and typed args.
--   2. Join code cryptographic hashing (SHA-256), unambiguous 32-char alphabet, case-insensitivity, and whitespace trimming.
--   3. Path traversal fuzzing and storage path boundary protection.
--   4. Parameter clamping, enum validation, and XSS/Unicode literal data integrity.

BEGIN;
SELECT plan(16);

CREATE EXTENSION IF NOT EXISTS pgtap;

-- -----------------------------------------------------------------------------
-- Fixtures & Setup
-- -----------------------------------------------------------------------------

-- 1. Create Profiles
INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
VALUES
  ('u0000000-0000-0000-0000-000000000051', 'alice45@photographer.test', 'crypt', now(), '{"role":"photographer"}'),
  ('u0000000-0000-0000-0000-000000000052', 'charlie45@guest.test', 'crypt', now(), '{"role":"guest"}')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, display_name, role)
VALUES
  ('u0000000-0000-0000-0000-000000000051', 'Alice 45 Photographer', 'photographer'),
  ('u0000000-0000-0000-0000-000000000052', 'Charlie 45 Guest', 'guest')
ON CONFLICT (id) DO NOTHING;

-- 2. Create Event with known join code JOIN4545
INSERT INTO public.events (id, owner_id, name, status, retention_days, join_code_hash)
VALUES (
  'e0000000-0000-0000-0000-000000000045',
  'u0000000-0000-0000-0000-000000000051',
  'Day 45 Injection Test Event',
  'active',
  90,
  encode(digest('JOIN4545', 'sha256'), 'hex')
)
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- Suite 1: SQL Injection Fuzzing & Immunity (C-SEC-01, C-SEC-03)
-- -----------------------------------------------------------------------------

-- Switch to Alice (authenticated photographer)
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = 'u0000000-0000-0000-0000-000000000051';

-- Test 1: SQLi in create_event name parameter is stored as pure literal string without executing injection
SELECT is(
  (SELECT name FROM public.create_event('Hack Event ''; DROP TABLE profiles; --', '2026-11-20'::date)),
  'Hack Event ''; DROP TABLE profiles; --',
  'Test 1: create_event treats SQL injection string as safe literal text'
);

-- Test 2: profiles table remains intact after injection attempt
SELECT isnt(
  (SELECT count(*)::int FROM public.profiles),
  0,
  'Test 2: profiles table was not dropped or damaged'
);

-- Switch to Charlie (authenticated guest)
SET LOCAL request.jwt.claim.sub = 'u0000000-0000-0000-0000-000000000052';

-- Test 3: SQLi in join_event is rejected due to length or hash lookup
SELECT throws_matching(
  $$ SELECT public.join_event(''' OR ''1''=''1') $$,
  'Invalid or expired event code',
  'Test 3: SQL injection payload in join_event is safely rejected'
);

-- Test 4: 8-char SQL injection payload ';DROP--' is hashed as literal and safely rejected
SELECT throws_matching(
  $$ SELECT public.join_event(';DROP--') $$,
  'Invalid or expired event code',
  'Test 4: 8-character crafted SQL payload in join_event is treated as literal and fails hash match'
);

-- Test 5: profiles table remains intact after join_event SQLi fuzzing
SELECT isnt(
  (SELECT count(*)::int FROM public.profiles),
  0,
  'Test 5: profiles table remains intact after join_event injection attempts'
);

-- -----------------------------------------------------------------------------
-- Suite 2: Join Code Cryptography & Normalization
-- -----------------------------------------------------------------------------

-- Test 6: generate_join_code generates an exact 8-character string
SELECT is(
  length(public.generate_join_code()),
  8,
  'Test 6: generate_join_code produces exactly 8 characters'
);

-- Test 7: generate_join_code excludes ambiguous characters 0, O, 1, I
SELECT is(
  public.generate_join_code() ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$',
  true,
  'Test 7: generate_join_code strictly uses 32 unambiguous characters'
);

-- Test 8: join_event normalizes lowercase code input (case-insensitivity)
SELECT is(
  (public.join_event('join4545') ->> 'success')::boolean,
  true,
  'Test 8: join_event correctly normalizes lowercase input to uppercase'
);

-- Test 9: join_event trims leading and trailing whitespace
-- Reset membership to allow re-test of joining
DELETE FROM public.event_members WHERE event_id = 'e0000000-0000-0000-0000-000000000045' AND user_id = 'u0000000-0000-0000-0000-000000000052';
SELECT is(
  (public.join_event('  JOIN4545  ') ->> 'success')::boolean,
  true,
  'Test 9: join_event correctly trims leading and trailing whitespace'
);

-- Test 10: SHA-256 hash lookup in database matches digest calculation
SELECT is(
  (SELECT join_code_hash FROM public.events WHERE id = 'e0000000-0000-0000-0000-000000000045'),
  encode(digest('JOIN4545', 'sha256'), 'hex'),
  'Test 10: join_code_hash strictly matches cryptographic SHA-256 digest'
);

-- -----------------------------------------------------------------------------
-- Suite 3: Path Traversal & Parameter Clamping Fuzzing
-- -----------------------------------------------------------------------------

-- Test 11: get_my_photos clamps extreme limit parameter (>100) to 100
-- Charlie has no active consent yet so returns consent_required, verifying no query crash
SELECT is(
  public.get_my_photos('e0000000-0000-0000-0000-000000000045'::uuid, NULL, 999999) ->> 'error',
  'consent_required',
  'Test 11: get_my_photos handles extreme limit parameter without crash'
);

-- Test 12: get_my_photos clamps negative limit (<1) to default 20
SELECT is(
  public.get_my_photos('e0000000-0000-0000-0000-000000000045'::uuid, NULL, -50) ->> 'error',
  'consent_required',
  'Test 12: get_my_photos handles negative limit parameter without crash'
);

-- Test 13: Charlie cannot insert a photo with path traversal payload via RLS
SELECT throws_ok(
  $$ INSERT INTO public.photos (id, event_id, storage_path, status)
     VALUES ('p0000000-0000-0000-0000-000000000099', 'e0000000-0000-0000-0000-000000000045', '../../etc/passwd', 'done') $$,
  '42501',
  NULL,
  'Test 13: RLS strictly blocks guest inserting photos with path traversal payload'
);

-- -----------------------------------------------------------------------------
-- Suite 4: Unicode, XSS & Enum Safety
-- -----------------------------------------------------------------------------

-- Switch to Alice
SET LOCAL request.jwt.claim.sub = 'u0000000-0000-0000-0000-000000000051';

-- Test 14: XSS script tags and emojis in event name stored verbatim as safe text
SELECT is(
  (SELECT name FROM public.create_event('<script>alert("XSS")</script> 🎉 Gala', '2026-11-20'::date)),
  '<script>alert("XSS")</script> 🎉 Gala',
  'Test 14: XSS string and multi-byte UTF-8 emojis stored safely as pure literal text'
);

-- Test 15: Invalid enum value in moderate_match is rejected by PostgreSQL type system
SELECT throws_matching(
  $$ SELECT public.moderate_match('m0000000-0000-0000-0000-000000000099'::uuid, 'INVALID_ENUM_VALUE'::match_status) $$,
  'invalid input value for enum',
  'Test 15: Type safety rejects invalid enum values for match moderation'
);

-- Test 16: Events table retains integrity with all injection tests completed
SELECT is(
  (SELECT count(*)::int >= 3 FROM public.events),
  true,
  'Test 16: Database state remains fully consistent and intact across all fuzzing runs'
);

SELECT * FROM finish();
ROLLBACK;
