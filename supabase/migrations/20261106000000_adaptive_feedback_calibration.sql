-- Migration: 20261106000000_adaptive_feedback_calibration.sql
-- Description: Adaptive threshold calibration from "Not Me" guest feedback & photographer moderation.
-- Raises per-enrollment auto_threshold on false-positive reports, demotes borderline unreviewed
-- matches to review, protects rejected/accepted matches from re-matching, and logs feedback safely.

-- 1. Add per-enrollment calibrated threshold column (defaults to NULL -> uses baseline 0.44)
ALTER TABLE public.enrollments
ADD COLUMN IF NOT EXISTS calibrated_auto_threshold FLOAT;

-- 2. Upgrade report_match_not_me to calibrate threshold & demote borderline auto-matches
CREATE OR REPLACE FUNCTION public.report_match_not_me(
  p_match_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_match RECORD;
  v_prev_threshold FLOAT;
  v_new_threshold FLOAT;
  v_demoted_count INT := 0;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Verify match belongs to user's enrollment and fetch similarity + enrollment threshold
  SELECT
    m.id,
    m.enrollment_id,
    m.event_id,
    m.photo_id,
    m.similarity,
    e.calibrated_auto_threshold
  INTO v_match
  FROM public.matches m
  JOIN public.enrollments e ON e.id = m.enrollment_id
  WHERE m.id = p_match_id
    AND e.user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match % not found or not owned by user', p_match_id;
  END IF;

  -- Mark reported match as rejected
  UPDATE public.matches
  SET
    status = 'rejected',
    source = 'guest_report'
  WHERE id = p_match_id
    AND enrollment_id = v_match.enrollment_id;

  -- Compute adaptive threshold bump: raise above false-positive similarity (+0.03 margin, capped at 0.75)
  v_prev_threshold := COALESCE(v_match.calibrated_auto_threshold, 0.44);
  v_new_threshold := LEAST(0.75, GREATEST(v_prev_threshold, COALESCE(v_match.similarity, 0.44) + 0.03));
  v_new_threshold := ROUND(v_new_threshold::numeric, 4)::FLOAT;

  UPDATE public.enrollments
  SET calibrated_auto_threshold = v_new_threshold
  WHERE id = v_match.enrollment_id;

  -- Demote any remaining unreviewed 'auto' matches below the new threshold into 'review'
  UPDATE public.matches
  SET status = 'review'
  WHERE enrollment_id = v_match.enrollment_id
    AND status = 'auto'
    AND source = 'automatic'
    AND similarity < v_new_threshold;

  GET DIAGNOSTICS v_demoted_count = ROW_COUNT;

  -- Record non-biometric feedback in audit_log (C-SEC-06 compliant: no vectors/PII)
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
    'match_feedback_not_me',
    'match',
    p_match_id,
    jsonb_build_object(
      'photo_id', v_match.photo_id,
      'reported_similarity', v_match.similarity,
      'previous_threshold', v_prev_threshold,
      'calibrated_threshold', v_new_threshold,
      'demoted_to_review_count', v_demoted_count
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'match_id', p_match_id,
    'status', 'rejected',
    'calibrated_threshold', v_new_threshold,
    'demoted_count', v_demoted_count
  );
END;
$$;

-- 3. Update match_enrollment_against_photos to respect calibrated_auto_threshold
-- and never overwrite manually accepted or rejected matches
CREATE OR REPLACE FUNCTION public.match_enrollment_against_photos(
  p_job_id UUID,
  p_enrollment_id UUID,
  p_event_id UUID,
  p_auto_threshold FLOAT DEFAULT 0.50,
  p_review_threshold FLOAT DEFAULT 0.35
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_enrollment RECORD;
  v_effective_auto_threshold FLOAT;
  v_auto_count INT := 0;
  v_review_count INT := 0;
  v_total_count INT := 0;
BEGIN
  SELECT * INTO v_enrollment
  FROM public.enrollments
  WHERE id = p_enrollment_id AND event_id = p_event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Enrollment % for event % not found', p_enrollment_id, p_event_id;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.consents
    WHERE user_id = v_enrollment.user_id
      AND event_id = p_event_id
      AND withdrawn_at IS NULL
  ) THEN
    RAISE EXCEPTION 'C-PRIV-01 violation: No active consent for user % in event %', v_enrollment.user_id, p_event_id;
  END IF;

  v_effective_auto_threshold := GREATEST(p_auto_threshold, COALESCE(v_enrollment.calibrated_auto_threshold, p_auto_threshold));

  -- Preserve guest_report rejections and photographer moderation decisions
  DELETE FROM public.matches
  WHERE enrollment_id = p_enrollment_id
    AND source = 'automatic'
    AND status NOT IN ('rejected', 'accepted');

  WITH guest_refs AS (
    SELECT embedding
    FROM public.enrollment_embeddings
    WHERE enrollment_id = p_enrollment_id
  ),
  face_scores AS (
    SELECT
      f.id AS face_id,
      f.photo_id,
      f.event_id,
      (1.0 - (f.embedding <=> r.embedding)) AS sim
    FROM public.faces f
    CROSS JOIN guest_refs r
    WHERE f.event_id = p_event_id
      AND f.matchable = true
  ),
  best_per_photo AS (
    SELECT DISTINCT ON (photo_id)
      face_id,
      photo_id,
      event_id,
      sim AS max_similarity
    FROM face_scores
    ORDER BY photo_id, sim DESC
  ),
  classified_matches AS (
    SELECT
      face_id,
      photo_id,
      event_id,
      max_similarity,
      CASE
        WHEN max_similarity >= v_effective_auto_threshold THEN 'auto'::match_status
        WHEN max_similarity >= p_review_threshold THEN 'review'::match_status
      END AS status
    FROM best_per_photo
    WHERE max_similarity >= p_review_threshold
  )
  INSERT INTO public.matches (
    enrollment_id,
    photo_id,
    face_id,
    event_id,
    similarity,
    status,
    source,
    model_version
  )
  SELECT
    p_enrollment_id,
    cm.photo_id,
    cm.face_id,
    p_event_id,
    ROUND(cm.max_similarity::numeric, 4)::FLOAT,
    cm.status,
    'automatic'::match_source,
    'insightface-buffalo_l-v1'
  FROM classified_matches cm
  ON CONFLICT (enrollment_id, photo_id) DO UPDATE
  SET
    face_id = EXCLUDED.face_id,
    similarity = EXCLUDED.similarity,
    status = EXCLUDED.status,
    source = EXCLUDED.source,
    model_version = EXCLUDED.model_version
  WHERE public.matches.status NOT IN ('rejected', 'accepted');

  SELECT
    COUNT(*)::INT,
    COUNT(*) FILTER (WHERE status = 'auto')::INT,
    COUNT(*) FILTER (WHERE status = 'review')::INT
  INTO
    v_total_count,
    v_auto_count,
    v_review_count
  FROM public.matches
  WHERE enrollment_id = p_enrollment_id;

  IF p_job_id IS NOT NULL THEN
    UPDATE public.jobs
    SET status = 'done',
        finished_at = now(),
        error = NULL
    WHERE id = p_job_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'enrollment_id', p_enrollment_id,
    'event_id', p_event_id,
    'total_matches', v_total_count,
    'auto_matches', v_auto_count,
    'review_matches', v_review_count,
    'auto_threshold', v_effective_auto_threshold,
    'review_threshold', p_review_threshold
  );
