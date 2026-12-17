-- Migration: 20261217010000_photographer_phone_and_marketplace_leads.sql
-- Description:
--   1. Adds nullable phone_country_code & phone_number columns on public.profiles
--      so photographer registrations can persist their contact mobile number while
--      preserving existing photographer accounts & guest signups (NULL-safe).
--   2. Updates handle_new_user() trigger to sanitize & store photographer mobile
--      numbers from raw_user_meta_data (ignored for guests).
--   3. Updates public.booking_leads RLS so ALL registered photographers
--      (profiles.role = 'photographer', plus legacy studio_lead_admins) can view
--      and update marketplace booking inquiries while anon & guests remain blocked.

-- 1. Profile mobile columns (nullable so existing accounts and guests stay valid)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone_country_code TEXT,
  ADD COLUMN IF NOT EXISTS phone_number TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_phone_country_code_chk'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_phone_country_code_chk
      CHECK (phone_country_code IS NULL OR phone_country_code ~ '^\+[0-9]{1,5}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_phone_number_chk'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_phone_number_chk
      CHECK (phone_number IS NULL OR phone_number ~ '^[0-9]{7,15}$');
  END IF;
END
$$;

-- 2. Update profile bootstrap trigger to persist photographer mobile number
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role         TEXT;
  v_phone_cc     TEXT;
  v_phone_digits TEXT;
BEGIN
  v_role := COALESCE(new.raw_user_meta_data->>'role', 'guest');
  IF v_role NOT IN ('photographer', 'guest') THEN
    v_role := 'guest';
  END IF;

  v_phone_cc := NULL;
  v_phone_digits := NULL;

  IF v_role = 'photographer' THEN
    v_phone_digits := regexp_replace(
      COALESCE(new.raw_user_meta_data->>'phone_number', ''),
      '[^0-9]',
      '',
      'g'
    );
    IF char_length(v_phone_digits) BETWEEN 7 AND 15 THEN
      v_phone_cc := left(trim(COALESCE(new.raw_user_meta_data->>'phone_country_code', '+91')), 8);
      IF v_phone_cc !~ '^\+[0-9]{1,5}$' THEN
        v_phone_cc := '+91';
      END IF;
    ELSE
      v_phone_digits := NULL;
    END IF;
  END IF;

  INSERT INTO public.profiles (id, display_name, avatar_url, role, phone_country_code, phone_number)
  VALUES (
    new.id,
    COALESCE(
      new.raw_user_meta_data->>'display_name',
      split_part(new.email, '@', 1),
      'User'
    ),
    new.raw_user_meta_data->>'avatar_url',
    v_role,
    v_phone_cc,
    v_phone_digits
  )
  ON CONFLICT (id) DO UPDATE
  SET
    display_name = EXCLUDED.display_name,
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
    role = COALESCE(EXCLUDED.role, public.profiles.role),
    phone_country_code = COALESCE(EXCLUDED.phone_country_code, public.profiles.phone_country_code),
    phone_number = COALESCE(EXCLUDED.phone_number, public.profiles.phone_number);

  RETURN new;
END;
$$;

-- 3. Marketplace RLS for public.booking_leads: all registered photographers can view & update leads
DROP POLICY IF EXISTS "booking_leads_admin_select" ON public.booking_leads;
DROP POLICY IF EXISTS "booking_leads_photographer_select" ON public.booking_leads;
CREATE POLICY "booking_leads_photographer_select"
ON public.booking_leads
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'photographer'
  )
  OR EXISTS (
    SELECT 1 FROM public.studio_lead_admins a
    WHERE a.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "booking_leads_admin_update" ON public.booking_leads;
DROP POLICY IF EXISTS "booking_leads_photographer_update" ON public.booking_leads;
CREATE POLICY "booking_leads_photographer_update"
ON public.booking_leads
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'photographer'
  )
  OR EXISTS (
    SELECT 1 FROM public.studio_lead_admins a
    WHERE a.user_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'photographer'
  )
  OR EXISTS (
    SELECT 1 FROM public.studio_lead_admins a
    WHERE a.user_id = auth.uid()
  )
);
