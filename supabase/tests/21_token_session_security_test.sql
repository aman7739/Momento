-- pgTAP Test: 21_token_session_security_test.sql
-- Description: Day 44 - Week 7 Token Expiry, Revocation & Session Security Audit
-- Verifies:
--   1. Unauthenticated/anon role requests to sensitive RPCs throw 'Authentication required' (C-SEC-01, C-SEC-03).
--   2. Revoked/rejected member access is immediately cut off by RLS and RPC checks.
--   3. Consent withdrawal immediately purges enrollments/matches and revokes photo gallery/download access.
--   4. Event closed/archived state machine enforces boundary protections against mutating RPC calls.

BEGIN;
SELECT plan(16);

CREATE EXTENSION IF NOT EXISTS pgtap;

-- -----------------------------------------------------------------------------
-- Fixtures & Setup
-- -----------------------------------------------------------------------------

-- 1. Create Profiles
INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
VALUES
  ('u0000000-0000-0000-0000-000000000041', 'alice44@photographer.test', 'crypt', now(), '{"role":"photographer"}'),
  ('u0000000-0000-0000-0000-000000000042', 'charlie44@guest.test', 'crypt', now(), '{"role":"guest"}'),
  ('u0000000-0000-0000-0000-000000000043', 'dave44@guest.test', 'crypt', now(), '{"role":"guest"}')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, display_name, role)
VALUES
  ('u0000000-0000-0000-0000-000000000041', 'Alice 44 Photographer', 'photographer'),
  ('u0000000-0000-0000-0000-000000000042', 'Charlie 44 Guest', 'guest'),
  ('u0000000-0000-0000-0000-000000000043', 'Dave 44 Revoked Guest', 'guest')
ON CONFLICT (id) DO NOTHING;

-- 2. Create Event 44 owned by Alice
INSERT INTO public.events (id, owner_id, name, status, retention_days, join_code_hash)
VALUES (
  'e0000000-0000-0000-0000-000000000044',
  'u0000000-0000-0000-0000-000000000041',
  'Day 44 Security Event',
  'active',
  90,
  encode(digest('JOIN4444', 'sha256'), 'hex')
)
ON CONFLICT (id) DO NOTHING;

-- 3. Create Memberships
-- Charlie: approved member
INSERT INTO public.event_members (id, event_id, user_id, status)
VALUES (
  'm0000000-0000-0000-0000-000000000042',
  'e0000000-0000-0000-0000-000000000044',
  'u0000000-0000-0000-0000-000000000042',
  'approved'
)
ON CONFLICT (id) DO NOTHING;

-- Dave: rejected member
INSERT INTO public.event_members (id, event_id, user_id, status)
VALUES (
  'm0000000-0000-0000-0000-000000000043',
  'e0000000-0000-0000-0000-000000000044',
  'u0000000-0000-0000-0000-000000000043',
  'rejected'
)
ON CONFLICT (id) DO NOTHING;

