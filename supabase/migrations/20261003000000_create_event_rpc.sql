-- Migration: 20261003000000_create_event_rpc.sql
-- Description: Day 4 - Event creation RPC with secure join code generation and SHA-256 hashing

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Helper function to generate an unambiguous 8-character join code
CREATE OR REPLACE FUNCTION public.generate_join_code()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  chars TEXT := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; -- 32 unambiguous chars (no 0/O, 1/I)
  result TEXT := '';
  i INTEGER;
  byte_val INTEGER;
BEGIN
  FOR i IN 1..8 LOOP
    byte_val := get_byte(gen_random_bytes(1), 0);
    result := result || substr(chars, (byte_val % 32) + 1, 1);
  END LOOP;
  RETURN result;
END;
$$;

-- 2. Secure RPC to create an event
-- Generates an 8-character code, computes SHA-256, stores ONLY the hash,
-- and returns the plain code once to the photographer.
CREATE OR REPLACE FUNCTION public.create_event(
  p_name TEXT,
  p_event_date DATE DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  name TEXT,
  event_date DATE,
  code_expires_at TIMESTAMPTZ,
  plain_code TEXT,
  status event_status,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_plain_code TEXT;
  v_code_hash TEXT;
  v_code_expires TIMESTAMPTZ;
  v_event_expires TIMESTAMPTZ;
  v_event_id UUID;
  v_created_at TIMESTAMPTZ;
  v_status event_status := 'active';
BEGIN
  -- Authenticate caller
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Ensure unique join code hash
  LOOP
    v_plain_code := public.generate_join_code();
    v_code_hash := encode(digest(v_plain_code, 'sha256'), 'hex');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.events WHERE join_code_hash = v_code_hash);
  END LOOP;

  -- Expiry logic: default 30 days or event_date + 7 days
  IF p_event_date IS NOT NULL THEN
    v_code_expires := GREATEST(now() + INTERVAL '30 days', (p_event_date + INTERVAL '7 days')::TIMESTAMPTZ);
    v_event_expires := (p_event_date + INTERVAL '90 days')::TIMESTAMPTZ;
  ELSE
    v_code_expires := now() + INTERVAL '30 days';
    v_event_expires := now() + INTERVAL '90 days';
  END IF;

  -- Insert event record
  INSERT INTO public.events (
    owner_id,
    name,
    event_date,
    join_code_hash,
    code_expires_at,
    status,
    expires_at
  ) VALUES (
    v_user_id,
    p_name,
    p_event_date,
    v_code_hash,
    v_code_expires,
    v_status,
    v_event_expires
  )
  RETURNING public.events.id, public.events.created_at
  INTO v_event_id, v_created_at;

  -- Return created record with plain code (returned once only)
  RETURN QUERY
  SELECT
    v_event_id,
    p_name,
    p_event_date,
    v_code_expires,
    v_plain_code,
    v_status,
    v_created_at;
END;
$$;
