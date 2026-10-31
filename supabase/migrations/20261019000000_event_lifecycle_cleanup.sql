-- Migration: 20261019000000_event_lifecycle_cleanup.sql
-- Description: Day 31 - Event lifecycle (close, reopen, archive, expiry automation) and background cleanup job (FLOW.md Flow 9, FEATURE.md §2 & §9, DATA.md §2.4 & §5)

-- 1. RPC: close_event
-- Manually closes an event by the photographer (event owner).
-- Once closed, no new guests may join and no new photos may be uploaded.
-- Existing members can still view and download their matched photos.
CREATE OR REPLACE FUNCTION public.close_event(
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
  v_current_status event_status;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT public.is_event_owner(p_event_id) INTO v_is_owner;
  IF NOT v_is_owner THEN
    RAISE EXCEPTION 'Access denied: caller is not the owner of event %', p_event_id;
  END IF;

  SELECT status INTO v_current_status
  FROM public.events
  WHERE id = p_event_id;

  IF v_current_status = 'archived' THEN
    RAISE EXCEPTION 'Cannot close an archived event';
  END IF;

  UPDATE public.events
  SET status = 'closed'
  WHERE id = p_event_id;

  -- Record in audit_log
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
    'event_closed',
    'event',
    p_event_id,
    jsonb_build_object(
      'previous_status', v_current_status,
      'new_status', 'closed',
      'closed_at', now()
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'event_id', p_event_id,
    'status', 'closed'
  );
END;
$$;

-- 2. RPC: reopen_event
-- Reopens a closed event back to 'active' status.
CREATE OR REPLACE FUNCTION public.reopen_event(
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
  v_current_status event_status;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT public.is_event_owner(p_event_id) INTO v_is_owner;
  IF NOT v_is_owner THEN
    RAISE EXCEPTION 'Access denied: caller is not the owner of event %', p_event_id;
  END IF;

  SELECT status INTO v_current_status
  FROM public.events
  WHERE id = p_event_id;

  IF v_current_status = 'archived' THEN
    RAISE EXCEPTION 'Cannot reopen an archived event';
  END IF;

  UPDATE public.events
  SET status = 'active'
  WHERE id = p_event_id;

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
    'event_reopened',
    'event',
    p_event_id,
    jsonb_build_object(
      'previous_status', v_current_status,
      'new_status', 'active',
      'reopened_at', now()
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'event_id', p_event_id,
    'status', 'active'
  );
END;
$$;

-- 3. RPC: archive_event
-- Transitions event to 'archived' and enqueues a background cleanup job in public.jobs (FLOW.md Flow 9).
CREATE OR REPLACE FUNCTION public.archive_event(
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
  v_current_status event_status;
  v_job_id UUID;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT public.is_event_owner(p_event_id) INTO v_is_owner;
  IF NOT v_is_owner THEN
    RAISE EXCEPTION 'Access denied: caller is not the owner of event %', p_event_id;
  END IF;

  SELECT status INTO v_current_status
  FROM public.events
  WHERE id = p_event_id;

  IF v_current_status = 'archived' THEN
    RETURN jsonb_build_object(
      'success', true,
      'already_archived', true,
      'event_id', p_event_id,
      'status', 'archived'
    );
  END IF;

  -- Update event status to archived
  UPDATE public.events
  SET status = 'archived'
  WHERE id = p_event_id;

  -- Enqueue background cleanup job for worker (DATA.md §2.4)
  INSERT INTO public.jobs (
    event_id,
    type,
    status,
    payload
  )
  VALUES (
    p_event_id,
    'cleanup',
    'queued',
    jsonb_build_object(
      'type', 'cleanup',
      'event_id', p_event_id,
      'scope', 'event_expiry'
    )
  )
  RETURNING id INTO v_job_id;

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
    p_event_id,
    v_user_id,
    'event_archived',
    'event',
    p_event_id,
    jsonb_build_object(
      'previous_status', v_current_status,
      'new_status', 'archived',
      'job_id', v_job_id,
      'archived_at', now()
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'event_id', p_event_id,
    'status', 'archived',
    'job_id', v_job_id
  );
END;
$$;

-- 4. RPC: purge_event_data
-- Cascades database row deletions for an event upon expiry or archiving (FLOW.md Flow 9).
-- Deletes: matches, enrollment_embeddings, enrollments, faces, and photos.
-- Retains event row in 'archived' state and audit_log for accountability.
CREATE OR REPLACE FUNCTION public.purge_event_data(
  p_event_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted_matches INT := 0;
  v_deleted_embeddings INT := 0;
  v_deleted_enrollments INT := 0;
  v_deleted_faces INT := 0;
  v_deleted_photos INT := 0;
BEGIN
  -- 1. Delete matches
  DELETE FROM public.matches
  WHERE event_id = p_event_id;
  GET DIAGNOSTICS v_deleted_matches = ROW_COUNT;

  -- 2. Delete enrollment embeddings for this event
  DELETE FROM public.enrollment_embeddings
  WHERE enrollment_id IN (
    SELECT id FROM public.enrollments WHERE event_id = p_event_id
  );
  GET DIAGNOSTICS v_deleted_embeddings = ROW_COUNT;

  -- 3. Delete enrollments
  DELETE FROM public.enrollments
  WHERE event_id = p_event_id;
  GET DIAGNOSTICS v_deleted_enrollments = ROW_COUNT;

  -- 4. Delete faces
  DELETE FROM public.faces
  WHERE event_id = p_event_id;
  GET DIAGNOSTICS v_deleted_faces = ROW_COUNT;

  -- 5. Delete photos
  DELETE FROM public.photos
  WHERE event_id = p_event_id;
  GET DIAGNOSTICS v_deleted_photos = ROW_COUNT;

  -- Ensure event status is archived
  UPDATE public.events
  SET status = 'archived'
  WHERE id = p_event_id;

  RETURN jsonb_build_object(
    'success', true,
    'event_id', p_event_id,
    'deleted_matches', v_deleted_matches,
    'deleted_embeddings', v_deleted_embeddings,
    'deleted_enrollments', v_deleted_enrollments,
    'deleted_faces', v_deleted_faces,
    'deleted_photos', v_deleted_photos
  );
END;
$$;

-- 5. RPC: check_and_enqueue_expired_events
-- Automated scheduler / worker daemon check.
-- Scans for events past their expires_at date, transitions them to 'archived', and enqueues cleanup jobs.
CREATE OR REPLACE FUNCTION public.check_and_enqueue_expired_events()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event RECORD;
  v_count INT := 0;
  v_job_id UUID;
BEGIN
  FOR v_event IN
    SELECT id, name, status, expires_at
    FROM public.events
    WHERE expires_at IS NOT NULL
      AND expires_at <= now()
      AND status != 'archived'
  LOOP
    -- Mark archived
    UPDATE public.events
    SET status = 'archived'
    WHERE id = v_event.id;

    -- Enqueue cleanup job
    INSERT INTO public.jobs (
      event_id,
      type,
      status,
      payload
    )
    VALUES (
      v_event.id,
      'cleanup',
      'queued',
      jsonb_build_object(
        'type', 'cleanup',
        'event_id', v_event.id,
        'scope', 'event_expiry'
      )
    )
    RETURNING id INTO v_job_id;

    -- Record in audit_log
    INSERT INTO public.audit_log (
      event_id,
      action,
      target_type,
      target_id,
      metadata
    )
    VALUES (
      v_event.id,
      'event_auto_expired',
      'event',
      v_event.id,
      jsonb_build_object(
        'previous_status', v_event.status,
        'new_status', 'archived',
        'job_id', v_job_id,
        'expired_at', v_event.expires_at
      )
    );

    v_count := v_count + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'expired_events_count', v_count
  );
END;
$$;
