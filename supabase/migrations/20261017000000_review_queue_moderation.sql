-- Migration: 20261017000000_review_queue_moderation.sql
-- Description: Day 29 - Photographer review queue RPCs, match moderation, audit logging, and RLS policies (FLOW.md Flow 7, FEATURE.md §8, ARCHITECTURE.md §2.2)

-- 1. AUDIT LOG TABLE
-- Records moderation actions, photographer review decisions, and lifecycle changes
CREATE TABLE IF NOT EXISTS public.audit_log (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id    UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  actor_id    UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action      TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id   UUID,
  metadata    JSONB DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for audit_log
CREATE INDEX IF NOT EXISTS idx_audit_log_event_id ON public.audit_log(event_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_actor_id ON public.audit_log(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON public.audit_log(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_log_target ON public.audit_log(target_type, target_id);

-- Row Level Security for audit_log
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Event owners (photographers) can read audit logs for their events
DROP POLICY IF EXISTS "audit_log_owner_select" ON public.audit_log;
CREATE POLICY "audit_log_owner_select"
  ON public.audit_log FOR SELECT
  TO authenticated
  USING (public.is_event_owner(event_id));

-- 2. RPC: get_review_queue
-- Fetches uncertain matches in 'review' status for an event with face bounding boxes, photo metadata, and guest info.
-- Strictly accessible only by the verified event owner (photographer).
CREATE OR REPLACE FUNCTION public.get_review_queue(
  p_event_id UUID,
  p_limit INT DEFAULT 50,
  p_offset INT DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_is_owner BOOLEAN := false;
  v_limit INT;
  v_offset INT;
  v_total_count INT := 0;
  v_items JSONB := '[]'::jsonb;
  v_record RECORD;
BEGIN
  -- Authenticate caller
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Verify caller is the verified event owner
  SELECT public.is_event_owner(p_event_id) INTO v_is_owner;
  IF NOT v_is_owner THEN
    RAISE EXCEPTION 'Access denied: caller is not the owner of event %', p_event_id;
  END IF;

  -- Normalize pagination bounds
  v_limit := COALESCE(p_limit, 50);
  IF v_limit < 1 THEN
    v_limit := 50;
  ELSIF v_limit > 100 THEN
    v_limit := 100;
  END IF;

  v_offset := COALESCE(p_offset, 0);
  IF v_offset < 0 THEN
    v_offset := 0;
  END IF;

  -- Count total pending review matches
  SELECT COUNT(*) INTO v_total_count
  FROM public.matches m
  WHERE m.event_id = p_event_id
    AND m.status = 'review';

  -- Retrieve review items ordered by similarity DESC
  FOR v_record IN
    SELECT
      m.id AS match_id,
      m.photo_id,
      m.face_id,
      m.enrollment_id,
      m.similarity,
      m.status::text AS match_status,
      m.created_at AS match_created_at,
      p.storage_path,
      COALESCE(p.thumbnail_path, 'thumbs/' || p_event_id::text || '/' || p.id::text || '.webp') AS thumbnail_path,
      p.width AS photo_width,
      p.height AS photo_height,
      f.bbox AS face_bbox,
      f.quality_score AS face_quality,
      e.user_id AS guest_user_id,
      COALESCE(pr.display_name, 'Guest') AS guest_name,
      pr.avatar_url AS guest_avatar_url
    FROM public.matches m
    JOIN public.photos p ON p.id = m.photo_id
    JOIN public.faces f ON f.id = m.face_id
    JOIN public.enrollments e ON e.id = m.enrollment_id
    LEFT JOIN public.profiles pr ON pr.id = e.user_id
    WHERE m.event_id = p_event_id
      AND m.status = 'review'
    ORDER BY m.similarity DESC, m.created_at ASC
    LIMIT v_limit OFFSET v_offset
  LOOP
    v_items := v_items || jsonb_build_array(
      jsonb_build_object(
        'match_id', v_record.match_id,
        'photo_id', v_record.photo_id,
        'face_id', v_record.face_id,
        'enrollment_id', v_record.enrollment_id,
        'guest_user_id', v_record.guest_user_id,
        'guest_name', v_record.guest_name,
        'guest_avatar_url', v_record.guest_avatar_url,
        'similarity', v_record.similarity,
        'status', v_record.match_status,
        'created_at', v_record.match_created_at,
        'storage_path', v_record.storage_path,
        'thumbnail_path', v_record.thumbnail_path,
        'photo_width', v_record.photo_width,
        'photo_height', v_record.photo_height,
        'face_bbox', v_record.face_bbox,
        'face_quality', v_record.face_quality
      )
    );
  END LOOP;

  RETURN jsonb_build_object(
    'items', v_items,
    'total_count', v_total_count,
    'event_id', p_event_id
  );
END;
$$;

-- 3. RPC: moderate_match
-- Executes photographer accept or reject moderation on a match.
-- Records action in audit_log and transitions match status.
CREATE OR REPLACE FUNCTION public.moderate_match(
  p_match_id UUID,
  p_action TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_match RECORD;
  v_is_owner BOOLEAN := false;
  v_new_status match_status;
  v_audit_action TEXT;
BEGIN
  -- Authenticate caller
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Validate action argument
  IF p_action = 'accept' THEN
    v_new_status := 'accepted'::match_status;
    v_audit_action := 'match_accepted';
  ELSIF p_action = 'reject' THEN
    v_new_status := 'rejected'::match_status;
    v_audit_action := 'match_rejected';
  ELSE
    RAISE EXCEPTION 'Invalid moderation action: %. Allowed actions: accept, reject', p_action;
  END IF;

  -- Retrieve match details
  SELECT m.id, m.event_id, m.photo_id, m.face_id, m.enrollment_id, m.similarity, m.status, m.source
  INTO v_match
  FROM public.matches m
  WHERE m.id = p_match_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match % not found', p_match_id;
  END IF;

  -- Verify caller is the event owner
  SELECT public.is_event_owner(v_match.event_id) INTO v_is_owner;
  IF NOT v_is_owner THEN
    RAISE EXCEPTION 'Access denied: caller is not the owner of event %', v_match.event_id;
  END IF;

  -- Update match record
  UPDATE public.matches
  SET
    status = v_new_status,
    source = 'photographer'
  WHERE id = p_match_id;

  -- Record audit trail
  INSERT INTO public.audit_log (
    event_id,
    actor_id,
    action,
    target_type,
    target_id,
    metadata
  )
  VALUES (
    v_match.event_id,
    v_user_id,
    v_audit_action,
    'match',
    p_match_id,
    jsonb_build_object(
      'previous_status', v_match.status,
      'new_status', v_new_status,
      'similarity', v_match.similarity,
      'source', 'photographer',
      'photo_id', v_match.photo_id,
      'enrollment_id', v_match.enrollment_id,
      'notes', p_notes
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'match_id', p_match_id,
    'status', v_new_status::text,
    'source', 'photographer'
  );
END;
$$;

-- 4. RPC: get_review_queue_count
-- Quick counter for pending review matches in an event
CREATE OR REPLACE FUNCTION public.get_review_queue_count(
  p_event_id UUID
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_is_owner BOOLEAN := false;
  v_count INT := 0;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT public.is_event_owner(p_event_id) INTO v_is_owner;
  IF NOT v_is_owner THEN
    RAISE EXCEPTION 'Access denied: caller is not the owner of event %', p_event_id;
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM public.matches
  WHERE event_id = p_event_id
    AND status = 'review';

  RETURN v_count;
END;
$$;