END;
$$;

-- 4. Update match_photo_against_enrollments to also respect per-enrollment calibrated_auto_threshold
CREATE OR REPLACE FUNCTION public.match_photo_against_enrollments(
  p_photo_id UUID,
  p_event_id UUID,
  p_auto_threshold FLOAT DEFAULT 0.50,
  p_review_threshold FLOAT DEFAULT 0.35
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_inserted_count INT := 0;
BEGIN
  WITH photo_faces AS (
    SELECT id AS face_id, embedding
    FROM public.faces
    WHERE photo_id = p_photo_id
      AND event_id = p_event_id
      AND matchable = true
  ),
  active_enrollments AS (
    SELECT
      ee.enrollment_id,
      ee.embedding,
      GREATEST(p_auto_threshold, COALESCE(e.calibrated_auto_threshold, p_auto_threshold)) AS effective_auto_threshold
    FROM public.enrollment_embeddings ee
    JOIN public.enrollments e ON e.id = ee.enrollment_id
    JOIN public.consents c ON c.user_id = e.user_id AND c.event_id = e.event_id
    WHERE e.event_id = p_event_id
      AND e.status = 'complete'
      AND c.withdrawn_at IS NULL
  ),
  scores AS (
    SELECT
      r.enrollment_id,
      r.effective_auto_threshold,
      f.face_id,
      (1.0 - (f.embedding <=> r.embedding)) AS sim
    FROM photo_faces f
    CROSS JOIN active_enrollments r
  ),
  best_per_enrollment AS (
    SELECT DISTINCT ON (enrollment_id)
      enrollment_id,
      effective_auto_threshold,
      face_id,
      sim AS max_similarity
    FROM scores
    ORDER BY enrollment_id, sim DESC
  ),
  classified AS (
    SELECT
      enrollment_id,
      face_id,
      max_similarity,
      CASE
        WHEN max_similarity >= effective_auto_threshold THEN 'auto'::match_status
        WHEN max_similarity >= p_review_threshold THEN 'review'::match_status
      END AS status
    FROM best_per_enrollment
    WHERE max_similarity >= p_review_threshold
  )
  INSERT INTO public.matches (
    enrollment_id,
    photo_id,
    face_id,
    event_id,
    similarity,
    status,
    source,
    model_version
  )
  SELECT
    c.enrollment_id,
    p_photo_id,
    c.face_id,
    p_event_id,
    ROUND(c.max_similarity::numeric, 4)::FLOAT,
    c.status,
    'automatic'::match_source,
    'insightface-buffalo_l-v1'
  FROM classified c
  ON CONFLICT (enrollment_id, photo_id) DO UPDATE
  SET
    face_id = EXCLUDED.face_id,
    similarity = EXCLUDED.similarity,
    status = EXCLUDED.status,
    source = EXCLUDED.source,
    model_version = EXCLUDED.model_version
  WHERE public.matches.status NOT IN ('rejected', 'accepted');

  GET DIAGNOSTICS v_inserted_count = ROW_COUNT;

  RETURN jsonb_build_object(
    'success', true,
    'photo_id', p_photo_id,
    'event_id', p_event_id,
    'matches_count', v_inserted_count
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.report_match_not_me(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.match_enrollment_against_photos(UUID, UUID, UUID, FLOAT, FLOAT) TO service_role;
GRANT EXECUTE ON FUNCTION public.match_photo_against_enrollments(UUID, UUID, FLOAT, FLOAT) TO service_role;
