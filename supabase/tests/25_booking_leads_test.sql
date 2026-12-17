-- pgTAP Test: 25_booking_leads_test.sql
-- Description: Validates RLS isolation, optional email, phone/WhatsApp persistence,
-- and anti-spam guards on public.booking_leads & submit_booking_lead RPC.

BEGIN;
SELECT plan(8);

CREATE EXTENSION IF NOT EXISTS pgtap;

INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
VALUES
  ('a1000000-0000-0000-0000-000000000001', 'studio_admin@facefind.test', 'crypt', now(), '{"role":"photographer"}'),
  ('a1000000-0000-0000-0000-000000000002', 'other_guest@facefind.test', 'crypt', now(), '{"role":"guest"}')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.studio_lead_admins (user_id)
VALUES ('a1000000-0000-0000-0000-000000000001')
ON CONFLICT (user_id) DO NOTHING;

-- Test 1: RLS enabled on both tables
SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.booking_leads'::regclass),
  'RLS is enabled on public.booking_leads'
);
SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.studio_lead_admins'::regclass),
  'RLS is enabled on public.studio_lead_admins'
);

-- Test 2: Anonymous visitor can submit inquiry WITHOUT email (Tier-3 friendly)
SET LOCAL ROLE anon;
SELECT is(
  (public.submit_booking_lead(
    'Ramesh Yadav',
    '+91',
    '9876543210',
    false,
    '+91',
    '9811122233',
    NULL,
    'Gaya, Bihar',
    '18 Feb 2027',
    'Wedding / Reception',
    '₹50,000 – ₹1,00,000'
  )->>'success')::boolean,
  true,
  'Anonymous visitor submits lead with optional email omitted'
);

-- Test 3: Anonymous visitor cannot SELECT from public.booking_leads
SELECT throws_ok(
  $$ SELECT count(*) FROM public.booking_leads; $$,
  'permission denied for table booking_leads',
  'Anonymous role cannot read public.booking_leads'
);

-- Test 4: Invalid short phone number is rejected
SELECT throws_ok(
  $$ SELECT public.submit_booking_lead('Test User', '+91', '123', true, NULL, NULL, NULL, 'Patna', 'May 2027', 'Birthday', 'Under ₹25,000'); $$,
  'Please enter a valid contact phone number (7 to 15 digits)',
  'submit_booking_lead rejects short invalid phone numbers'
);

-- Test 5: Non-admin authenticated user sees 0 rows in booking_leads
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
SELECT is(
  (SELECT count(*)::int FROM public.booking_leads),
  0,
  'Non-admin users cannot read leads'
);

-- Test 6: Authorized studio_lead_admin can read the submitted lead & optional null email
SELECT set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
SELECT is(
  (SELECT count(*)::int FROM public.booking_leads WHERE full_name = 'Ramesh Yadav' AND email IS NULL AND whatsapp_number = '9811122233'),
  1,
  'Designated studio_lead_admin can view submitted lead with null email and separate WhatsApp number'
);

-- Test 7: Studio admin can update status from new to contacted
UPDATE public.booking_leads SET status = 'contacted' WHERE full_name = 'Ramesh Yadav';
SELECT is(
  (SELECT status FROM public.booking_leads WHERE full_name = 'Ramesh Yadav' LIMIT 1),
  'contacted',
  'Designated studio_lead_admin can update lead status'
);

SELECT * FROM finish();
ROLLBACK;
