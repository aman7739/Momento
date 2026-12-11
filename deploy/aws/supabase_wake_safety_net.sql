-- =============================================================================
-- Momento EC2 Wake Safety Net (Phase 4)
-- Runs every 10 minutes via pg_cron to handle any queued jobs missed by the
-- INSERT webhook (for example, if EC2 was mid-shutdown in "stopping" state).
-- Requires: pg_cron, pg_net, and Vault secret named 'momento_wake_secret'.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.wake_worker_if_jobs_queued()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault, net, extensions
AS $$
DECLARE
  v_wake_secret TEXT;
  v_has_queued BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.jobs
    WHERE status = 'queued'
      AND run_after <= now()
  ) INTO v_has_queued;

  IF NOT v_has_queued THEN
    RETURN;
  END IF;

  SELECT decrypted_secret
  INTO v_wake_secret
  FROM vault.decrypted_secrets
  WHERE name = 'momento_wake_secret'
  LIMIT 1;

  IF v_wake_secret IS NULL OR v_wake_secret = '' THEN
    RAISE WARNING 'momento_wake_secret missing in vault.decrypted_secrets';
    RETURN;
  END IF;

  PERFORM net.http_post(
    url := 'https://qyro6c5f24rr2scmfxoqymon7u0faupo.lambda-url.ap-southeast-2.on.aws/',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-wake-secret', v_wake_secret
    ),
    body := '{"source":"pg_cron_safety_net"}'::jsonb,
    timeout_milliseconds := 5000
  );
END;
$$;

REVOKE ALL ON FUNCTION public.wake_worker_if_jobs_queued() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule(jobid)
FROM cron.job
WHERE jobname = 'momento-wake-safety-net';

SELECT cron.schedule(
  'momento-wake-safety-net',
  '*/10 * * * *',
  $$SELECT public.wake_worker_if_jobs_queued();$$
);

SELECT jobid, jobname, schedule, active
FROM cron.job
WHERE jobname = 'momento-wake-safety-net';
