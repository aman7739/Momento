-- Migration: 20261004000000_join_flow_rls.sql
-- Description: Day 5 - Helper security functions, join_event & member approval RPCs, and RLS policies

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. SECURITY DEFINER HELPER FUNCTIONS
CREATE OR REPLACE FUNCTION public.is_event_owner(eid UUID)
RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.events WHERE id = eid AND owner_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_event_member(eid UUID)
RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.event_members
    WHERE event_id = eid AND user_id = auth.uid() AND status = 'active'
  );
$$;

-- 2. JOIN EVENT RPC (with rate limiting and code hashing)
CREATE OR REPLACE FUNCTION public.join_event(p_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_clean_code TEXT;
  v_code_hash TEXT;
  v_recent_failures INT;
  v_event RECORD;
  v_membership RECORD;
BEGIN
  -- Authenticate caller
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Rate limit check: Max 5 failed attempts in past 10 minutes
  SELECT count(*) INTO v_recent_failures
  FROM public.join_attempts
  WHERE user_id = v_user_id
    AND attempted_at > (now() - INTERVAL '10 minutes')
    AND success = false;

  IF v_recent_failures >= 5 THEN
    RAISE EXCEPTION 'Too many failed join attempts. Please try again in 10 minutes.';
  END IF;

  -- Clean & hash input code
  v_clean_code := upper(trim(p_code));
  IF length(v_clean_code) != 8 THEN
    INSERT INTO public.join_attempts (user_id, attempted_at, success)
    VALUES (v_user_id, now(), false);
    RAISE EXCEPTION 'Invalid or expired event code';
  END IF;

  v_code_hash := encode(digest(v_clean_code, 'sha256'), 'hex');

  -- Lookup active event
  SELECT id, owner_id, name, status, code_expires_at INTO v_event
  FROM public.events
  WHERE join_code_hash = v_code_hash
    AND status = 'active'
    AND (code_expires_at IS NULL OR code_expires_at > now());

  IF v_event.id IS NULL THEN
    INSERT INTO public.join_attempts (user_id, attempted_at, success)
    VALUES (v_user_id, now(), false);
    RAISE EXCEPTION 'Invalid or expired event code';
  END IF;

  -- Prevent photographer from joining their own event as guest
  IF v_event.owner_id = v_user_id THEN
    RAISE EXCEPTION 'You are the photographer of this event';
  END IF;

  -- Record successful attempt
  INSERT INTO public.join_attempts (user_id, event_id, attempted_at, success)
  VALUES (v_user_id, v_event.id, now(), true);

  -- Check existing membership
  SELECT id, status INTO v_membership
  FROM public.event_members
  WHERE event_id = v_event.id AND user_id = v_user_id;

  IF v_membership.id IS NOT NULL THEN
    IF v_membership.status = 'active' THEN
      RETURN jsonb_build_object(
        'event_id', v_event.id,
        'event_name', v_event.name,
        'status', 'active',
        'message', 'You are already an active member of this event.'
      );
    ELSIF v_membership.status = 'revoked' THEN
      RAISE EXCEPTION 'Access to this event has been revoked';
    ELSE
      RETURN jsonb_build_object(
        'event_id', v_event.id,
        'event_name', v_event.name,
        'status', v_membership.status,
        'message', 'Your request to join is already pending photographer approval.'
      );
    END IF;
  END IF;

  -- Insert pending membership
  INSERT INTO public.event_members (event_id, user_id, status)
  VALUES (v_event.id, v_user_id, 'pending');

  RETURN jsonb_build_object(
    'event_id', v_event.id,
    'event_name', v_event.name,
    'status', 'pending',
    'message', 'Join request submitted! Awaiting photographer approval.'
  );
END;
$$;

-- 3. PHOTOGRAPHER APPROVAL & REJECTION RPCS
CREATE OR REPLACE FUNCTION public.approve_member(p_member_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_id UUID;
BEGIN
  SELECT event_id INTO v_event_id
  FROM public.event_members
  WHERE id = p_member_id;

  IF v_event_id IS NULL THEN
    RAISE EXCEPTION 'Membership not found';
  END IF;

  IF NOT public.is_event_owner(v_event_id) THEN
    RAISE EXCEPTION 'Only the event photographer can approve members';
  END IF;

  UPDATE public.event_members
  SET status = 'active'
  WHERE id = p_member_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_member(p_member_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_id UUID;
BEGIN
  SELECT event_id INTO v_event_id
  FROM public.event_members
  WHERE id = p_member_id;

  IF v_event_id IS NULL THEN
    RAISE EXCEPTION 'Membership not found';
  END IF;

  IF NOT public.is_event_owner(v_event_id) THEN
    RAISE EXCEPTION 'Only the event photographer can reject members';
  END IF;

  UPDATE public.event_members
  SET status = 'revoked'
  WHERE id = p_member_id;
END;
$$;

-- 4. ROW LEVEL SECURITY POLICIES

-- PROFILES
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT
  USING (id = auth.uid());

CREATE POLICY "profiles_select_by_photographer"
  ON public.profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.event_members em
      JOIN public.events e ON e.id = em.event_id
      WHERE em.user_id = profiles.id AND e.owner_id = auth.uid()
    )
  );

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- EVENTS
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "events_owner_all"
  ON public.events FOR ALL
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "events_member_select"
  ON public.events FOR SELECT
  USING (public.is_event_member(id));

-- EVENT MEMBERS
ALTER TABLE public.event_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "event_members_owner_all"
  ON public.event_members FOR ALL
  USING (public.is_event_owner(event_id))
  WITH CHECK (public.is_event_owner(event_id));

CREATE POLICY "event_members_self_select"
  ON public.event_members FOR SELECT
  USING (user_id = auth.uid());

-- CONSENTS
ALTER TABLE public.consents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "consents_self_all"
  ON public.consents FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- JOIN ATTEMPTS
ALTER TABLE public.join_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "join_attempts_self_all"
  ON public.join_attempts FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
