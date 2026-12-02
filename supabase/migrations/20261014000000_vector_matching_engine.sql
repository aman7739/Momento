-- Migration: 20261014000000_vector_matching_engine.sql
-- Description: Day 24 - Vector cosine similarity matching engine with two-threshold classification (ADR-005, C-ML-01, C-ML-03, C-ENG-03, C-ENG-05, C-SEC-06)

-- 1. RPC: match_enrollment_against_photos
-- Matches all reference vectors of a guest enrollment against all matchable photos in the event
-- Applies ADR-005 two-threshold classification:
--   - similarity >= p_auto_threshold (0.50): status = 'auto' (immediately accessible to guest)
--   - similarity >= p_review_threshold (0.35) and < 0.50: status = 'review' (held for photographer review)
--   - similarity < 0.35: discarded / not saved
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
  v_auto_count INT := 0;
  v_review_count INT := 0;
  v_total_count INT := 0;
BEGIN
  -- 1. Verify enrollment exists
  SELECT * INTO v_enrollment
  FROM public.enrollments
  WHERE id = p_enrollment_id AND event_id = p_event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Enrollment % for event % not found', p_enrollment_id, p_event_id;
  END IF;

  -- 2. Enforce C-PRIV-01: Verify active, non-withdrawn consent exists
  IF NOT EXISTS (
    SELECT 1 FROM public.consents
    WHERE user_id = v_enrollment.user_id
      AND event_id = p_event_id
      AND withdrawn_at IS NULL
  ) THEN
    RAISE EXCEPTION 'C-PRIV-01 violation: No active consent for user % in event %', v_enrollment.user_id, p_event_id;
  END IF;

  -- 3. C-ENG-03 Idempotency: Purge pre-existing automatic matches for this enrollment before matching
  DELETE FROM public.matches
  WHERE enrollment_id = p_enrollment_id
    AND source = 'automatic';

  -- 4. Compute cosine similarity via pgvector HNSW index
  -- Group by photo_id to take the single highest similarity face match per photo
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
      -- Cosine similarity = 1 - cosine distance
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
        WHEN max_similarity >= p_auto_threshold THEN 'auto'::match_status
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
    model_version = EXCLUDED.model_version;

  -- Count generated matches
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

  -- 5. Mark match job as done if job_id provided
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
    'auto_threshold', p_auto_threshold,
    'review_threshold', p_review_threshold
  );
END;
$$;

-- 2. RPC: match_photo_against_enrollments
-- Downstream helper: Matches a newly uploaded photo's faces against all active enrollments in the event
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
      ee.embedding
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
      f.face_id,
      (1.0 - (f.embedding <=> r.embedding)) AS sim
    FROM photo_faces f
    CROSS JOIN active_enrollments r
  ),
  best_per_enrollment AS (
    SELECT DISTINCT ON (enrollment_id)
      enrollment_id,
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
        WHEN max_similarity >= p_auto_threshold THEN 'auto'::match_status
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
    model_version = EXCLUDED.model_version;

  GET DIAGNOSTICS v_inserted_count = ROW_COUNT;

  RETURN jsonb_build_object(
    'success', true,
    'photo_id', p_photo_id,
    'event_id', p_event_id,
    'matches_count', v_inserted_count
  );
END;
$$;
