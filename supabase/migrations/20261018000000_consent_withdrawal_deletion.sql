-- Migration: 20261018000000_consent_withdrawal_deletion.sql
-- Description: Day 30 - Consent withdrawal & cascade data deletion backend (FLOW.md Flow 8, C-PRIV-01, C-PRIV-03, DATA.md §5 & §6, FEATURE.md §9)

-- 1. RPC: withdraw_consent
-- Executes full DPDP biometric consent withdrawal:
--   - Permanently deletes all 512-d ArcFace embeddings for the enrollment (C-PRIV-03)
--   - Permanently deletes all matches associated with the enrollment (C-PRIV-03)
--   - Sets consents.withdrawn_at = now()
--   - Sets enrollments.status = 'withdrawn'
--   - Records permanent audit trail in audit_log
--   - Block future photo discovery via get_my_photos (C-PRIV-01)
CREATE OR REPLACE FUNCTION public.withdraw_consent(
  p_event_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_consent RECORD;
  v_enrollment_id UUID;
  v_deleted_embeddings INT := 0;
  v_deleted_matches INT := 0;
  v_withdrawn_at TIMESTAMPTZ := now();
BEGIN
  -- 1. Authenticate caller
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- 2. Verify active consent exists for this event
  SELECT id, user_id, event_id, notice_version, consented_at, withdrawn_at
  INTO v_consent
  FROM public.consents
  WHERE user_id = v_user_id
    AND event_id = p_event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No consent record found for user % in event %', v_user_id, p_event_id;
  END IF;

  IF v_consent.withdrawn_at IS NOT NULL THEN
    RETURN jsonb_build_object(
      'success', true,
      'already_withdrawn', true,
      'event_id', p_event_id,
      'withdrawn_at', v_consent.withdrawn_at,
      'embeddings_deleted', 0,
      'matches_deleted', 0
    );
  END IF;

  -- 3. Retrieve user's enrollment for this event
  SELECT id INTO v_enrollment_id
  FROM public.enrollments
  WHERE user_id = v_user_id
    AND event_id = p_event_id;

  -- 4. Cascade biometric vector deletion (C-PRIV-03: Deletion is Complete)
  IF v_enrollment_id IS NOT NULL THEN
    -- Delete all 512-d reference vectors from enrollment_embeddings
    DELETE FROM public.enrollment_embeddings
    WHERE enrollment_id = v_enrollment_id;
    GET DIAGNOSTICS v_deleted_embeddings = ROW_COUNT;

    -- Delete all match records linking user with event photos
    DELETE FROM public.matches
    WHERE enrollment_id = v_enrollment_id;
    GET DIAGNOSTICS v_deleted_matches = ROW_COUNT;

    -- Transition enrollment status to 'withdrawn'
    UPDATE public.enrollments
    SET status = 'withdrawn'
    WHERE id = v_enrollment_id;
  END IF;

  -- 5. Mark consent as permanently withdrawn
  UPDATE public.consents
  SET withdrawn_at = v_withdrawn_at
  WHERE user_id = v_user_id
    AND event_id = p_event_id;

  -- 6. Record immutable action in audit_log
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
    'consent_withdrawn',
    'enrollment',
    v_enrollment_id,
    jsonb_build_object(
      'embeddings_deleted', v_deleted_embeddings,
      'matches_deleted', v_deleted_matches,
      'withdrawn_at', v_withdrawn_at,
      'notice_version', v_consent.notice_version
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'event_id', p_event_id,
    'enrollment_id', v_enrollment_id,
    'withdrawn_at', v_withdrawn_at,
    'embeddings_deleted', v_deleted_embeddings,
    'matches_deleted', v_deleted_matches
  );
END;
$$;

-- 2. RPC: verify_deletion
-- Independent cryptographic / row count verification script endpoint (FLOW.md Flow 8 & ROLLBACK.md §6).
-- Confirms zero vectors and zero matches remain for the target user in the specified event.
CREATE OR REPLACE FUNCTION public.verify_deletion(
  p_event_id UUID,
  p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_target_user_id UUID;
  v_is_owner BOOLEAN := false;
  v_enrollment_id UUID;
  v_embeddings_count INT := 0;
  v_matches_count INT := 0;
  v_consent_record RECORD;
  v_enrollment_record RECORD;
  v_is_clean BOOLEAN := true;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  v_target_user_id := COALESCE(p_user_id, v_caller_id);

  -- Caller must be target user OR event owner
  SELECT public.is_event_owner(p_event_id) INTO v_is_owner;
  IF v_caller_id <> v_target_user_id AND NOT v_is_owner THEN
    RAISE EXCEPTION 'Access denied: caller cannot verify deletion for another user';
  END IF;

  -- Query consent
  SELECT consented_at, withdrawn_at INTO v_consent_record
  FROM public.consents
  WHERE user_id = v_target_user_id
    AND event_id = p_event_id;

  -- Query enrollment
  SELECT id, status INTO v_enrollment_record
  FROM public.enrollments
  WHERE user_id = v_target_user_id
    AND event_id = p_event_id;

  IF v_enrollment_record.id IS NOT NULL THEN
    v_enrollment_id := v_enrollment_record.id;

    SELECT COUNT(*) INTO v_embeddings_count
    FROM public.enrollment_embeddings
    WHERE enrollment_id = v_enrollment_id;

    SELECT COUNT(*) INTO v_matches_count
    FROM public.matches
    WHERE enrollment_id = v_enrollment_id;
  END IF;

  -- Verification criteria (C-PRIV-03)
  IF v_embeddings_count > 0 OR v_matches_count > 0 THEN
    v_is_clean := false;
  END IF;

  IF v_consent_record.withdrawn_at IS NULL THEN
    v_is_clean := false;
  END IF;

  IF v_enrollment_record.status IS NOT NULL AND v_enrollment_record.status <> 'withdrawn' THEN
    v_is_clean := false;
  END IF;

  RETURN jsonb_build_object(
    'is_clean', v_is_clean,
    'event_id', p_event_id,
    'user_id', v_target_user_id,
    'enrollment_id', v_enrollment_id,
    'embeddings_count', v_embeddings_count,
    'matches_count', v_matches_count,
    'consent_withdrawn', (v_consent_record.withdrawn_at IS NOT NULL),
    'withdrawn_at', v_consent_record.withdrawn_at,
    'enrollment_status', v_enrollment_record.status
  );
END;
$$;

-- 3. RPC: leave_event
-- Guest-initiated event exit (FEATURE.md §9).
-- Transitions membership to 'left' and automatically withdraws consent and deletes biometric data if consented.
CREATE OR REPLACE FUNCTION public.leave_event(
  p_event_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_has_consent BOOLEAN := false;
  v_withdrawal_result JSONB := NULL;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Verify membership
  IF NOT EXISTS (
    SELECT 1 FROM public.event_members
    WHERE user_id = v_user_id
      AND event_id = p_event_id
  ) THEN
    RAISE EXCEPTION 'User % is not a member of event %', v_user_id, p_event_id;
  END IF;

  -- Check if user had active consent; if so, withdraw consent and purge vectors
  SELECT EXISTS (
    SELECT 1 FROM public.consents
    WHERE user_id = v_user_id
      AND event_id = p_event_id
      AND withdrawn_at IS NULL
  ) INTO v_has_consent;

  IF v_has_consent THEN
    SELECT public.withdraw_consent(p_event_id) INTO v_withdrawal_result;
  END IF;

  -- Update member status to 'left'
  UPDATE public.event_members
  SET status = 'left'
  WHERE user_id = v_user_id
    AND event_id = p_event_id;

  -- Log action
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
    'member_left',
    'event_member',
    (SELECT id FROM public.event_members WHERE user_id = v_user_id AND event_id = p_event_id),
    jsonb_build_object(
      'had_consent', v_has_consent,
      'timestamp', now()
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'event_id', p_event_id,
    'status', 'left',
    'biometrics_purged', v_has_consent
  );
END;
$$;
