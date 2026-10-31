-- FaceFind pgTAP Test Suite: Day 32 - Retention Policies, Expiry Notifications & Compliance Auditing
-- (FEATURE.md §9, CONSTRAINTS.md C-PRIV-03, C-PRIV-04, C-SEC-03, FLOW.md Flow 7/8/9)
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(12);

-- Fixtures:
-- User 1 (Photographer / Owner): u0000000-0000-0000-0000-000000000001
-- User 2 (Guest):                u0000000-0000-0000-0000-000000000002
-- User 3 (Stranger):             u0000000-0000-0000-0000-000000000003
-- Event:                         e0000000-0000-0000-0000-000000000001

--------------------------------------------------------------------------------
-- TEST 1: Functions exist
--------------------------------------------------------------------------------
SELECT has_function('public', 'set_event_retention_policy', ARRAY['uuid', 'integer'], 'set_event_retention_policy RPC exists');
SELECT has_function('public', 'get_audit_log', ARRAY['uuid', 'text', 'integer', 'integer'], 'get_audit_log RPC exists');
SELECT has_function('public', 'get_event_compliance_summary', ARRAY['uuid'], 'get_event_compliance_summary RPC exists');
SELECT has_function('public', 'get_upcoming_expiries', ARRAY['integer'], 'get_upcoming_expiries RPC exists');
SELECT has_function('public', 'export_audit_trail', ARRAY['uuid'], 'export_audit_trail RPC exists');

--------------------------------------------------------------------------------
-- TEST 2: Stranger cannot modify retention policy
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000003';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

SELECT throws_ok(
  $$ SELECT public.set_event_retention_policy('e0000000-0000-0000-0000-000000000001'::uuid, 60) $$,
  'Access denied: caller is not the owner of event e0000000-0000-0000-0000-000000000001',
  'Stranger cannot update event retention policy'
);

--------------------------------------------------------------------------------
-- TEST 3: Owner updates retention policy to 60 days
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000001';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

SELECT is(
  (public.set_event_retention_policy('e0000000-0000-0000-0000-000000000001'::uuid, 60)->>'retention_days')::int,
  60,
  'Owner set_event_retention_policy updates retention_days to 60'
);

SELECT is(
  (SELECT count(*)::int FROM public.audit_log WHERE event_id = 'e0000000-0000-0000-0000-000000000001' AND action = 'retention_policy_updated'),
  1,
  'Audit log entry retention_policy_updated recorded'
);

--------------------------------------------------------------------------------
-- TEST 4: Invalid retention policy rejected (< 1 or > 365)
--------------------------------------------------------------------------------
SELECT throws_ok(
  $$ SELECT public.set_event_retention_policy('e0000000-0000-0000-0000-000000000001'::uuid, 500) $$,
  'Invalid retention policy: must be between 1 and 365 days',
  'Invalid retention policy above 365 days rejected'
);

--------------------------------------------------------------------------------
-- TEST 5: Stranger cannot view audit log
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000003';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

SELECT throws_ok(
  $$ SELECT public.get_audit_log('e0000000-0000-0000-0000-000000000001'::uuid) $$,
  'Access denied: caller is not the owner of event e0000000-0000-0000-0000-000000000001',
  'Stranger cannot read event audit log'
);

--------------------------------------------------------------------------------
-- TEST 6: Owner queries get_audit_log and get_event_compliance_summary
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000001';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

SELECT is(
  (public.get_audit_log('e0000000-0000-0000-0000-000000000001'::uuid)->>'total_count')::int >= 1,
  true,
  'Owner get_audit_log returns entries and total_count'
);

SELECT is(
  (public.get_event_compliance_summary('e0000000-0000-0000-0000-000000000001'::uuid)->>'retention_days')::int,
  60,
  'Owner get_event_compliance_summary reflects 60 retention days'
);

SELECT is(
  (public.export_audit_trail('e0000000-0000-0000-0000-000000000001'::uuid)->>'total_entries')::int >= 1,
  true,
  'Owner export_audit_trail returns full compliance records'
);

SELECT * FROM finish();

ROLLBACK;
