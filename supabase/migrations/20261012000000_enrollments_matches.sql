-- Migration: 20261012000000_enrollments_matches.sql
-- Description: Day 22 - Enrollments, enrollment embeddings, matches schema, RLS policies, and record_consent_and_enroll RPC

-- 1. ENUMERATIONS
DO $$ BEGIN
  CREATE TYPE enrollment_status AS ENUM ('pending', 'complete', 'failed', 'withdrawn');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 2. ENROLLMENTS TABLE
-- Tracks guest enrollment lifecycle per event
CREATE TABLE IF NOT EXISTS public.enrollments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_id   UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  status     enrollment_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, event_id)
);

CREATE INDEX IF NOT EXISTS idx_enrollments_user_event ON public.enrollments(user_id, event_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_event_id ON public.enrollments(event_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_status ON public.enrollments(status);

-- 3. ENROLLMENT EMBEDDINGS TABLE
-- Stores 512-d ArcFace reference vectors extracted from guest selfies
-- Notice: raw selfies are purged from storage post-enrollment (C-PRIV-02, ADR-007)
CREATE TABLE IF NOT EXISTS public.enrollment_embeddings (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id UUID NOT NULL REFERENCES public.enrollments(id) ON DELETE CASCADE,
  embedding     vector(512) NOT NULL,
  quality_score FLOAT,
  model_version TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_enrollment_embeddings_enrollment_id ON public.enrollment_embeddings(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_enrollment_embeddings_vector ON public.enrollment_embeddings USING hnsw (embedding vector_cosine_ops);

-- 4. MATCHES TABLE
-- Stores face recognition matches linking guest enrollments with event photos
CREATE TABLE IF NOT EXISTS public.matches (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id UUID NOT NULL REFERENCES public.enrollments(id) ON DELETE CASCADE,
  photo_id      UUID NOT NULL REFERENCES public.photos(id) ON DELETE CASCADE,
  face_id       UUID NOT NULL REFERENCES public.faces(id) ON DELETE CASCADE,
  event_id      UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  similarity    FLOAT NOT NULL,
  status        match_status NOT NULL DEFAULT 'auto',
  source        match_source NOT NULL DEFAULT 'automatic',
  model_version TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (enrollment_id, photo_id)
);

CREATE INDEX IF NOT EXISTS idx_matches_event_status ON public.matches(event_id, status);
CREATE INDEX IF NOT EXISTS idx_matches_enrollment_id ON public.matches(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_matches_photo_id ON public.matches(photo_id);

-- 5. ROW LEVEL SECURITY (RLS) POLICIES

-- Enrollments RLS
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "enrollments_user_all" ON public.enrollments;
CREATE POLICY "enrollments_user_all"
  ON public.enrollments FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "enrollments_photographer_select" ON public.enrollments;
CREATE POLICY "enrollments_photographer_select"
  ON public.enrollments FOR SELECT
  TO authenticated
  USING (public.is_event_owner(event_id));

-- Enrollment Embeddings RLS
-- Embeddings NEVER leave the server (C-SEC-06). Normal clients have no direct access.
ALTER TABLE public.enrollment_embeddings ENABLE ROW LEVEL SECURITY;

-- Matches RLS
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;

-- Guests can only view their own 'auto' or 'accepted' matches (never 'review' or 'rejected')
DROP POLICY IF EXISTS "matches_guest_select" ON public.matches;
CREATE POLICY "matches_guest_select"
  ON public.matches FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.enrollments e
      WHERE e.id = matches.enrollment_id
        AND e.user_id = auth.uid()
    )
    AND status IN ('auto', 'accepted')
  );

-- Event owners (photographers) can view and manage all matches for their event (review queue)
DROP POLICY IF EXISTS "matches_owner_all" ON public.matches;
CREATE POLICY "matches_owner_all"
  ON public.matches FOR ALL
  TO authenticated
  USING (public.is_event_owner(event_id))
  WITH CHECK (public.is_event_owner(event_id));

-- 6. RPC: record_consent_and_enroll
-- Enforces:
--   - Caller authentication
--   - Active event membership
--   - C-PRIV-01: Explicit DPDP consent record created before enqueuing enrollment job
--   - C-PRIV-04: Records semantic notice_version
--   - C-PERF-02: Validates selfie paths count between 3 and 7
--   - Enqueues 'enroll' job in public.jobs queue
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

  -- 2. Verify active event membership
  SELECT * INTO v_membership
  FROM public.event_members
  WHERE event_id = p_event_id AND user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'You are not a member of this event. Join the event first.';
  END IF;

  IF v_membership.status <> 'active' THEN
    RAISE EXCEPTION 'Your membership is not active (status: %). Awaiting photographer approval.', v_membership.status;
  END IF;

  -- 3. Validate selfie count (C-PERF-02: 3 to 7 selfies)
  v_selfie_count := COALESCE(array_length(p_selfie_paths, 1), 0);
  IF v_selfie_count < 3 OR v_selfie_count > 7 THEN
    RAISE EXCEPTION 'Enrollment requires between 3 and 7 selfies (received: %)', v_selfie_count;
  END IF;

  -- 4. Record consent per C-PRIV-01 and C-PRIV-04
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

  -- 5. Create or update enrollment record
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

  -- 6. Enqueue 'enroll' job in public.jobs queue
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
      'event_id', p_event_id,
      'enrollment_id', v_enrollment_id,
      'user_id', v_user_id,
      'selfie_paths', p_selfie_paths
    )
  )
  RETURNING id INTO v_job_id;

  -- 7. Return structured enrollment confirmation
  RETURN jsonb_build_object(
    'enrollment_id', v_enrollment_id,
    'event_id', p_event_id,
    'user_id', v_user_id,
    'job_id', v_job_id,
    'status', 'pending',
    'selfie_count', v_selfie_count,
    'notice_version', v_version
  );
END;
$$;

-- 7. RPC: get_guest_enrollment_status
-- Returns current guest enrollment & consent state for an event
CREATE OR REPLACE FUNCTION public.get_guest_enrollment_status(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_consent RECORD;
  v_enrollment RECORD;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_consent
  FROM public.consents
  WHERE event_id = p_event_id AND user_id = v_user_id;

  SELECT * INTO v_enrollment
  FROM public.enrollments
  WHERE event_id = p_event_id AND user_id = v_user_id;

  RETURN jsonb_build_object(
    'event_id', p_event_id,
    'user_id', v_user_id,
    'has_consent', (v_consent.id IS NOT NULL AND v_consent.withdrawn_at IS NULL),
    'notice_version', v_consent.notice_version,
    'consented_at', v_consent.consented_at,
    'withdrawn_at', v_consent.withdrawn_at,
    'enrollment_id', v_enrollment.id,
    'status', COALESCE(v_enrollment.status::TEXT, 'none'),
    'created_at', v_enrollment.created_at
  );
END;
$$;
