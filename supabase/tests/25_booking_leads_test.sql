-- pgTAP Test: 25_booking_leads_test.sql
-- Description: Validates C-SEC-03 RLS isolation, marketplace photographer visibility,
-- photographer profile phone persistence, optional email, and anti-spam guards.

BEGIN;
SELECT plan(10);

CREATE EXTENSION IF NOT EXISTS pgtap;

INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
VALUES
  ('a1000000-0000-0000-0000-000000000001', 'studio_admin@facefind.test', 'crypt', now(), '{"role":"photographer"}'),
  ('a1000000-0000-0000-0000-000000000002', 'other_guest@facefind.test', 'crypt', now(), '{"role":"guest","phone_number":"9999999999"}'),
  ('a1000000-0000-0000-0000-000000000003', 'second_photographer@facefind.test', 'crypt', now(), '{"role":"photographer","phone_country_code":"+91","phone_number":"99887-76655"}')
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

-- Test 5: Guest user sees 0 rows in booking_leads
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
SELECT is(
  (SELECT count(*)::int FROM public.booking_leads),
  0,
  'Guest users cannot read booking leads'
);

-- Test 6: Legacy photographer without phone_number can still read leads
SELECT set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
SELECT is(
  (SELECT count(*)::int FROM public.booking_leads WHERE full_name = 'Ramesh Yadav' AND email IS NULL AND whatsapp_number = '9811122233'),
  1,
  'Photographer can view submitted lead with null email and separate WhatsApp number'
);

-- Test 7: Second registered photographer (not in studio_lead_admins) also sees marketplace leads
SELECT set_config('request.jwt.claims', '{"sub":"a1000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
SELECT is(
  (SELECT count(*)::int FROM public.booking_leads WHERE full_name = 'Ramesh Yadav'),
  1,
  'All registered photographers can view marketplace booking leads'
);

-- Test 8: Any registered photographer can update status from new to contacted
UPDATE public.booking_leads SET status = 'contacted' WHERE full_name = 'Ramesh Yadav';
SELECT is(
  (SELECT status FROM public.booking_leads WHERE full_name = 'Ramesh Yadav' LIMIT 1),
  'contacted',
  'Registered photographer can update lead status'
);

-- Test 9: Photographer signup trigger stores sanitized mobile digits, guest stays NULL
RESET ROLE;
SELECT is(
  (SELECT phone_number FROM public.profiles WHERE id = 'a1000000-0000-0000-0000-000000000003'),
  '9988776655',
  'handle_new_user stores sanitized mobile digits for photographers'
);
SELECT is(
  (SELECT phone_number FROM public.profiles WHERE id = 'a1000000-0000-0000-0000-000000000002'),
  NULL,
  'handle_new_user ignores phone metadata for guest accounts'
);

SELECT * FROM finish();
ROLLBACK;
