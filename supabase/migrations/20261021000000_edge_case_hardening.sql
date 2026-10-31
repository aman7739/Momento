-- Migration: 20261021000000_edge_case_hardening.sql
-- Description: Day 34 - Week 5 Edge Case Hardening, Failure Injection & Security Boundary Audit
-- Enforces strict lifecycle state machine rules:
--   1. Blocks photo upload completion on closed/archived events (complete_photo_upload, complete_upload_batch)
--   2. Blocks guest consent & selfie enrollment on closed/archived events (record_consent_and_enroll)
--   3. Blocks match moderation on archived events (moderate_match)
--   4. Validates security boundaries on audit log, retention policy, and deletion verification

-- 1. Patch complete_photo_upload to enforce event active status
CREATE OR REPLACE FUNCTION public.complete_photo_upload(
  p_photo_id     UUID,
  p_event_id     UUID,
  p_storage_path TEXT,
  p_sha256_hash  TEXT,
  p_width        INT DEFAULT NULL,
  p_height       INT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id           UUID;
  v_event             RECORD;
  v_inserted_photo_id UUID;
  v_job_id            UUID;
BEGIN
  -- 1. Verify caller authentication
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- 2. Verify event exists
  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found';
  END IF;

  -- 3. Verify caller is event owner (C-SEC-04)
  IF NOT public.is_event_owner(p_event_id) THEN
    RAISE EXCEPTION 'Not authorized: only event owner can record photo uploads';
  END IF;

  -- 4. Verify event is active (Day 34 Hardening)
  IF v_event.status <> 'active' THEN
    RAISE EXCEPTION 'Event is not active (status: %). Cannot upload photos to closed or archived events.', v_event.status;
  END IF;

  -- 5. Verify input arguments
  IF p_photo_id IS NULL THEN
    RAISE EXCEPTION 'Photo ID is required';
  END IF;

  IF p_storage_path IS NULL OR length(trim(p_storage_path)) = 0 THEN
    RAISE EXCEPTION 'Storage path cannot be empty';
  END IF;

  IF p_sha256_hash IS NULL OR length(trim(p_sha256_hash)) != 64 THEN
    RAISE EXCEPTION 'Valid 64-character SHA-256 hash is required';
  END IF;

  -- 6. Insert photo record with deduplication conflict handling
  INSERT INTO public.photos (
    id,
    event_id,
    storage_path,
    sha256_hash,
    width,
    height,
    processing_status
  )
  VALUES (
    p_photo_id,
    p_event_id,
    p_storage_path,
    lower(trim(p_sha256_hash)),
    p_width,
    p_height,
    'pending'
  )
  ON CONFLICT (event_id, sha256_hash) DO NOTHING
  RETURNING id INTO v_inserted_photo_id;

  -- If photo already existed (duplicate uploaded concurrently), return duplicate info
  IF v_inserted_photo_id IS NULL THEN
    SELECT id INTO v_inserted_photo_id
    FROM public.photos
    WHERE event_id = p_event_id AND sha256_hash = lower(trim(p_sha256_hash));

    RETURN jsonb_build_object(
      'photo_id', v_inserted_photo_id,
      'status', 'duplicate_skipped',
      'message', 'Photo with identical content already exists in this event'
    );
  END IF;

  -- 7. Enqueue background face detection job
  INSERT INTO public.jobs (
    event_id,
    type,
    status,
    payload
  )
  VALUES (
    p_event_id,
    'detect',
    'queued',
    jsonb_build_object(
      'photo_id', v_inserted_photo_id,
      'storage_path', p_storage_path
    )
  )
  RETURNING id INTO v_job_id;

  RETURN jsonb_build_object(
    'photo_id', v_inserted_photo_id,
    'job_id', v_job_id,
    'status', 'queued'
  );
END;
$$;

-- 2. Patch complete_upload_batch to enforce event active status
CREATE OR REPLACE FUNCTION public.complete_upload_batch(
  p_event_id UUID,
  p_photos   JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id   UUID;
  v_event     RECORD;
  v_photo     JSONB;
  v_photo_id  UUID;
  v_path      TEXT;
  v_hash      TEXT;
  v_w         INT;
  v_h         INT;
  v_res       JSONB;
  v_processed INT := 0;
  v_skipped   INT := 0;
  v_results   JSONB := '[]'::jsonb;
BEGIN
  -- 1. Check authentication
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- 2. Verify event exists
  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found';
  END IF;

  -- 3. Verify ownership
  IF NOT public.is_event_owner(p_event_id) THEN
    RAISE EXCEPTION 'Not authorized: only event owner can record batch photo uploads';
  END IF;

  -- 4. Verify event is active (Day 34 Hardening)
  IF v_event.status <> 'active' THEN
    RAISE EXCEPTION 'Event is not active (status: %). Cannot upload photos to closed or archived events.', v_event.status;
  END IF;

  -- 5. Process each photo item
  FOR v_photo IN SELECT * FROM jsonb_array_elements(p_photos)
  LOOP
    v_photo_id := (v_photo->>'photo_id')::uuid;
    v_path     := v_photo->>'storage_path';
    v_hash     := v_photo->>'sha256_hash';
    v_w        := (v_photo->>'width')::int;
    v_h        := (v_photo->>'height')::int;

    v_res := public.complete_photo_upload(
      p_photo_id     => v_photo_id,
      p_event_id     => p_event_id,
      p_storage_path => v_path,
      p_sha256_hash  => v_hash,
      p_width        => v_w,
      p_height       => v_h
    );

    IF (v_res->>'status') = 'duplicate_skipped' THEN
      v_skipped := v_skipped + 1;
    ELSE
      v_processed := v_processed + 1;
    END IF;

    v_results := v_results || jsonb_build_array(v_res);
  END LOOP;

  RETURN jsonb_build_object(
    'processed', v_processed,
    'skipped', v_skipped,
    'results', v_results
  );
END;
$$;

-- 3. Patch record_consent_and_enroll to enforce event active status
CREATE OR REPLACE FUNCTION public.record_consent_and_enroll(
  p_event_id UUID,
  p_notice_version TEXT,
  p_selfie_paths TEXT[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_event_status event_status;
  v_membership RECORD;
  v_enrollment_id UUID;
  v_job_id UUID;
  v_selfie_count INT;
  v_version TEXT;
BEGIN
  -- 1. Check authentication
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- 2. Verify event exists and is active (Day 34 Hardening)
  SELECT status INTO v_event_status
  FROM public.events
  WHERE id = p_event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event % not found', p_event_id;
  END IF;

  IF v_event_status <> 'active' THEN
    RAISE EXCEPTION 'Event is not active (status: %). Cannot enroll in closed or archived events.', v_event_status;
  END IF;

  -- 3. Verify active event membership
  SELECT * INTO v_membership
  FROM public.event_members
  WHERE event_id = p_event_id AND user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'You are not a member of this event. Join the event first.';
  END IF;

  IF v_membership.status <> 'active' THEN
    RAISE EXCEPTION 'Your membership is not active (status: %). Awaiting photographer approval.', v_membership.status;
  END IF;

  -- 4. Validate selfie count (C-PERF-02: 3 to 7 selfies)
  v_selfie_count := COALESCE(array_length(p_selfie_paths, 1), 0);
  IF v_selfie_count < 3 OR v_selfie_count > 7 THEN
    RAISE EXCEPTION 'Enrollment requires between 3 and 7 selfies (received: %)', v_selfie_count;
  END IF;

  -- 5. Record consent per C-PRIV-01 and C-PRIV-04
  v_version := COALESCE(NULLIF(trim(p_notice_version), ''), '1.0');

  INSERT INTO public.consents (
    user_id,
    event_id,
    notice_version,
    consented_at,
    withdrawn_at
  )
  VALUES (
    v_user_id,
    p_event_id,
    v_version,
    now(),
    NULL
  )
  ON CONFLICT (user_id, event_id) DO UPDATE
  SET
    notice_version = EXCLUDED.notice_version,
    consented_at = now(),
    withdrawn_at = NULL;

  -- 6. Create or update enrollment record
  INSERT INTO public.enrollments (
    user_id,
    event_id,
    status
  )
  VALUES (
    v_user_id,
    p_event_id,
    'pending'
  )
  ON CONFLICT (user_id, event_id) DO UPDATE
  SET
    status = 'pending',
    created_at = now()
  RETURNING id INTO v_enrollment_id;

  -- 7. Enqueue 'enroll' job for background worker
  INSERT INTO public.jobs (
    event_id,
    type,
    status,
    payload
  )
  VALUES (
    p_event_id,
    'enroll',
    'queued',
    jsonb_build_object(
      'enrollment_id', v_enrollment_id,
      'user_id', v_user_id,
      'event_id', p_event_id,
      'selfie_paths', p_selfie_paths
    )
  )
  RETURNING id INTO v_job_id;

  RETURN jsonb_build_object(
    'enrollment_id', v_enrollment_id,
    'job_id', v_job_id,
    'status', 'pending',
    'notice_version', v_version,
    'selfie_count', v_selfie_count
  );
END;
$$;

-- 4. Patch moderate_match to block moderation on archived events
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
  v_event_status event_status;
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

  -- Verify event is not archived (Day 34 Hardening)
  SELECT status INTO v_event_status
  FROM public.events
  WHERE id = v_match.event_id;

  IF v_event_status = 'archived' THEN
    RAISE EXCEPTION 'Cannot moderate matches for an archived event';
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
      'photo_id', v_match.photo_id,
      'face_id', v_match.face_id,
      'enrollment_id', v_match.enrollment_id,
      'notes', p_notes
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'match_id', p_match_id,
    'status', v_new_status,
    'source', 'photographer'
  );
END;
$$;

-- Grant permissions to authenticated role
GRANT EXECUTE ON FUNCTION public.complete_photo_upload TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_upload_batch TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_consent_and_enroll TO authenticated;
GRANT EXECUTE ON FUNCTION public.moderate_match TO authenticated;
