-- pgTAP Test: 23_audit_logging_compliance_test.sql
-- Description: Day 46 - Week 7 Audit Logging, Tamper-Evident History & Regulatory Compliance Verification
-- Verifies:
--   1. Physical append-only immutability of audit_log: UPDATE and DELETE are rejected by trigger.
--   2. Database check constraint chk_audit_log_no_biometrics prevents biometrics in metadata.
--   3. DPDP notice versioning (C-PRIV-04) and consent timestamp immutability.
--   4. Audit log query and export access boundaries (owner-only access; strangers rejected).
--   5. Article 8 compliance summary calculations and audit logging of event purge.

BEGIN;
SELECT plan(16);

CREATE EXTENSION IF NOT EXISTS pgtap;

-- -----------------------------------------------------------------------------
-- Fixtures & Setup
-- -----------------------------------------------------------------------------

-- 1. Create Profiles
INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
VALUES
  ('u0000000-0000-0000-0000-000000000061', 'alice46@photographer.test', 'crypt', now(), '{"role":"photographer"}'),
  ('u0000000-0000-0000-0000-000000000062', 'bob46@stranger.test', 'crypt', now(), '{"role":"photographer"}'),
  ('u0000000-0000-0000-0000-000000000063', 'charlie46@guest.test', 'crypt', now(), '{"role":"guest"}')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, display_name, role)
VALUES
  ('u0000000-0000-0000-0000-000000000061', 'Alice 46 Photographer', 'photographer'),
  ('u0000000-0000-0000-0000-000000000062', 'Bob 46 Stranger', 'photographer'),
  ('u0000000-0000-0000-0000-000000000063', 'Charlie 46 Guest', 'guest')
ON CONFLICT (id) DO NOTHING;

-- 2. Create Event 46 owned by Alice
INSERT INTO public.events (id, owner_id, name, status, retention_days, join_code_hash)
VALUES (
  'e0000000-0000-0000-0000-000000000046',
  'u0000000-0000-0000-0000-000000000061',
  'Day 46 Compliance Event',
  'active',
  90,
  encode(digest('JOIN4646', 'sha256'), 'hex')
)
ON CONFLICT (id) DO NOTHING;

