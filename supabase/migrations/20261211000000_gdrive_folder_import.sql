-- Migration: 20261211000000_gdrive_folder_import.sql
-- Description: Google Drive shareable folder linking with zero Supabase original storage (ADR-009).
-- Adds 'import_drive' job_type, job heartbeat_at for long-running imports, Drive source metadata
-- on public.photos with dual deduplication, RLS-protected public.drive_imports tracking table,
-- authenticated enqueue_drive_import RPC, server-only worker/proxy RPCs, and updated client RPCs
-- that never expose external_file_id to browsers.

-- 1. Extend job_type enum for Google Drive folder import jobs
ALTER TYPE public.job_type ADD VALUE IF NOT EXISTS 'import_drive';

-- 2. Add heartbeat_at to public.jobs so long-running Drive imports are not prematurely reclaimed
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS heartbeat_at TIMESTAMPTZ;

-- 3. Add Drive source metadata columns & dual deduplication index to public.photos
ALTER TABLE public.photos
  ADD COLUMN IF NOT EXISTS source_type TEXT NOT NULL DEFAULT 'upload' CHECK (source_type IN ('upload', 'gdrive')),
  ADD COLUMN IF NOT EXISTS external_file_id TEXT,
  ADD COLUMN IF NOT EXISTS external_filename TEXT,
  ADD COLUMN IF NOT EXISTS external_mime_type TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_photos_event_drive_file
  ON public.photos(event_id, external_file_id)
  WHERE external_file_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_photos_event_source_type
  ON public.photos(event_id, source_type);

