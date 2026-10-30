-- FaceFind pgTAP Test Suite: Day 16 - Worker Job Engine (FOR UPDATE SKIP LOCKED)
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(8);

-- Fixtures:
-- Event 1: e0000000-0000-0000-0000-000000000001
-- Photo 1: p0000000-0000-0000-0000-000000000050

INSERT INTO public.photos (id, event_id, storage_path, sha256_hash, processing_status)
VALUES (
  'p0000000-0000-0000-0000-000000000050',
  'e0000000-0000-0000-0000-000000000001',
  'originals/e0000000-0000-0000-0000-000000000001/p50.jpg',
  '5050505050505050505050505050505050505050505050505050505050505050',
  'uploaded'
)
ON CONFLICT (id) DO NOTHING;

-- Enqueue 3 test detect jobs
INSERT INTO public.jobs (id, event_id, type, status, payload, run_after)
VALUES
  ('j0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'detect', 'queued', jsonb_build_object('photo_id', 'p0000000-0000-0000-0000-000000000050'), now() - interval '1 minute'),
  ('j0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', 'detect', 'queued', jsonb_build_object('photo_id', 'p0000000-0000-0000-0000-000000000050'), now() - interval '10 seconds'),
  ('j0000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000001', 'detect', 'queued', jsonb_build_object('photo_id', 'p0000000-0000-0000-0000-000000000050'), now() + interval '10 minutes')
ON CONFLICT (id) DO NOTHING;

--------------------------------------------------------------------------------
-- TEST 1: claim_jobs returns only ready queued jobs and respects batch size limit
--------------------------------------------------------------------------------
SELECT is(
  (SELECT count(*)::INT FROM public.claim_jobs(2, 'detect')),
  2,
  'claim_jobs claims up to batch limit (2 jobs claimed)'
);

--------------------------------------------------------------------------------
-- TEST 2: Claimed jobs transition to 'running' with started_at set and attempts incremented
--------------------------------------------------------------------------------
SELECT ok(
  EXISTS(
    SELECT 1 FROM public.jobs
    WHERE id = 'j0000000-0000-0000-0000-000000000001'
      AND status = 'running'
      AND started_at IS NOT NULL
      AND attempts = 1
  ),
  'Claimed job transitioned from queued to running with attempts = 1'
);

--------------------------------------------------------------------------------
-- TEST 3: Future job (run_after in future) was not claimed
--------------------------------------------------------------------------------
SELECT is(
  (SELECT status FROM public.jobs WHERE id = 'j0000000-0000-0000-0000-000000000003'),
  'queued'::public.job_status,
  'Future job remains queued'
);

--------------------------------------------------------------------------------
-- TEST 4: complete_job marks job as 'done' and updates photo processing_status
--------------------------------------------------------------------------------
SELECT is(
  public.complete_job('j0000000-0000-0000-0000-000000000001'::UUID),
  true,
  'complete_job returned true'
);

SELECT ok(
  EXISTS(
    SELECT 1 FROM public.jobs
    WHERE id = 'j0000000-0000-0000-0000-000000000001'
      AND status = 'done'
      AND finished_at IS NOT NULL
  ),
  'Job is marked done with finished_at timestamp'
);

--------------------------------------------------------------------------------
-- TEST 5: Photo status updated to 'done' on complete_job
--------------------------------------------------------------------------------
SELECT is(
  (SELECT processing_status FROM public.photos WHERE id = 'p0000000-0000-0000-0000-000000000050'),
  'done'::public.photo_proc_status,
  'Photo processing_status transitioned to done'
);

--------------------------------------------------------------------------------
-- TEST 6: fail_job re-queues with exponential backoff on retryable attempt
--------------------------------------------------------------------------------
SELECT is(
  (public.fail_job('j0000000-0000-0000-0000-000000000002'::UUID, 'Transient memory warning', 3)->>'terminal')::BOOLEAN,
  false,
  'fail_job is non-terminal when attempts < 3'
);

--------------------------------------------------------------------------------
-- TEST 7: reclaim_stale_jobs recovers abandoned running jobs
--------------------------------------------------------------------------------
-- Artificially simulate stale running job (started 15 minutes ago)
UPDATE public.jobs
SET status = 'running', started_at = now() - interval '15 minutes'
WHERE id = 'j0000000-0000-0000-0000-000000000002';

SELECT is(
  public.reclaim_stale_jobs(10),
  1,
  'reclaim_stale_jobs reclaims 1 abandoned job'
);

SELECT * FROM finish();

ROLLBACK;
