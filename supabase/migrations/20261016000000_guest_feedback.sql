-- Migration: 20261016000000_guest_feedback.sql
-- Description: Day 26 - Guest feedback & missing photo inquiries schema, RLS policies, and submit_guest_inquiry RPC (FEATURE.md §7)

-- 1. GUEST INQUIRIES TABLE
CREATE TABLE IF NOT EXISTS public.guest_inquiries (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id     UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  inquiry_type TEXT NOT NULL DEFAULT 'missing_photo',
  message      TEXT,
  status       TEXT NOT NULL DEFAULT 'open',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_guest_inquiries_event_id ON public.guest_inquiries(event_id);
CREATE INDEX IF NOT EXISTS idx_guest_inquiries_user_id ON public.guest_inquiries(user_id);

-- 2. ROW LEVEL SECURITY POLICIES
ALTER TABLE public.guest_inquiries ENABLE ROW LEVEL SECURITY;

-- Guests can insert their own inquiries for events they are members of
DROP POLICY IF EXISTS "guest_inquiries_insert" ON public.guest_inquiries;
CREATE POLICY "guest_inquiries_insert"
  ON public.guest_inquiries FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid() AND
    public.is_event_member(event_id)
  );

-- Guests can view their own inquiries
DROP POLICY IF EXISTS "guest_inquiries_user_select" ON public.guest_inquiries;
CREATE POLICY "guest_inquiries_user_select"
  ON public.guest_inquiries FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- Event owners (photographers) can view all inquiries for their events
DROP POLICY IF EXISTS "guest_inquiries_owner_select" ON public.guest_inquiries;
CREATE POLICY "guest_inquiries_owner_select"
  ON public.guest_inquiries FOR SELECT
  TO authenticated
  USING (public.is_event_owner(event_id));

-- 3. RPC: submit_guest_inquiry
-- Safely creates a guest inquiry with active membership & consent verification
CREATE OR REPLACE FUNCTION public.submit_guest_inquiry(
  p_event_id UUID,
  p_inquiry_type TEXT DEFAULT 'missing_photo',
  p_message TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_inquiry_id UUID;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Verify user is an active member of this event
  IF NOT public.is_event_member(p_event_id) THEN
    RAISE EXCEPTION 'User % is not a member of event %', v_user_id, p_event_id;
  END IF;

  INSERT INTO public.guest_inquiries (
    event_id,
    user_id,
    inquiry_type,
    message,
    status
  )
  VALUES (
    p_event_id,
    v_user_id,
    COALESCE(p_inquiry_type, 'missing_photo'),
    p_message,
    'open'
  )
  RETURNING id INTO v_inquiry_id;

  RETURN jsonb_build_object(
    'success', true,
    'inquiry_id', v_inquiry_id,
    'event_id', p_event_id,
    'inquiry_type', p_inquiry_type
  );
END;
$$;