-- 4. Create RLS-protected drive_imports table (C-SEC-03)
CREATE TABLE IF NOT EXISTS public.drive_imports (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id                 UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  folder_id                TEXT NOT NULL,
  folder_url               TEXT NOT NULL,
  include_subfolders       BOOLEAN NOT NULL DEFAULT false,
  status                   public.job_status NOT NULL DEFAULT 'queued',
  total_found              INT NOT NULL DEFAULT 0,
  processed_count          INT NOT NULL DEFAULT 0,
  already_imported_count   INT NOT NULL DEFAULT 0,
  unsupported_format_count INT NOT NULL DEFAULT 0,
  oversized_count          INT NOT NULL DEFAULT 0,
  failed_count             INT NOT NULL DEFAULT 0,
  skipped_files            JSONB NOT NULL DEFAULT '[]'::jsonb,
  error                    TEXT,
  job_id                   UUID REFERENCES public.jobs(id) ON DELETE SET NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_drive_imports_event_created
  ON public.drive_imports(event_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_drive_imports_event_folder_status
  ON public.drive_imports(event_id, folder_id, status);

ALTER TABLE public.drive_imports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "drive_imports_owner_select" ON public.drive_imports;
CREATE POLICY "drive_imports_owner_select"
  ON public.drive_imports FOR SELECT
  TO authenticated
  USING (public.is_event_owner(event_id));

GRANT SELECT ON TABLE public.drive_imports TO authenticated;
GRANT ALL ON TABLE public.drive_imports TO service_role;

-- 5. Update claim_jobs to record initial heartbeat_at (preserving [1, 20] clamping)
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
    heartbeat_at = now(),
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

-- 6. RPC: touch_job_heartbeat (service_role only)
CREATE OR REPLACE FUNCTION public.touch_job_heartbeat(
  p_job_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.jobs
  SET heartbeat_at = now()
  WHERE id = p_job_id
    AND status = 'running';

  RETURN FOUND;
END;
$$;

-- 7. Update reclaim_stale_jobs to respect heartbeat_at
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
  v_interval INTERVAL;
BEGIN
  v_interval := (GREATEST(1, COALESCE(p_stale_interval_minutes, 10))::TEXT || ' minutes')::INTERVAL;

  WITH stale AS (
    SELECT id
    FROM public.jobs
    WHERE status = 'running'
      AND COALESCE(heartbeat_at, started_at) < now() - v_interval
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.jobs j
  SET
    status = 'queued',
    run_after = now() + interval '30 seconds',
    heartbeat_at = NULL,
    error = 'Reclaimed after worker process timeout/crash'
  FROM stale s
  WHERE j.id = s.id;

  GET DIAGNOSTICS v_reclaimed_count = ROW_COUNT;
  RETURN v_reclaimed_count;
END;
$$;

-- 8. RPC: enqueue_drive_import (authenticated event owner only)
CREATE OR REPLACE FUNCTION public.enqueue_drive_import(
  p_event_id           UUID,
  p_drive_url          TEXT,
  p_include_subfolders BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id          UUID;
  v_event            RECORD;
  v_clean_url        TEXT;
  v_folder_id        TEXT;
  v_existing_import  UUID;
  v_import_id        UUID;
  v_job_id           UUID;
  v_subfolders       BOOLEAN := COALESCE(p_include_subfolders, false);
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found';
  END IF;

  IF NOT public.is_event_owner(p_event_id) THEN
    RAISE EXCEPTION 'Not authorized: only event owner can import photos from Google Drive';
  END IF;

  IF v_event.status <> 'active' THEN
    RAISE EXCEPTION 'Event is not active (status: %). Cannot import photos to closed or archived events.', v_event.status;
  END IF;

  v_clean_url := trim(COALESCE(p_drive_url, ''));
  IF v_clean_url = '' OR length(v_clean_url) > 2048 THEN
    RAISE EXCEPTION 'A valid Google Drive folder URL is required';
  END IF;

  -- Strict host allowlist against SSRF: must be https://drive.google.com/...
  IF v_clean_url !~* '^https://drive\.google\.com/' THEN
    RAISE EXCEPTION 'Invalid URL: only https://drive.google.com/ folder links are supported';
  END IF;

  -- Extract folder ID from supported Google Drive folder URL patterns
  v_folder_id := COALESCE(
    substring(v_clean_url FROM '^https://drive\.google\.com/drive/(?:u/\d+/)?(?:mobile/)?folders/([A-Za-z0-9_-]{10,128})'),
    substring(v_clean_url FROM '^https://drive\.google\.com/(?:open|folderview)\?(?:[^#]*&)?id=([A-Za-z0-9_-]{10,128})')
  );

  IF v_folder_id IS NULL OR length(v_folder_id) < 10 THEN
    RAISE EXCEPTION 'Could not extract a valid Google Drive folder ID from the URL';
  END IF;

  -- Prevent duplicate concurrent import of the same folder in this event
  SELECT id INTO v_existing_import
  FROM public.drive_imports
  WHERE event_id = p_event_id
    AND folder_id = v_folder_id
    AND status IN ('queued', 'running')
  LIMIT 1;

  IF v_existing_import IS NOT NULL THEN
    RAISE EXCEPTION 'An import for this Google Drive folder is already queued or running';
  END IF;

  INSERT INTO public.drive_imports (
    event_id,
    folder_id,
    folder_url,
    include_subfolders,
    status
  )
  VALUES (
    p_event_id,
    v_folder_id,
    v_clean_url,
    v_subfolders,
    'queued'
  )
  RETURNING id INTO v_import_id;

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
    'import_drive'::public.job_type,
    'queued',
    jsonb_build_object(
      'type', 'import_drive',
      'event_id', p_event_id,
      'import_id', v_import_id,
      'folder_id', v_folder_id,
      'include_subfolders', v_subfolders
    ),
    0,
    now()
  )
  RETURNING id INTO v_job_id;

  UPDATE public.drive_imports
  SET job_id = v_job_id,
      updated_at = now()
  WHERE id = v_import_id;

  RETURN jsonb_build_object(
    'success', true,
    'import_id', v_import_id,
    'job_id', v_job_id,
    'event_id', p_event_id,
    'folder_id', v_folder_id,
    'include_subfolders', v_subfolders,
    'status', 'queued'
  );
END;
$$;

-- 9. Worker RPC: get_existing_drive_file_ids (service_role only)
CREATE OR REPLACE FUNCTION public.get_existing_drive_file_ids(
  p_event_id UUID
)
RETURNS TEXT[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ids TEXT[];
BEGIN
  SELECT COALESCE(array_agg(external_file_id), ARRAY[]::TEXT[])
  INTO v_ids
  FROM public.photos
  WHERE event_id = p_event_id
    AND external_file_id IS NOT NULL;

  RETURN COALESCE(v_ids, ARRAY[]::TEXT[]);
END;
$$;

-- 10. Worker RPC: register_drive_photo (service_role only)
CREATE OR REPLACE FUNCTION public.register_drive_photo(
  p_event_id           UUID,
  p_external_file_id   TEXT,
  p_external_filename  TEXT,
  p_external_mime_type TEXT,
  p_sha256_hash        TEXT,
  p_width              INT DEFAULT NULL,
  p_height             INT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_photo_id          UUID;
  v_existing_id       UUID;
  v_clean_file_id     TEXT;
  v_clean_filename    TEXT;
  v_clean_mime        TEXT;
  v_clean_hash        TEXT;
BEGIN
  v_clean_file_id := trim(COALESCE(p_external_file_id, ''));
  v_clean_filename := left(trim(COALESCE(p_external_filename, 'photo.jpg')), 255);
  v_clean_mime := lower(trim(COALESCE(p_external_mime_type, '')));
  v_clean_hash := lower(trim(COALESCE(p_sha256_hash, '')));

  IF v_clean_file_id = '' THEN
    RAISE EXCEPTION 'external_file_id is required';
  END IF;

  IF v_clean_mime NOT IN ('image/jpeg', 'image/png', 'image/webp') THEN
    RAISE EXCEPTION 'Unsupported Drive image MIME type: %', v_clean_mime;
  END IF;

  IF length(v_clean_hash) <> 64 THEN
    RAISE EXCEPTION 'Valid 64-character SHA-256 hash is required';
  END IF;

  -- Check dual deduplication first (external_file_id OR sha256_hash)
  SELECT id INTO v_existing_id
  FROM public.photos
  WHERE event_id = p_event_id
    AND (external_file_id = v_clean_file_id OR sha256_hash = v_clean_hash)
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'success', true,
      'duplicate', true,
      'reason', 'already_imported',
      'photo_id', v_existing_id
    );
  END IF;

  v_photo_id := gen_random_uuid();

  INSERT INTO public.photos (
    id,
    event_id,
    storage_path,
    sha256_hash,
    width,
    height,
    processing_status,
    source_type,
    external_file_id,
    external_filename,
    external_mime_type
  )
  VALUES (
    v_photo_id,
    p_event_id,
    'gdrive/' || p_event_id::TEXT || '/' || v_photo_id::TEXT,
    v_clean_hash,
    p_width,
    p_height,
    'processing',
    'gdrive',
    v_clean_file_id,
    v_clean_filename,
    v_clean_mime
  )
  ON CONFLICT DO NOTHING
  RETURNING id INTO v_existing_id;

  IF v_existing_id IS NULL THEN
    SELECT id INTO v_existing_id
    FROM public.photos
    WHERE event_id = p_event_id
      AND (external_file_id = v_clean_file_id OR sha256_hash = v_clean_hash)
    LIMIT 1;

    RETURN jsonb_build_object(
      'success', true,
      'duplicate', true,
      'reason', 'already_imported',
      'photo_id', v_existing_id
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'duplicate', false,
    'photo_id', v_existing_id
  );
END;
$$;

-- 11. Worker RPC: update_drive_import_progress (service_role only)
CREATE OR REPLACE FUNCTION public.update_drive_import_progress(
  p_import_id                UUID,
  p_status                   public.job_status,
  p_total_found              INT DEFAULT NULL,
  p_processed_count          INT DEFAULT NULL,
  p_already_imported_count   INT DEFAULT NULL,
  p_unsupported_format_count INT DEFAULT NULL,
  p_oversized_count          INT DEFAULT NULL,
  p_failed_count             INT DEFAULT NULL,
  p_skipped_files            JSONB DEFAULT NULL,
  p_error                    TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bounded_skipped JSONB;
BEGIN
  IF p_skipped_files IS NOT NULL AND jsonb_typeof(p_skipped_files) = 'array' THEN
    SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
    INTO v_bounded_skipped
    FROM (
      SELECT elem
      FROM jsonb_array_elements(p_skipped_files) WITH ORDINALITY AS t(elem, ord)
      WHERE ord <= 50
    ) s;
  END IF;

  UPDATE public.drive_imports
  SET
    status                   = COALESCE(p_status, status),
    total_found              = COALESCE(p_total_found, total_found),
    processed_count          = COALESCE(p_processed_count, processed_count),
    already_imported_count   = COALESCE(p_already_imported_count, already_imported_count),
    unsupported_format_count = COALESCE(p_unsupported_format_count, unsupported_format_count),
    oversized_count          = COALESCE(p_oversized_count, oversized_count),
    failed_count             = COALESCE(p_failed_count, failed_count),
    skipped_files            = COALESCE(v_bounded_skipped, skipped_files),
    error                    = p_error,
    updated_at               = now()
  WHERE id = p_import_id;

  RETURN FOUND;
END;
$$;

-- 12. Proxy RPC: get_drive_download_target (service_role ONLY — never exposed to browsers)
CREATE OR REPLACE FUNCTION public.get_drive_download_target(
  p_photo_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_photo RECORD;
BEGIN
  SELECT
    id,
    event_id,
    source_type,
    external_file_id,
    external_filename,
    external_mime_type
  INTO v_photo
  FROM public.photos
  WHERE id = p_photo_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'photo_id', v_photo.id,
    'event_id', v_photo.event_id,
    'source_type', v_photo.source_type,
    'external_file_id', v_photo.external_file_id,
    'external_filename', v_photo.external_filename,
    'external_mime_type', v_photo.external_mime_type
  );
END;
$$;

-- 13. Update get_my_photos to include source_type and external_filename (never external_file_id)
CREATE OR REPLACE FUNCTION public.get_my_photos(
  p_event_id UUID,
  p_cursor   TIMESTAMPTZ DEFAULT NULL,
  p_limit    INT DEFAULT 20
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_enrollment_id UUID;
  v_total_count INT := 0;
  v_limit INT;
  v_photos JSONB := '[]'::jsonb;
  v_next_cursor TIMESTAMPTZ := NULL;
  v_has_more BOOLEAN := false;
  v_row_count INT := 0;
  v_record RECORD;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  v_limit := COALESCE(p_limit, 20);
  IF v_limit < 1 THEN
    v_limit := 20;
  ELSIF v_limit > 100 THEN
    v_limit := 100;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.consents
    WHERE user_id = v_user_id
      AND event_id = p_event_id
      AND withdrawn_at IS NULL
  ) THEN
    RETURN jsonb_build_object(
      'photos', '[]'::jsonb,
      'next_cursor', NULL,
      'has_more', false,
      'total_count', 0,
      'error', 'consent_required'
    );
  END IF;

  SELECT id INTO v_enrollment_id
  FROM public.enrollments
  WHERE user_id = v_user_id
    AND event_id = p_event_id
    AND status = 'complete';

  IF v_enrollment_id IS NULL THEN
    RETURN jsonb_build_object(
      'photos', '[]'::jsonb,
      'next_cursor', NULL,
      'has_more', false,
      'total_count', 0
    );
  END IF;

  SELECT COUNT(*) INTO v_total_count
  FROM public.matches m
  WHERE m.enrollment_id = v_enrollment_id
    AND m.event_id = p_event_id
    AND m.status IN ('auto', 'accepted');

  FOR v_record IN
    SELECT
      m.id AS match_id,
      m.photo_id,
      m.status::text AS match_status,
      m.created_at AS match_created_at,
      p.storage_path,
      COALESCE(p.thumbnail_path, 'thumbs/' || p_event_id::text || '/' || p.id::text || '.webp') AS thumbnail_path,
      p.source_type,
      p.external_filename,
      p.created_at AS photo_created_at,
      p.width,
      p.height
    FROM public.matches m
    JOIN public.photos p ON p.id = m.photo_id
    WHERE m.enrollment_id = v_enrollment_id
      AND m.event_id = p_event_id
      AND m.status IN ('auto', 'accepted')
      AND (p_cursor IS NULL OR m.created_at < p_cursor)
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT (v_limit + 1)
  LOOP
    v_row_count := v_row_count + 1;

    IF v_row_count <= v_limit THEN
      v_photos := v_photos || jsonb_build_array(
        jsonb_build_object(
          'match_id', v_record.match_id,
          'photo_id', v_record.photo_id,
          'storage_path', v_record.storage_path,
          'thumbnail_path', v_record.thumbnail_path,
          'source_type', v_record.source_type,
          'external_filename', v_record.external_filename,
          'status', v_record.match_status,
          'created_at', v_record.match_created_at,
          'photo_created_at', v_record.photo_created_at,
          'width', v_record.width,
          'height', v_record.height
        )
      );
      v_next_cursor := v_record.match_created_at;
    ELSE
      v_has_more := true;
    END IF;
  END LOOP;

  IF NOT v_has_more THEN
    v_next_cursor := NULL;
  END IF;

  RETURN jsonb_build_object(
    'photos', v_photos,
    'next_cursor', v_next_cursor,
    'has_more', v_has_more,
    'total_count', v_total_count
  );
END;
$$;

-- 14. Update get_photo_download_access to include source_type & filename while NEVER exposing external_file_id
CREATE OR REPLACE FUNCTION public.get_photo_download_access(
  p_photo_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_photo RECORD;
  v_is_matched BOOLEAN := false;
  v_is_owner BOOLEAN := false;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT
    p.id,
    p.event_id,
    p.storage_path,
    p.source_type,
    p.external_filename,
    p.external_mime_type
  INTO v_photo
  FROM public.photos p
  WHERE p.id = p_photo_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'photo_id', p_photo_id,
      'storage_path', NULL,
      'source_type', NULL,
      'allowed', false,
      'error', 'Photo not found'
    );
  END IF;

  SELECT public.is_event_owner(v_photo.event_id) INTO v_is_owner;

  IF NOT v_is_owner THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.matches m
      JOIN public.enrollments e ON e.id = m.enrollment_id
      JOIN public.consents c ON c.user_id = e.user_id AND c.event_id = e.event_id
      WHERE m.photo_id = p_photo_id
        AND e.user_id = v_user_id
        AND m.status IN ('auto', 'accepted')
        AND c.withdrawn_at IS NULL
    ) INTO v_is_matched;
  END IF;

  IF NOT (v_is_owner OR v_is_matched) THEN
    RETURN jsonb_build_object(
      'photo_id', p_photo_id,
      'storage_path', NULL,
      'source_type', NULL,
      'allowed', false,
      'error', 'Access denied: No accepted match or event ownership'
    );
  END IF;

  RETURN jsonb_build_object(
    'photo_id', v_photo.id,
    'event_id', v_photo.event_id,
    'storage_path', CASE WHEN v_photo.source_type = 'gdrive' THEN NULL ELSE v_photo.storage_path END,
    'source_type', v_photo.source_type,
    'external_filename', v_photo.external_filename,
    'external_mime_type', v_photo.external_mime_type,
    'allowed', true
  );
END;
$$;

-- 15. Update purge_event_data to also delete drive_imports (preserving event_purged audit log)
CREATE OR REPLACE FUNCTION public.purge_event_data(
  p_event_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted_matches INT := 0;
  v_deleted_embeddings INT := 0;
  v_deleted_enrollments INT := 0;
  v_deleted_faces INT := 0;
  v_deleted_photos INT := 0;
  v_deleted_drive_imports INT := 0;
BEGIN
  DELETE FROM public.matches
  WHERE event_id = p_event_id;
  GET DIAGNOSTICS v_deleted_matches = ROW_COUNT;

  DELETE FROM public.enrollment_embeddings
  WHERE enrollment_id IN (
    SELECT id FROM public.enrollments WHERE event_id = p_event_id
  );
  GET DIAGNOSTICS v_deleted_embeddings = ROW_COUNT;

  DELETE FROM public.enrollments
  WHERE event_id = p_event_id;
  GET DIAGNOSTICS v_deleted_enrollments = ROW_COUNT;

  DELETE FROM public.faces
  WHERE event_id = p_event_id;
  GET DIAGNOSTICS v_deleted_faces = ROW_COUNT;

  DELETE FROM public.photos
  WHERE event_id = p_event_id;
  GET DIAGNOSTICS v_deleted_photos = ROW_COUNT;

  DELETE FROM public.drive_imports
  WHERE event_id = p_event_id;
  GET DIAGNOSTICS v_deleted_drive_imports = ROW_COUNT;

  UPDATE public.events
  SET status = 'archived'
  WHERE id = p_event_id;

  INSERT INTO public.audit_log (
    event_id,
    actor_id,
    action,
    target_type,
    target_id,
    metadata
  ) VALUES (
    p_event_id,
    auth.uid(),
    'event_purged',
    'event',
    p_event_id,
    jsonb_build_object(
      'deleted_matches', v_deleted_matches,
      'deleted_embeddings', v_deleted_embeddings,
      'deleted_enrollments', v_deleted_enrollments,
      'deleted_faces', v_deleted_faces,
      'deleted_photos', v_deleted_photos,
      'deleted_drive_imports', v_deleted_drive_imports,
      'purged_at', now()
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'event_id', p_event_id,
    'deleted_matches', v_deleted_matches,
    'deleted_embeddings', v_deleted_embeddings,
    'deleted_enrollments', v_deleted_enrollments,
    'deleted_faces', v_deleted_faces,
    'deleted_photos', v_deleted_photos,
    'deleted_drive_imports', v_deleted_drive_imports
  );
END;
$$;

-- 16. Explicit least-privilege EXECUTE grants
REVOKE ALL ON FUNCTION public.enqueue_drive_import(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enqueue_drive_import(UUID, TEXT, BOOLEAN) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.touch_job_heartbeat(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.touch_job_heartbeat(UUID) TO service_role;

REVOKE ALL ON FUNCTION public.get_existing_drive_file_ids(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_existing_drive_file_ids(UUID) TO service_role;

REVOKE ALL ON FUNCTION public.register_drive_photo(UUID, TEXT, TEXT, TEXT, TEXT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_drive_photo(UUID, TEXT, TEXT, TEXT, TEXT, INT, INT) TO service_role;

REVOKE ALL ON FUNCTION public.update_drive_import_progress(UUID, public.job_status, INT, INT, INT, INT, INT, INT, JSONB, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_drive_import_progress(UUID, public.job_status, INT, INT, INT, INT, INT, INT, JSONB, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.get_drive_download_target(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_drive_download_target(UUID) TO service_role;

GRANT EXECUTE ON FUNCTION public.get_my_photos(UUID, TIMESTAMPTZ, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_photo_download_access(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_jobs(INT, public.job_type) TO service_role;
GRANT EXECUTE ON FUNCTION public.reclaim_stale_jobs(INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.purge_event_data(UUID) TO service_role;
