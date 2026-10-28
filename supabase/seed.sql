-- FaceFind Seed Data for Local Development
-- Creates 2 seed test accounts:
-- 1. Photographer: photographer@facefind.test / password123 (role: photographer)
-- 2. Guest: guest@facefind.test / password123 (role: guest)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Insert seed users into Supabase auth.users
INSERT INTO auth.users (
  id,
  instance_id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at
) VALUES 
(
  'a0000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated',
  'authenticated',
  'photographer@facefind.test',
  crypt('password123', gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}',
  '{"display_name":"Aman Photographer","role":"photographer"}',
  now(),
  now()
),
(
  'b0000000-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-000000000000',
  'authenticated',
  'authenticated',
  'guest@facefind.test',
  crypt('password123', gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}',
  '{"display_name":"Rahul Guest","role":"guest"}',
  now(),
  now()
)
ON CONFLICT (id) DO NOTHING;

-- Ensure profiles exist (trigger will fire on insert, but explicit upsert guarantees idempotency)
INSERT INTO public.profiles (id, display_name, role)
VALUES 
  ('a0000000-0000-0000-0000-000000000001', 'Aman Photographer', 'photographer'),
  ('b0000000-0000-0000-0000-000000000002', 'Rahul Guest', 'guest')
ON CONFLICT (id) DO UPDATE
SET 
  display_name = EXCLUDED.display_name,
  role = EXCLUDED.role;