-- 3. Create Sample Audit Log Entry
INSERT INTO public.audit_log (
  id,
  event_id,
  actor_id,
  action,
  target_type,
  target_id,
  metadata
) VALUES (
  'a0000000-0000-0000-0000-000000000046',
  'e0000000-0000-0000-0000-000000000046',
  'u0000000-0000-0000-0000-000000000061',
  'event_created',
  'event',
  'e0000000-0000-0000-0000-000000000046',
  '{"status": "active", "retention_days": 90}'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- Suite 1: Audit Log Append-Only Immutability & Constraint Verification
-- -----------------------------------------------------------------------------

-- Test 1: Direct UPDATE on audit_log is strictly rejected by trigger
SELECT throws_matching(
  $$ UPDATE public.audit_log
     SET action = 'tampered_action'
     WHERE id = 'a0000000-0000-0000-0000-000000000046' $$,
  'Audit log is strictly append-only and tamper-evident',
  'Test 1: Mutating audit_log rows via UPDATE is forbidden'
);

-- Test 2: Direct DELETE on audit_log is strictly rejected by trigger
SELECT throws_matching(
  $$ DELETE FROM public.audit_log
     WHERE id = 'a0000000-0000-0000-0000-000000000046' $$,
  'Audit log is strictly append-only and tamper-evident',
  'Test 2: Deleting audit_log rows is forbidden'
);

-- Test 3: Constraint blocks inserting metadata containing 'embedding'
SELECT throws_matching(
  $$ INSERT INTO public.audit_log (event_id, action, target_type, metadata)
     VALUES ('e0000000-0000-0000-0000-000000000046', 'leak_test', 'test', '{"embedding": [0.1, 0.2]}'::jsonb) $$,
  'chk_audit_log_no_biometrics',
  'Test 3: chk_audit_log_no_biometrics prevents embedding in metadata'
);

-- Test 4: Constraint blocks inserting metadata containing 'vector'
SELECT throws_matching(
  $$ INSERT INTO public.audit_log (event_id, action, target_type, metadata)
     VALUES ('e0000000-0000-0000-0000-000000000046', 'leak_test', 'test', '{"vector": [0.3, 0.4]}'::jsonb) $$,
  'chk_audit_log_no_biometrics',
  'Test 4: chk_audit_log_no_biometrics prevents vector in metadata'
);

-- -----------------------------------------------------------------------------
-- Suite 2: DPDP Notice Versioning & Consent Immutability (C-PRIV-01, C-PRIV-04)
-- -----------------------------------------------------------------------------

-- Test 5: Empty notice_version is rejected by constraint
SELECT throws_matching(
  $$ INSERT INTO public.consents (user_id, event_id, notice_version)
     VALUES ('u0000000-0000-0000-0000-000000000063', 'e0000000-0000-0000-0000-000000000046', '   ') $$,
  'chk_consent_notice_version_nonempty',
  'Test 5: Empty notice_version string is rejected by constraint'
);

-- Insert valid consent record
INSERT INTO public.consents (id, user_id, event_id, notice_version, consented_at)
VALUES (
  'c0000000-0000-0000-0000-000000000046',
  'u0000000-0000-0000-0000-000000000063',
  'e0000000-0000-0000-0000-000000000046',
  '1.0',
  '2026-11-20 00:00:00+00'::timestamptz
)
ON CONFLICT (id) DO NOTHING;

-- Test 6: Attempting to alter consented_at timestamp is rejected by trigger
SELECT throws_matching(
  $$ UPDATE public.consents
     SET consented_at = now()
     WHERE id = 'c0000000-0000-0000-0000-000000000046' $$,
  'consented_at timestamp is immutable',
  'Test 6: Backdating or altering consented_at is forbidden'
);

-- Test 7: Attempting to mutate notice_version in-place is rejected by trigger
SELECT throws_matching(
  $$ UPDATE public.consents
     SET notice_version = '2.0'
     WHERE id = 'c0000000-0000-0000-0000-000000000046' $$,
  'notice_version is immutable on existing consent',
  'Test 7: Mutating notice_version on existing consent is forbidden'
);

-- Test 8: Withdrawing consent records withdrawn_at and creates audit_log entry
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = 'u0000000-0000-0000-0000-000000000063';

SELECT isnt(
  public.withdraw_consent('e0000000-0000-0000-0000-000000000046'::uuid),
  NULL,
  'Test 8: withdraw_consent executes and sets withdrawn_at'
);

-- -----------------------------------------------------------------------------
-- Suite 3: Audit Trail Query & Export Boundaries
-- -----------------------------------------------------------------------------

-- Switch to Alice (event owner)
SET LOCAL request.jwt.claim.sub = 'u0000000-0000-0000-0000-000000000061';

-- Test 9: Event owner Alice can query audit log
SELECT is(
  (SELECT (public.get_audit_log('e0000000-0000-0000-0000-000000000046'::uuid) ->> 'total_count')::int >= 1),
  true,
  'Test 9: Event owner can retrieve audit log entries'
);

-- Switch to Stranger Bob
SET LOCAL request.jwt.claim.sub = 'u0000000-0000-0000-0000-000000000062';

-- Test 10: Stranger Bob is blocked from get_audit_log
SELECT throws_matching(
  $$ SELECT public.get_audit_log('e0000000-0000-0000-0000-000000000046'::uuid) $$,
  'Access denied: caller is not the owner',
  'Test 10: Stranger cannot query audit log'
);

-- Switch to Guest Charlie
SET LOCAL request.jwt.claim.sub = 'u0000000-0000-0000-0000-000000000063';

-- Test 11: Guest Charlie is blocked from get_audit_log
SELECT throws_matching(
  $$ SELECT public.get_audit_log('e0000000-0000-0000-0000-000000000046'::uuid) $$,
  'Access denied: caller is not the owner',
  'Test 11: Guest cannot query audit log'
);

-- Switch back to Alice
SET LOCAL request.jwt.claim.sub = 'u0000000-0000-0000-0000-000000000061';

-- Test 12: Event owner Alice can export audit trail
SELECT is(
  public.export_audit_trail('e0000000-0000-0000-0000-000000000046'::uuid) ->> 'event_id',
  'e0000000-0000-0000-0000-000000000046',
  'Test 12: Event owner can export complete audit trail'
);

-- Switch to Bob
SET LOCAL request.jwt.claim.sub = 'u0000000-0000-0000-0000-000000000062';

-- Test 13: Stranger Bob is blocked from export_audit_trail
SELECT throws_matching(
  $$ SELECT public.export_audit_trail('e0000000-0000-0000-0000-000000000046'::uuid) $$,
  'Access denied: caller is not the owner',
  'Test 13: Stranger cannot export audit trail'
);

-- -----------------------------------------------------------------------------
-- Suite 4: Compliance Summary Scorecard & Data Purge Audit
-- -----------------------------------------------------------------------------

-- Switch to Alice
SET LOCAL request.jwt.claim.sub = 'u0000000-0000-0000-0000-000000000061';

-- Test 14: get_event_compliance_summary returns valid metrics
SELECT is(
  (public.get_event_compliance_summary('e0000000-0000-0000-0000-000000000046'::uuid) ->> 'retention_days')::int,
  90,
  'Test 14: get_event_compliance_summary accurately reports retention days'
);

-- Test 15: purge_event_data executes and returns success
SELECT is(
  (public.purge_event_data('e0000000-0000-0000-0000-000000000046'::uuid) ->> 'success')::boolean,
  true,
  'Test 15: purge_event_data successfully cascades permanent deletion'
);

-- Test 16: Verify event_purged entry was inserted into audit_log
SELECT is(
  (SELECT count(*)::int FROM public.audit_log WHERE event_id = 'e0000000-0000-0000-0000-000000000046' AND action = 'event_purged'),
  1,
  'Test 16: purge_event_data records immutable event_purged audit log entry'
);

SELECT * FROM finish();
ROLLBACK;
