-- Migration: 20261020000000_retention_audit_compliance.sql
-- Description: Day 32 - Data Retention Policies, Expiry Notifications & Compliance Auditing (FEATURE.md §9, CONSTRAINTS.md C-PRIV-03, C-PRIV-04, C-SEC-03, FLOW.md Flow 7/8/9)

-- 1. Add retention_days to events table if not exists
ALTER TABLE public.events
ADD COLUMN IF NOT EXISTS retention_days INT NOT NULL DEFAULT 90;

-- 2. RPC: set_event_retention_policy
-- Updates an event's retention duration (e.g. 7, 30, 60, 90, 180, 365 days)
-- Recomputes expires_at relative to created_at and logs an audit record.
CREATE OR REPLACE FUNCTION public.set_event_retention_policy(
  p_event_id UUID,
  p_retention_days INT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_is_owner BOOLEAN := false;
  v_current_status event_status;
  v_created_at TIMESTAMPTZ;
  v_old_retention_days INT;
  v_old_expires_at TIMESTAMPTZ;
  v_new_expires_at TIMESTAMPTZ;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT public.is_event_owner(p_event_id) INTO v_is_owner;
  IF NOT v_is_owner THEN
    RAISE EXCEPTION 'Access denied: caller is not the owner of event %', p_event_id;
  END IF;

  IF p_retention_days < 1 OR p_retention_days > 365 THEN
    RAISE EXCEPTION 'Invalid retention policy: must be between 1 and 365 days';
  END IF;

  SELECT status, created_at, retention_days, expires_at
  INTO v_current_status, v_created_at, v_old_retention_days, v_old_expires_at
  FROM public.events
  WHERE id = p_event_id;

  IF v_current_status = 'archived' THEN
    RAISE EXCEPTION 'Cannot modify retention policy of an archived event';
  END IF;

  -- Recompute expires_at from created_at
  v_new_expires_at := v_created_at + (p_retention_days || ' days')::interval;

  UPDATE public.events
  SET retention_days = p_retention_days,
      expires_at = v_new_expires_at
  WHERE id = p_event_id;

  -- Record audit log entry
  INSERT INTO public.audit_log (
    event_id,
    actor_id,
    action,
    target_type,
    target_id,
    metadata
  )
  VALUES (
    p_event_id,
    v_user_id,
    'retention_policy_updated',
    'event',
    p_event_id,
    jsonb_build_object(
      'previous_retention_days', v_old_retention_days,
      'new_retention_days', p_retention_days,
      'previous_expires_at', v_old_expires_at,
      'new_expires_at', v_new_expires_at,
      'updated_at', now()
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'event_id', p_event_id,
    'retention_days', p_retention_days,
    'expires_at', v_new_expires_at
  );
END;
$$;

-- 3. RPC: get_audit_log
-- Fetches paginated, filterable audit log entries for an event.
-- Photographer / event owner only.
CREATE OR REPLACE FUNCTION public.get_audit_log(
  p_event_id UUID,
  p_action_filter TEXT DEFAULT NULL,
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
  v_entries JSONB := '[]'::jsonb;
  v_row RECORD;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT public.is_event_owner(p_event_id) INTO v_is_owner;
  IF NOT v_is_owner THEN
    RAISE EXCEPTION 'Access denied: caller is not the owner of event %', p_event_id;
  END IF;

  v_limit := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200);
  v_offset := GREATEST(COALESCE(p_offset, 0), 0);

  -- Total count query
  SELECT COUNT(*) INTO v_total_count
  FROM public.audit_log al
  WHERE al.event_id = p_event_id
    AND (p_action_filter IS NULL OR p_action_filter = '' OR al.action = p_action_filter);

  -- Fetch rows
  FOR v_row IN
    SELECT
      al.id,
      al.event_id,
      al.actor_id,
      al.action,
      al.target_type,
      al.target_id,
      al.metadata,
      al.created_at,
      p.display_name AS actor_name,
      p.avatar_url AS actor_avatar,
      p.role AS actor_role
    FROM public.audit_log al
    LEFT JOIN public.profiles p ON al.actor_id = p.id
    WHERE al.event_id = p_event_id
      AND (p_action_filter IS NULL OR p_action_filter = '' OR al.action = p_action_filter)
    ORDER BY al.created_at DESC
    LIMIT v_limit OFFSET v_offset
  LOOP
    v_entries := v_entries || jsonb_build_object(
      'id', v_row.id,
      'event_id', v_row.event_id,
      'actor_id', v_row.actor_id,
      'actor_name', COALESCE(v_row.actor_name, 'System'),
      'actor_avatar', v_row.actor_avatar,
      'actor_role', COALESCE(v_row.actor_role, 'photographer'),
      'action', v_row.action,
      'target_type', v_row.target_type,
      'target_id', v_row.target_id,
      'metadata', COALESCE(v_row.metadata, '{}'::jsonb),
      'created_at', v_row.created_at
    );
  END LOOP;

  RETURN jsonb_build_object(
    'entries', v_entries,
    'total_count', v_total_count,
    'event_id', p_event_id
  );
END;
$$;

-- 4. RPC: get_event_compliance_summary
-- Generates an aggregate compliance & governance scorecard for an event (DPDP compliance audit).
CREATE OR REPLACE FUNCTION public.get_event_compliance_summary(
  p_event_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_is_owner BOOLEAN := false;
  v_event RECORD;
  v_total_members INT := 0;
  v_consents_granted INT := 0;
  v_consents_withdrawn INT := 0;
  v_matches_auto INT := 0;
  v_matches_accepted INT := 0;
  v_matches_rejected INT := 0;
  v_matches_review INT := 0;
  v_photos_total INT := 0;
  v_faces_total INT := 0;
  v_audit_events_count INT := 0;
  v_days_remaining INT := 0;
  v_hours_remaining INT := 0;
  v_is_expired BOOLEAN := false;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT public.is_event_owner(p_event_id) INTO v_is_owner;
  IF NOT v_is_owner THEN
    RAISE EXCEPTION 'Access denied: caller is not the owner of event %', p_event_id;
  END IF;

  SELECT id, name, status, retention_days, expires_at, created_at
  INTO v_event
  FROM public.events
  WHERE id = p_event_id;

  IF v_event.id IS NULL THEN
    RAISE EXCEPTION 'Event % not found', p_event_id;
  END IF;

  -- Compute expiration delta
  IF v_event.expires_at IS NOT NULL THEN
    IF v_event.expires_at <= now() THEN
      v_is_expired := true;
      v_days_remaining := 0;
      v_hours_remaining := 0;
    ELSE
      v_days_remaining := GREATEST(0, EXTRACT(DAY FROM (v_event.expires_at - now()))::int);
      v_hours_remaining := GREATEST(0, EXTRACT(EPOCH FROM (v_event.expires_at - now()))::int / 3600);
    END IF;
  END IF;

  -- Aggregations
  SELECT COUNT(*) INTO v_total_members
  FROM public.event_members
  WHERE event_id = p_event_id;

  SELECT COUNT(*) INTO v_consents_granted
  FROM public.consents
  WHERE event_id = p_event_id;

  SELECT COUNT(*) INTO v_consents_withdrawn
  FROM public.consents
  WHERE event_id = p_event_id AND withdrawn_at IS NOT NULL;

  SELECT
    COUNT(*) FILTER (WHERE status = 'auto') AS cnt_auto,
    COUNT(*) FILTER (WHERE status = 'accepted') AS cnt_acc,
    COUNT(*) FILTER (WHERE status = 'rejected') AS cnt_rej,
    COUNT(*) FILTER (WHERE status = 'review') AS cnt_rev
  INTO v_matches_auto, v_matches_accepted, v_matches_rejected, v_matches_review
  FROM public.matches
  WHERE event_id = p_event_id;

  SELECT COUNT(*) INTO v_photos_total
  FROM public.photos
  WHERE event_id = p_event_id;

  SELECT COUNT(*) INTO v_faces_total
  FROM public.faces
  WHERE event_id = p_event_id;

  SELECT COUNT(*) INTO v_audit_events_count
  FROM public.audit_log
  WHERE event_id = p_event_id;

  RETURN jsonb_build_object(
    'event_id', p_event_id,
    'event_name', v_event.name,
    'status', v_event.status,
    'retention_days', v_event.retention_days,
    'expires_at', v_event.expires_at,
    'created_at', v_event.created_at,
    'days_remaining', v_days_remaining,
    'hours_remaining', v_hours_remaining,
    'is_expired', v_is_expired,
    'total_members', v_total_members,
    'consents_granted', v_consents_granted,
    'consents_withdrawn', v_consents_withdrawn,
    'matches_auto', v_matches_auto,
    'matches_accepted', v_matches_accepted,
    'matches_rejected', v_matches_rejected,
    'matches_review', v_matches_review,
    'photos_total', v_photos_total,
    'faces_total', v_faces_total,
    'audit_events_count', v_audit_events_count
  );
END;
$$;

-- 5. RPC: get_upcoming_expiries
-- Returns events approaching expiration within p_days_threshold (default 7 days).
-- Visible to event owners (photographers) and active members (guests).
CREATE OR REPLACE FUNCTION public.get_upcoming_expiries(
  p_days_threshold INT DEFAULT 7
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_threshold INT;
  v_results JSONB := '[]'::jsonb;
  v_rec RECORD;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  v_threshold := LEAST(GREATEST(COALESCE(p_days_threshold, 7), 1), 60);

  FOR v_rec IN
    SELECT
      e.id AS event_id,
      e.name AS event_name,
      e.status,
      e.expires_at,
      e.retention_days,
      CASE
        WHEN e.owner_id = v_user_id THEN 'owner'
        ELSE 'member'
      END AS user_role,
      GREATEST(0, EXTRACT(DAY FROM (e.expires_at - now()))::int) AS days_remaining,
      GREATEST(0, EXTRACT(EPOCH FROM (e.expires_at - now()))::int / 3600) AS hours_remaining,
      (e.expires_at <= now()) AS is_expired
    FROM public.events e
    WHERE e.status != 'archived'
      AND e.expires_at IS NOT NULL
      AND e.expires_at <= (now() + (v_threshold || ' days')::interval)
      AND (
        e.owner_id = v_user_id
        OR EXISTS (
          SELECT 1 FROM public.event_members em
          WHERE em.event_id = e.id
            AND em.user_id = v_user_id
            AND em.status = 'active'
        )
      )
    ORDER BY e.expires_at ASC
  LOOP
    v_results := v_results || jsonb_build_object(
      'event_id', v_rec.event_id,
      'event_name', v_rec.event_name,
      'status', v_rec.status,
      'user_role', v_rec.user_role,
      'expires_at', v_rec.expires_at,
      'retention_days', v_rec.retention_days,
      'days_remaining', v_rec.days_remaining,
      'hours_remaining', v_rec.hours_remaining,
      'is_expired', v_rec.is_expired
    );
  END LOOP;

  RETURN jsonb_build_object(
    'upcoming_expiries', v_results,
    'count', jsonb_array_length(v_results)
  );
END;
$$;

-- 6. RPC: export_audit_trail
-- Exports complete chronological audit logs for legal/compliance records (DPDP Article 8 & Accountability).
CREATE OR REPLACE FUNCTION public.export_audit_trail(
  p_event_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_is_owner BOOLEAN := false;
  v_entries JSONB := '[]'::jsonb;
  v_event_name TEXT;
  v_row RECORD;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT public.is_event_owner(p_event_id) INTO v_is_owner;
  IF NOT v_is_owner THEN
    RAISE EXCEPTION 'Access denied: caller is not the owner of event %', p_event_id;
  END IF;

  SELECT name INTO v_event_name FROM public.events WHERE id = p_event_id;

  FOR v_row IN
    SELECT
      al.id,
      al.action,
      al.target_type,
      al.target_id,
      al.metadata,
      al.created_at,
      COALESCE(p.display_name, 'System') AS actor_name,
      COALESCE(p.role::text, 'system') AS actor_role
    FROM public.audit_log al
    LEFT JOIN public.profiles p ON al.actor_id = p.id
    WHERE al.event_id = p_event_id
    ORDER BY al.created_at ASC
  LOOP
    v_entries := v_entries || jsonb_build_object(
      'audit_id', v_row.id,
      'timestamp', v_row.created_at,
      'actor', v_row.actor_name,
      'actor_role', v_row.actor_role,
      'action', v_row.action,
      'target_type', v_row.target_type,
      'target_id', v_row.target_id,
      'metadata', v_row.metadata
    );
  END LOOP;

  RETURN jsonb_build_object(
    'event_id', p_event_id,
    'event_name', v_event_name,
    'export_timestamp', now(),
    'exported_by', v_user_id,
    'total_entries', jsonb_array_length(v_entries),
    'audit_entries', v_entries
  );
END;
$$;
