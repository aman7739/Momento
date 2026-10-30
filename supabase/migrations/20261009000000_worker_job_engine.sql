-- Migration: 20261009000000_worker_job_engine.sql
-- Description: Day 16 - Worker job claim engine using FOR UPDATE SKIP LOCKED (C-ENG-04) and job lifecycle RPCs

-- 1. RPC: claim_jobs
-- Atomically claims up to p_batch_size jobs of type p_job_type ready to run.
-- Enforces C-ENG-04: Uses FOR UPDATE SKIP LOCKED to guarantee concurrency safety across multiple workers.
-- Atomically transitions claimed jobs from 'queued' -> 'running', increments attempts, and records started_at.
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
BEGIN
  RETURN QUERY
  WITH ready_jobs AS (
    SELECT j.id
    FROM public.jobs j
    WHERE j.status = 'queued'
      AND j.run_after <= now()
      AND (p_job_type IS NULL OR j.type = p_job_type)
    ORDER BY j.run_after ASC, j.created_at ASC
    LIMIT p_batch_size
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


-- 2. RPC: complete_job
-- Marks a claimed job as 'done' and sets finished_at.
-- If associated photo_id exists in payload, transitions photo processing_status -> 'done'.
CREATE OR REPLACE FUNCTION public.complete_job(
  p_job_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_job RECORD;
  v_photo_id UUID;
BEGIN
  SELECT * INTO v_job FROM public.jobs WHERE id = p_job_id;
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  UPDATE public.jobs
  SET
    status = 'done',
    finished_at = now(),
    error = NULL
  WHERE id = p_job_id;

  -- If detect job for a photo, update photo processing_status
  IF v_job.type = 'detect' AND (v_job.payload->>'photo_id') IS NOT NULL THEN
    v_photo_id := (v_job.payload->>'photo_id')::UUID;
    UPDATE public.photos
    SET processing_status = 'done'
    WHERE id = v_photo_id;
  END IF;

  RETURN TRUE;
END;
$$;


-- 3. RPC: fail_job
-- Handles job failure with exponential backoff or terminal failure after max attempts.
-- Per FM-002: If attempts >= p_max_attempts, marks status -> 'failed'.
-- Otherwise, returns status -> 'queued' with exponential backoff run_after delay.
CREATE OR REPLACE FUNCTION public.fail_job(
  p_job_id       UUID,
  p_error        TEXT,
  p_max_attempts INT DEFAULT 3
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_job            RECORD;
  v_terminal       BOOLEAN;
  v_next_run_after TIMESTAMPTZ;
  v_photo_id       UUID;
BEGIN
  SELECT * INTO v_job FROM public.jobs WHERE id = p_job_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Job not found');
  END IF;

  v_terminal := (v_job.attempts >= p_max_attempts);

  IF v_terminal THEN
    UPDATE public.jobs
    SET
      status = 'failed',
      finished_at = now(),
      error = p_error
    WHERE id = p_job_id;

    -- If terminal failure on detect job, update photo processing_status -> 'failed'
    IF v_job.type = 'detect' AND (v_job.payload->>'photo_id') IS NOT NULL THEN
      v_photo_id := (v_job.payload->>'photo_id')::UUID;
      UPDATE public.photos
      SET processing_status = 'failed'
      WHERE id = v_photo_id;
    END IF;

    RETURN jsonb_build_object(
      'success', true,
      'terminal', true,
      'status', 'failed',
      'attempts', v_job.attempts
    );
  ELSE
    -- Exponential backoff: 30s * (2 ^ (attempts - 1))
    v_next_run_after := now() + ((30 * power(2, GREATEST(0, v_job.attempts - 1)))::TEXT || ' seconds')::INTERVAL;

    UPDATE public.jobs
    SET
      status = 'queued',
      run_after = v_next_run_after,
      error = p_error
    WHERE id = p_job_id;

    RETURN jsonb_build_object(
      'success', true,
      'terminal', false,
      'status', 'queued',
      'attempts', v_job.attempts,
      'run_after', v_next_run_after
    );
  END IF;
END;
$$;


-- 4. RPC: reclaim_stale_jobs
-- Per FM-002: Recovers jobs abandoned if a worker crashed mid-execution.
-- Any job running > p_stale_interval_minutes is re-queued with run_after = now() + 30 seconds.
CREATE OR REPLACE FUNCTION public.reclaim_stale_jobs(
  p_stale_interval_minutes INT DEFAULT 10
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reclaimed_count INT := 0;
BEGIN
  WITH stale AS (
    SELECT id
    FROM public.jobs
    WHERE status = 'running'
      AND started_at < now() - (p_stale_interval_minutes::TEXT || ' minutes')::INTERVAL
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.jobs j
  SET
    status = 'queued',
    run_after = now() + interval '30 seconds',
    error = 'Reclaimed after worker process timeout/crash'
  FROM stale s
  WHERE j.id = s.id;

  GET DIAGNOSTICS v_reclaimed_count = ROW_COUNT;
  RETURN v_reclaimed_count;
END;
$$;

-- Grant execution permissions
GRANT EXECUTE ON FUNCTION public.claim_jobs TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_job TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION public.fail_job TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION public.reclaim_stale_jobs TO service_role, authenticated;
