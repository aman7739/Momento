-- Migration: 20261217000000_booking_leads.sql
-- Description: Real public inquiry form persistence (public.booking_leads) with strict
-- C-SEC-03 RLS isolation (only designated studio_lead_admins can read/update leads;
-- public submissions go strictly through validated SECURITY DEFINER RPC submit_booking_lead).

-- 1. Studio lead admins table (controls which authenticated owners can view public leads)
CREATE TABLE IF NOT EXISTS public.studio_lead_admins (
  user_id    UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.studio_lead_admins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "studio_lead_admins_self_select" ON public.studio_lead_admins;
CREATE POLICY "studio_lead_admins_self_select"
ON public.studio_lead_admins
FOR SELECT
TO authenticated
USING (user_id = auth.uid());

-- 2. Booking leads table
CREATE TABLE IF NOT EXISTS public.booking_leads (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name             TEXT NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 120),
  email                 TEXT CHECK (email IS NULL OR char_length(email) <= 254),
  phone_country_code    TEXT NOT NULL DEFAULT '+91' CHECK (char_length(phone_country_code) BETWEEN 2 AND 8),
  phone_number          TEXT NOT NULL CHECK (char_length(trim(phone_number)) BETWEEN 6 AND 24),
  whatsapp_country_code TEXT CHECK (whatsapp_country_code IS NULL OR char_length(whatsapp_country_code) BETWEEN 2 AND 8),
  whatsapp_number       TEXT CHECK (whatsapp_number IS NULL OR char_length(trim(whatsapp_number)) BETWEEN 6 AND 24),
  same_as_phone         BOOLEAN NOT NULL DEFAULT true,
  event_location        TEXT NOT NULL CHECK (char_length(trim(event_location)) BETWEEN 2 AND 160),
  event_date_text       TEXT NOT NULL CHECK (char_length(trim(event_date_text)) BETWEEN 2 AND 80),
  event_type            TEXT NOT NULL CHECK (char_length(trim(event_type)) BETWEEN 2 AND 80),
  price_range           TEXT NOT NULL CHECK (char_length(trim(price_range)) BETWEEN 2 AND 80),
  status                TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'booked', 'archived')),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_booking_leads_created_at
  ON public.booking_leads (created_at DESC);

ALTER TABLE public.booking_leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "booking_leads_admin_select" ON public.booking_leads;
CREATE POLICY "booking_leads_admin_select"
ON public.booking_leads
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.studio_lead_admins a
    WHERE a.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "booking_leads_admin_update" ON public.booking_leads;
CREATE POLICY "booking_leads_admin_update"
ON public.booking_leads
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.studio_lead_admins a
    WHERE a.user_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.studio_lead_admins a
    WHERE a.user_id = auth.uid()
  )
);

