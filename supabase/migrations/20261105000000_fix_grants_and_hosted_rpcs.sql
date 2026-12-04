-- Migration: 20261105000000_fix_grants_and_hosted_rpcs.sql
-- Description: Fix Hosted Supabase table/RPC grants (42501 permission denied),
-- fix invalid photo_proc_status 'pending' in complete_photo_upload, and restore
-- event_id/user_id in record_consent_and_enroll return payload.

-- 1. Schema & Table Privileges
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.profiles,
  public.events,
  public.event_members,
  public.consents,
  public.join_attempts,
  public.photos,
  public.jobs,
  public.faces,
  public.enrollments,
  public.matches,
  public.guest_inquiries
TO authenticated;

GRANT SELECT, INSERT ON TABLE public.audit_log TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO service_role;

-- 2. Fix complete_photo_upload (use valid enum 'queued' instead of 'pending')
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
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found';
  END IF;

  IF NOT public.is_event_owner(p_event_id) THEN
    RAISE EXCEPTION 'Not authorized: only event owner can record photo uploads';
  END IF;

  IF v_event.status <> 'active' THEN
    RAISE EXCEPTION 'Event is not active (status: %). Cannot upload photos to closed or archived events.', v_event.status;
  END IF;

  IF p_photo_id IS NULL THEN
    RAISE EXCEPTION 'Photo ID is required';
  END IF;

  IF p_storage_path IS NULL OR length(trim(p_storage_path)) = 0 THEN
    RAISE EXCEPTION 'Storage path cannot be empty';
  END IF;

  IF p_sha256_hash IS NULL OR length(trim(p_sha256_hash)) != 64 THEN
    RAISE EXCEPTION 'Valid 64-character SHA-256 hash is required';
  END IF;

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
    'queued'
  )
  ON CONFLICT (event_id, sha256_hash) DO NOTHING
  RETURNING id INTO v_inserted_photo_id;

  IF v_inserted_photo_id IS NULL THEN
    SELECT id INTO v_inserted_photo_id
    FROM public.photos
    WHERE event_id = p_event_id AND sha256_hash = lower(trim(p_sha256_hash));

    RETURN jsonb_build_object(
      'success', true,
      'duplicate', true,
      'photo_id', v_inserted_photo_id,
      'status', 'duplicate_skipped',
      'message', 'Photo with identical content already exists in this event'
    );
  END IF;

  INSERT INTO public.jobs (
    event_id,
    type,
    status,
    payload,
    attempts,
    run_after
  )
  VALUES (
    p_event_id,
    'detect',
    'queued',
    jsonb_build_object(
      'type', 'detect',
      'event_id', p_event_id,
      'photo_id', v_inserted_photo_id,
      'storage_path', p_storage_path
    ),
    0,
    now()
  )
  RETURNING id INTO v_job_id;

  RETURN jsonb_build_object(
    'success', true,
    'duplicate', false,
    'photo_id', v_inserted_photo_id,
    'job_id', v_job_id,
    'status', 'queued'
  );
END;
$$;

-- 3. Fix complete_upload_batch return fields & status
CREATE OR REPLACE FUNCTION public.complete_upload_batch(
  p_event_id UUID,
  p_items    JSONB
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
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found';
  END IF;

  IF NOT public.is_event_owner(p_event_id) THEN
    RAISE EXCEPTION 'Not authorized: only event owner can record batch photo uploads';
  END IF;

  IF v_event.status <> 'active' THEN
    RAISE EXCEPTION 'Event is not active (status: %). Cannot upload photos to closed or archived events.', v_event.status;
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) != 'array' THEN
    RAISE EXCEPTION 'Items must be a JSON array';
  END IF;

  FOR v_photo IN SELECT * FROM jsonb_array_elements(p_items)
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
    'success', true,
    'inserted_count', v_processed,
    'duplicate_count', v_skipped,
    'total_processed', v_processed + v_skipped,
    'processed', v_processed,
    'skipped', v_skipped,
    'results', v_results
  );
END;
$$;

-- 4. Fix record_consent_and_enroll to include event_id, user_id, and job type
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
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT status INTO v_event_status
  FROM public.events
  WHERE id = p_event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event % not found', p_event_id;
  END IF;

  IF v_event_status <> 'active' THEN
    RAISE EXCEPTION 'Event is not active (status: %). Cannot enroll in closed or archived events.', v_event_status;
  END IF;

  SELECT * INTO v_membership
  FROM public.event_members
  WHERE event_id = p_event_id AND user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'You are not a member of this event. Join the event first.';
  END IF;

  IF v_membership.status <> 'active' THEN
    RAISE EXCEPTION 'Your membership is not active (status: %). Awaiting photographer approval.', v_membership.status;
  END IF;

  v_selfie_count := COALESCE(array_length(p_selfie_paths, 1), 0);
  IF v_selfie_count < 3 OR v_selfie_count > 7 THEN
    RAISE EXCEPTION 'Enrollment requires between 3 and 7 selfies (received: %)', v_selfie_count;
  END IF;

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
      'type', 'enroll',
      'enrollment_id', v_enrollment_id,
      'user_id', v_user_id,
      'event_id', p_event_id,
      'selfie_paths', p_selfie_paths
    )
  )
  RETURNING id INTO v_job_id;

  RETURN jsonb_build_object(
    'enrollment_id', v_enrollment_id,
    'event_id', p_event_id,
    'user_id', v_user_id,
    'job_id', v_job_id,
    'status', 'pending',
    'notice_version', v_version,
    'selfie_count', v_selfie_count
  );
END;
$$;

-- 5. Explicit EXECUTE grants for authenticated RPCs and service_role worker RPCs
GRANT EXECUTE ON FUNCTION public.create_event(TEXT, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_event(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_member(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_member(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_signed_upload_urls(UUID, TEXT[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_existing_hashes(UUID, TEXT[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_photo_upload(UUID, UUID, TEXT, TEXT, INT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_upload_batch(UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_event_photo_stats(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_consent_and_enroll(UUID, TEXT, TEXT[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_guest_enrollment_status(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_photos(UUID, TIMESTAMPTZ, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_photo_download_access(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_match_not_me(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_guest_inquiry(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_review_queue(UUID, INT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.moderate_match(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_review_queue_count(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.withdraw_consent(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_deletion(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.leave_event(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.close_event(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reopen_event(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.archive_event(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_event_retention_policy(UUID, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_audit_log(UUID, TEXT, INT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_event_compliance_summary(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_upcoming_expiries(INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.export_audit_trail(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_join_rate_limit() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_event_owner(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_event_member(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.extract_event_id_from_path(TEXT) TO authenticated;

GRANT EXECUTE ON FUNCTION public.claim_jobs(INT, public.job_type) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_job(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.fail_job(UUID, TEXT, INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.reclaim_stale_jobs(INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.save_photo_faces(UUID, UUID, UUID, JSONB, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.save_enrollment_embeddings(UUID, UUID, UUID, JSONB, enrollment_status) TO service_role;
GRANT EXECUTE ON FUNCTION public.match_enrollment_against_photos(UUID, UUID, UUID, FLOAT, FLOAT) TO service_role;
GRANT EXECUTE ON FUNCTION public.match_photo_against_enrollments(UUID, UUID, FLOAT, FLOAT) TO service_role;
GRANT EXECUTE ON FUNCTION public.purge_event_data(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.check_and_enqueue_expired_events() TO service_role;
