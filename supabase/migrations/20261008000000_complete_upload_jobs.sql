-- Migration: 20261008000000_complete_upload_jobs.sql
-- Description: Day 12 - Completion and jobs RPCs (complete_photo_upload, complete_upload_batch, get_event_photo_stats)

-- 1. RPC: complete_photo_upload
-- Invoked upon successful client upload of an image file to Supabase Storage.
-- Atomically inserts the photo row into public.photos and enqueues a 'detect' job into public.jobs.
-- Automatically handles duplicate sha256 hashes gracefully via ON CONFLICT DO NOTHING.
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
  -- 1. Verify caller authentication
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- 2. Verify event exists
  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found';
  END IF;

  -- 3. Verify caller is event owner (C-SEC-04)
  IF NOT public.is_event_owner(p_event_id) THEN
    RAISE EXCEPTION 'Not authorized: only event owner can record photo uploads';
  END IF;

  -- 4. Verify input arguments
  IF p_photo_id IS NULL THEN
    RAISE EXCEPTION 'Photo ID is required';
  END IF;

  IF p_storage_path IS NULL OR length(trim(p_storage_path)) = 0 THEN
    RAISE EXCEPTION 'Storage path cannot be empty';
  END IF;

  IF p_sha256_hash IS NULL OR length(trim(p_sha256_hash)) != 64 THEN
    RAISE EXCEPTION 'Valid 64-character SHA-256 hash is required';
  END IF;

  -- 5. Insert photo record with deduplication conflict handling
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
    'uploaded'
  )
  ON CONFLICT (event_id, sha256_hash) DO NOTHING
  RETURNING id INTO v_inserted_photo_id;

  -- 6. If duplicate hash already existed for this event
  IF v_inserted_photo_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', true,
      'duplicate', true,
      'photo_id', p_photo_id
    );
  END IF;

  -- 7. Enqueue face detection job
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
      'photo_id', p_photo_id,
      'storage_path', p_storage_path
    ),
    0,
    now()
  )
  RETURNING id INTO v_job_id;

  RETURN jsonb_build_object(
    'success', true,
    'duplicate', false,
    'photo_id', p_photo_id,
    'job_id', v_job_id
  );
END;
$$;


-- 2. RPC: complete_upload_batch
-- Batch completion helper taking an array of uploaded items.
-- Inserts all non-duplicate photos and creates corresponding 'detect' jobs in a single round-trip.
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
  v_user_id         UUID;
  v_event           RECORD;
  v_item            JSONB;
  v_photo_id        UUID;
  v_storage_path    TEXT;
  v_sha256_hash     TEXT;
  v_width           INT;
  v_height          INT;
  v_inserted_id     UUID;
  v_job_id          UUID;
  v_inserted_count  INT := 0;
  v_duplicate_count INT := 0;
  v_total_processed INT := 0;
BEGIN
  -- 1. Check authentication
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- 2. Verify event exists
  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found';
  END IF;

  -- 3. Verify event ownership
  IF NOT public.is_event_owner(p_event_id) THEN
    RAISE EXCEPTION 'Not authorized: only event owner can record photo uploads';
  END IF;

  -- 4. Validate items array
  IF p_items IS NULL OR jsonb_typeof(p_items) != 'array' THEN
    RAISE EXCEPTION 'Items must be a JSON array';
  END IF;

  -- 5. Iterate through items
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_total_processed := v_total_processed + 1;
    v_photo_id     := (v_item->>'photo_id')::UUID;
    v_storage_path := v_item->>'storage_path';
    v_sha256_hash  := lower(trim(v_item->>'sha256_hash'));
    v_width        := (v_item->>'width')::INT;
    v_height       := (v_item->>'height')::INT;

    IF v_photo_id IS NULL OR v_storage_path IS NULL OR length(v_sha256_hash) != 64 THEN
      CONTINUE;
    END IF;

    -- Insert photo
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
      v_photo_id,
      p_event_id,
      v_storage_path,
      v_sha256_hash,
      v_width,
      v_height,
      'uploaded'
    )
    ON CONFLICT (event_id, sha256_hash) DO NOTHING
    RETURNING id INTO v_inserted_id;

    IF v_inserted_id IS NULL THEN
      v_duplicate_count := v_duplicate_count + 1;
    ELSE
      v_inserted_count := v_inserted_count + 1;

      -- Enqueue detect job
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
          'photo_id', v_photo_id,
          'storage_path', v_storage_path
        ),
        0,
        now()
      );
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'inserted_count', v_inserted_count,
    'duplicate_count', v_duplicate_count,
    'total_processed', v_total_processed
  );
END;
$$;


-- 3. RPC: get_event_photo_stats
-- Returns aggregated photo counts by status for the specified event.
CREATE OR REPLACE FUNCTION public.get_event_photo_stats(
  p_event_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_event   RECORD;
  v_stats   JSONB;
BEGIN
  -- 1. Check authentication
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- 2. Verify event exists
  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found';
  END IF;

  -- 3. Verify event ownership (or active member access)
  IF NOT public.is_event_owner(p_event_id) THEN
    RAISE EXCEPTION 'Not authorized: only event owner can view event photo stats';
  END IF;

  -- 4. Calculate counts
  SELECT jsonb_build_object(
    'total', COALESCE(count(*)::INT, 0),
    'uploaded', COALESCE(count(*) FILTER (WHERE processing_status = 'uploaded')::INT, 0),
    'queued', COALESCE(count(*) FILTER (WHERE processing_status = 'queued')::INT, 0),
    'processing', COALESCE(count(*) FILTER (WHERE processing_status = 'processing')::INT, 0),
    'done', COALESCE(count(*) FILTER (WHERE processing_status = 'done')::INT, 0),
    'failed', COALESCE(count(*) FILTER (WHERE processing_status = 'failed')::INT, 0)
  )
  INTO v_stats
  FROM public.photos
  WHERE event_id = p_event_id;

  RETURN v_stats;
END;
$$;

-- Grant execution permissions to authenticated users
GRANT EXECUTE ON FUNCTION public.complete_photo_upload TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_upload_batch TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_event_photo_stats TO authenticated;