-- 3. Public submission RPC: submit_booking_lead (callable by anon and authenticated)
CREATE OR REPLACE FUNCTION public.submit_booking_lead(
  p_full_name             TEXT,
  p_phone_country_code    TEXT,
  p_phone_number          TEXT,
  p_same_as_phone         BOOLEAN DEFAULT true,
  p_whatsapp_country_code TEXT DEFAULT NULL,
  p_whatsapp_number       TEXT DEFAULT NULL,
  p_email                 TEXT DEFAULT NULL,
  p_event_location        TEXT DEFAULT '',
  p_event_date_text       TEXT DEFAULT '',
  p_event_type            TEXT DEFAULT '',
  p_price_range           TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name             TEXT;
  v_email            TEXT;
  v_phone_cc         TEXT;
  v_phone_digits     TEXT;
  v_wa_cc            TEXT;
  v_wa_digits        TEXT;
  v_location         TEXT;
  v_date_text        TEXT;
  v_event_type       TEXT;
  v_price_range      TEXT;
  v_lead_id          UUID;
  v_recent_burst     INT;
BEGIN
  v_name        := left(trim(COALESCE(p_full_name, '')), 120);
  v_email       := NULLIF(lower(trim(COALESCE(p_email, ''))), '');
  v_phone_cc    := left(trim(COALESCE(p_phone_country_code, '+91')), 8);
  v_phone_digits := regexp_replace(COALESCE(p_phone_number, ''), '[^0-9]', '', 'g');
  v_location    := left(trim(COALESCE(p_event_location, '')), 160);
  v_date_text   := left(trim(COALESCE(p_event_date_text, '')), 80);
  v_event_type  := left(trim(COALESCE(p_event_type, '')), 80);
  v_price_range := left(trim(COALESCE(p_price_range, '')), 80);

  IF char_length(v_name) < 2 THEN
    RAISE EXCEPTION 'Please enter your name (at least 2 characters)';
  END IF;

  IF v_email IS NOT NULL AND v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Please enter a valid email address or leave email blank';
  END IF;

  IF char_length(v_phone_digits) < 7 OR char_length(v_phone_digits) > 15 THEN
    RAISE EXCEPTION 'Please enter a valid contact phone number (7 to 15 digits)';
  END IF;

  IF v_phone_cc !~ '^\+[0-9]{1,5}$' THEN
    v_phone_cc := '+91';
  END IF;

  IF COALESCE(p_same_as_phone, true) THEN
    v_wa_cc     := v_phone_cc;
    v_wa_digits := v_phone_digits;
  ELSE
    v_wa_cc     := left(trim(COALESCE(p_whatsapp_country_code, v_phone_cc)), 8);
    IF v_wa_cc !~ '^\+[0-9]{1,5}$' THEN
      v_wa_cc := v_phone_cc;
    END IF;
    v_wa_digits := regexp_replace(COALESCE(p_whatsapp_number, ''), '[^0-9]', '', 'g');
    IF v_wa_digits = '' THEN
      v_wa_cc     := v_phone_cc;
      v_wa_digits := v_phone_digits;
    ELSIF char_length(v_wa_digits) < 7 OR char_length(v_wa_digits) > 15 THEN
      RAISE EXCEPTION 'Please enter a valid WhatsApp number (7 to 15 digits)';
    END IF;
  END IF;

  IF char_length(v_location) < 2 THEN
    RAISE EXCEPTION 'Please enter the event location (city or venue)';
  END IF;

  IF char_length(v_date_text) < 2 THEN
    RAISE EXCEPTION 'Please enter the event date or month';
  END IF;

  IF char_length(v_event_type) < 2 THEN
    RAISE EXCEPTION 'Please select an event type';
  END IF;

  IF char_length(v_price_range) < 2 THEN
    RAISE EXCEPTION 'Please select a budget / price range';
  END IF;

  -- Simple anti-spam rate guard: reject identical repeat phone submission within 10 minutes
  SELECT COUNT(*) INTO v_recent_burst
  FROM public.booking_leads
  WHERE phone_number = v_phone_digits
    AND created_at > now() - interval '10 minutes';

  IF v_recent_burst >= 3 THEN
    RAISE EXCEPTION 'Too many inquiries from this phone number. Please try again in a few minutes.';
  END IF;

  INSERT INTO public.booking_leads (
    full_name,
    email,
    phone_country_code,
    phone_number,
    whatsapp_country_code,
    whatsapp_number,
    same_as_phone,
    event_location,
    event_date_text,
    event_type,
    price_range
  )
  VALUES (
    v_name,
    v_email,
    v_phone_cc,
    v_phone_digits,
    v_wa_cc,
    v_wa_digits,
    COALESCE(p_same_as_phone, true),
    v_location,
    v_date_text,
    v_event_type,
    v_price_range
  )
  RETURNING id INTO v_lead_id;

  RETURN jsonb_build_object(
    'success', true,
    'lead_id', v_lead_id,
    'status', 'new'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_booking_lead(
  TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.submit_booking_lead(
  TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) TO anon, authenticated;

REVOKE ALL ON TABLE public.studio_lead_admins FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.studio_lead_admins TO authenticated;

REVOKE ALL ON TABLE public.booking_leads FROM PUBLIC, anon;
GRANT SELECT, UPDATE (status) ON TABLE public.booking_leads TO authenticated;
