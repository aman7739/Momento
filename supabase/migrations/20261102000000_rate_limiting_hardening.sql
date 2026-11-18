-- Migration: 20261102000000_rate_limiting_hardening.sql
-- Description: Day 43 - Rate Limiting & Denial-of-Service (DoS) Defense Hardening (C-SEC-05, C-PERF-01, FM-002, THREAT.md §2)

-- 1. Index on join_attempts for high-throughput sliding window rate-limiting
CREATE INDEX IF NOT EXISTS idx_join_attempts_user_window 
ON public.join_attempts(user_id, attempted_at, success);

-- 2. Enhanced claim_jobs RPC with strict batch size clamping
-- Prevents worker memory exhaustion / queue flood attacks by clamping batch size between 1 and 20.
CREATE OR REPLACE FUNCTION public.claim_jobs(
  p_batch_size INT DEFAULT 4,
  p_job_type   public.job_type DEFAULT NULL
)
RETURNS TABLE (
  id          UUID,
  event_id    UUID,
  type        public.job_type,
  status      public.job_status,
  payload     JSONB,
  attempts    INT,
  run_after   TIMESTAMPTZ,
  started_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_batch_limit INT;
BEGIN
  -- Strict bounds clamping: 1 <= batch_size <= 20
  v_batch_limit := LEAST(GREATEST(COALESCE(p_batch_size, 4), 1), 20);

  RETURN QUERY
  WITH ready_jobs AS (
    SELECT j.id
    FROM public.jobs j
    WHERE j.status = 'queued'
      AND j.run_after <= now()
      AND (p_job_type IS NULL OR j.type = p_job_type)
    ORDER BY j.run_after ASC, j.created_at ASC
    LIMIT v_batch_limit
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.jobs j
  SET
    status = 'running',
    started_at = now(),
    attempts = j.attempts + 1
  FROM ready_jobs r
  WHERE j.id = r.id
  RETURNING
    j.id,
    j.event_id,
    j.type,
    j.status,
    j.payload,
    j.attempts,
    j.run_after,
    j.started_at,
    j.created_at;
END;
$$;

-- 3. Helper RPC: check_join_rate_limit
-- Provides client-side visibility into rate limit status without exposing join code validity (C-SEC-05)
CREATE OR REPLACE FUNCTION public.check_join_rate_limit()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_recent_failures INT;
  v_oldest_failure TIMESTAMPTZ;
  v_retry_after INT := 0;
  v_max_failures CONSTANT INT := 5;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT count(*), min(attempted_at)
  INTO v_recent_failures, v_oldest_failure
  FROM public.join_attempts
  WHERE user_id = v_user_id
    AND attempted_at > (now() - INTERVAL '10 minutes')
    AND success = false;

  IF v_recent_failures >= v_max_failures THEN
    -- Calculate seconds remaining until oldest failure falls out of 10-minute window
    v_retry_after := GREATEST(0, EXTRACT(EPOCH FROM (v_oldest_failure + INTERVAL '10 minutes' - now()))::INT);
    RETURN jsonb_build_object(
      'allowed', false,
      'failed_attempts', v_recent_failures,
      'max_attempts', v_max_failures,
      'retry_after_seconds', v_retry_after,
      'error', 'Too many failed join attempts. Please try again later.'
    );
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'failed_attempts', v_recent_failures,
    'max_attempts', v_max_failures,
    'remaining_attempts', v_max_failures - v_recent_failures,
    'retry_after_seconds', 0
  );
END;
$$;
