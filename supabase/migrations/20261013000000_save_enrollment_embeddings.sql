-- Migration: 20261013000000_save_enrollment_embeddings.sql
-- Description: Day 23 - save_enrollment_embeddings RPC for worker selfie processing (C-PRIV-01, C-PRIV-02, C-ENG-03, C-ENG-05)

CREATE OR REPLACE FUNCTION public.save_enrollment_embeddings(
  p_job_id UUID,
  p_enrollment_id UUID,
  p_event_id UUID,
  p_embeddings JSONB,
  p_status enrollment_status DEFAULT 'complete'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_item JSONB;
  v_embedding_count INT := 0;
  v_match_job_id UUID;
  v_user_id UUID;
BEGIN
  -- 1. Verify enrollment exists and retrieve user_id
  SELECT user_id INTO v_user_id
  FROM public.enrollments
  WHERE id = p_enrollment_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Enrollment % not found', p_enrollment_id;
  END IF;

  -- 2. Verify C-PRIV-01: consent exists and has not been withdrawn
  IF NOT EXISTS (
    SELECT 1 FROM public.consents
    WHERE user_id = v_user_id
      AND event_id = p_event_id
      AND withdrawn_at IS NULL
  ) THEN
    RAISE EXCEPTION 'C-PRIV-01 violation: No active consent found for user % in event %', v_user_id, p_event_id;
  END IF;

  -- 3. C-ENG-03 Idempotency: Purge any existing embeddings for this enrollment
  DELETE FROM public.enrollment_embeddings
  WHERE enrollment_id = p_enrollment_id;

  -- 4. If status is complete and embeddings provided
  IF p_status = 'complete' AND jsonb_array_length(p_embeddings) > 0 THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_embeddings)
    LOOP
      INSERT INTO public.enrollment_embeddings (
        enrollment_id,
        embedding,
        quality_score,
        model_version
      )
      VALUES (
        p_enrollment_id,
        (v_item->>'embedding')::vector(512),
        (v_item->>'quality_score')::FLOAT,
        COALESCE(v_item->>'model_version', 'insightface-buffalo_l-v1')
      );
      v_embedding_count := v_embedding_count + 1;
    END LOOP;

    -- Update enrollment to complete
    UPDATE public.enrollments
    SET status = 'complete',
        created_at = now()
    WHERE id = p_enrollment_id;

    -- Mark enroll job done
    UPDATE public.jobs
    SET status = 'done',
        finished_at = now(),
        error = NULL
    WHERE id = p_job_id;

    -- Enqueue 'match' job in public.jobs (FLOW.md Flow 5 step 149)
    INSERT INTO public.jobs (
      event_id,
      type,
      status,
      payload
    )
    VALUES (
      p_event_id,
      'match',
      'queued',
      jsonb_build_object(
        'type', 'match',
        'event_id', p_event_id,
        'enrollment_id', p_enrollment_id,
        'user_id', v_user_id
      )
    )
    RETURNING id INTO v_match_job_id;

    RETURN jsonb_build_object(
      'success', true,
      'enrollment_id', p_enrollment_id,
      'status', 'complete',
      'embeddings_saved', v_embedding_count,
      'match_job_id', v_match_job_id
    );
  ELSE
    -- Enrollment failed (e.g. fewer than 3 usable selfies)
    UPDATE public.enrollments
    SET status = 'failed'
    WHERE id = p_enrollment_id;

    UPDATE public.jobs
    SET status = 'failed',
        finished_at = now(),
        error = 'Enrollment failed: Insufficient usable selfies (< 3)'
    WHERE id = p_job_id;

    RETURN jsonb_build_object(
      'success', false,
      'enrollment_id', p_enrollment_id,
      'status', 'failed',
      'embeddings_saved', 0,
      'error', 'Insufficient usable selfies (< 3)'
    );
  END IF;
END;
$$;