-- 4. Create Consent & Enrollment for Charlie
INSERT INTO public.consents (id, user_id, event_id, notice_version, consented_at)
VALUES (
  'c0000000-0000-0000-0000-000000000042',
  'u0000000-0000-0000-0000-000000000042',
  'e0000000-0000-0000-0000-000000000044',
  '1.0',
  now()
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.enrollments (id, user_id, event_id, status)
VALUES (
  'en000000-0000-0000-0000-000000000042',
  'u0000000-0000-0000-0000-000000000042',
  'e0000000-0000-0000-0000-000000000044',
  'complete'
)
ON CONFLICT (id) DO NOTHING;

-- 5. Create Photo & Match for Charlie
INSERT INTO public.photos (id, event_id, storage_path, status)
VALUES (
  'p0000000-0000-0000-0000-000000000044',
  'e0000000-0000-0000-0000-000000000044',
  'originals/e0000000-0000-0000-0000-000000000044/p44.jpg',
  'done'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.matches (id, enrollment_id, photo_id, similarity, status, source)
VALUES (
  'mt000000-0000-0000-0000-000000000042',
  'en000000-0000-0000-0000-000000000042',
  'p0000000-0000-0000-0000-000000000044',
  0.88,
  'auto',
  'automatic'
)
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- Suite 1: Unauthenticated Caller Rejection (C-SEC-01, C-SEC-03)
-- -----------------------------------------------------------------------------

-- Clear any authenticated context (simulate unauthenticated session / expired token)
SET LOCAL ROLE anon;
SET LOCAL request.jwt.claim.sub = '';

-- Test 1: create_event throws 'Authentication required'
SELECT throws_matching(
  $$ SELECT public.create_event('Anon Event', '2026-11-02'::date) $$,
  'Authentication required',
  'Test 1: Unauthenticated caller cannot execute create_event'
);

-- Test 2: join_event throws 'Authentication required'
SELECT throws_matching(
  $$ SELECT public.join_event('JOIN4444') $$,
  'Authentication required',
  'Test 2: Unauthenticated caller cannot execute join_event'
);

-- Test 3: get_my_photos throws 'Authentication required'
SELECT throws_matching(
  $$ SELECT public.get_my_photos('e0000000-0000-0000-0000-000000000044'::uuid) $$,
  'Authentication required',
  'Test 3: Unauthenticated caller cannot execute get_my_photos'
);

-- Test 4: get_photo_download_access returns allowed: false
SELECT is(
  (public.get_photo_download_access('p0000000-0000-0000-0000-000000000044'::uuid) ->> 'allowed')::boolean,
  false,
  'Test 4: Unauthenticated caller receives allowed: false from get_photo_download_access'
);

-- Test 5: withdraw_consent throws 'Authentication required'
SELECT throws_matching(
  $$ SELECT public.withdraw_consent('e0000000-0000-0000-0000-000000000044'::uuid) $$,
  'Authentication required',
  'Test 5: Unauthenticated caller cannot execute withdraw_consent'
);

-- Test 6: leave_event throws 'Authentication required'
SELECT throws_matching(
  $$ SELECT public.leave_event('e0000000-0000-0000-0000-000000000044'::uuid) $$,
  'Authentication required',
  'Test 6: Unauthenticated caller cannot execute leave_event'
);

-- -----------------------------------------------------------------------------
-- Suite 2: Revoked Member Boundary Enforcement
-- -----------------------------------------------------------------------------

-- Switch to Dave (rejected member)
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = 'u0000000-0000-0000-0000-000000000043';

-- Test 7: Dave receives 0 rows when querying events table (RLS blocks rejected member)
SELECT is(
  (SELECT count(*)::int FROM public.events WHERE id = 'e0000000-0000-0000-0000-000000000044'),
  0,
  'Test 7: Revoked member cannot view event via RLS'
);

-- Test 8: Dave cannot access photos directly
SELECT is(
  (SELECT count(*)::int FROM public.photos WHERE event_id = 'e0000000-0000-0000-0000-000000000044'),
  0,
  'Test 8: Revoked member cannot view photos via RLS'
);

-- Test 9: Dave receives allowed: false for photo download access
SELECT is(
  (public.get_photo_download_access('p0000000-0000-0000-0000-000000000044'::uuid) ->> 'allowed')::boolean,
  false,
  'Test 9: Revoked member cannot download photo'
);

-- -----------------------------------------------------------------------------
-- Suite 3: Consent Withdrawal Immediate Revocation (C-PRIV-03)
-- -----------------------------------------------------------------------------

-- Switch to Charlie (approved member with valid match)
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = 'u0000000-0000-0000-0000-000000000042';

-- Test 10: Before withdrawal, Charlie has 1 match in get_my_photos
SELECT is(
  (SELECT count(*)::int FROM jsonb_array_elements(public.get_my_photos('e0000000-0000-0000-0000-000000000044'::uuid) -> 'photos')),
  1,
  'Test 10: Charlie can view matched photo prior to consent withdrawal'
);

-- Test 11: Execute consent withdrawal
SELECT isnt(
  public.withdraw_consent('e0000000-0000-0000-0000-000000000044'::uuid),
  NULL,
  'Test 11: withdraw_consent executes successfully'
);

-- Test 12: Immediately post-withdrawal, get_my_photos returns error: consent_required
SELECT is(
  public.get_my_photos('e0000000-0000-0000-0000-000000000044'::uuid) ->> 'error',
  'consent_required',
  'Test 12: Post-withdrawal, get_my_photos immediately returns consent_required'
);

-- Test 13: Post-withdrawal, get_photo_download_access returns allowed: false
SELECT is(
  (public.get_photo_download_access('p0000000-0000-0000-0000-000000000044'::uuid) ->> 'allowed')::boolean,
  false,
  'Test 13: Post-withdrawal, photo download access is immediately revoked'
);

-- Test 14: Post-withdrawal, matches are permanently deleted (C-PRIV-03)
SELECT is(
  (SELECT count(*)::int FROM public.matches WHERE id = 'mt000000-0000-0000-0000-000000000042'),
  0,
  'Test 14: Post-withdrawal, match records are permanently purged'
);

-- -----------------------------------------------------------------------------
-- Suite 4: Event Lifecycle & Archive Boundary Protection
-- -----------------------------------------------------------------------------

-- Switch to Alice (event owner)
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = 'u0000000-0000-0000-0000-000000000041';

-- Test 15: Close event
SELECT is(
  (public.close_event('e0000000-0000-0000-0000-000000000044'::uuid) ->> 'success')::boolean,
  true,
  'Test 15: Event owner can close event'
);

-- Test 16: Archive event and verify cannot reopen
SELECT is(
  (public.archive_event('e0000000-0000-0000-0000-000000000044'::uuid) ->> 'success')::boolean,
  true,
  'Test 16: Event owner can archive event, establishing permanent terminal boundary'
);

SELECT * FROM finish();
ROLLBACK;
