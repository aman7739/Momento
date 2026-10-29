-- Migration: 20261006000000_photos_jobs.sql
-- Description: Day 9 - Photos and Jobs tables with deduplication index, RLS policies, and get_signed_upload_urls RPC

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. PHOTOS TABLE
-- Stores metadata and processing status for each uploaded photo.
-- Deduplication is enforced per event using SHA-256 hash.
CREATE TABLE IF NOT EXISTS public.photos (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id          UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  storage_path      TEXT NOT NULL,  -- originals/{event_id}/{photo_id}.{ext}
  thumbnail_path    TEXT,           -- thumbs/{event_id}/{photo_id}.webp
  sha256_hash       TEXT NOT NULL,
  width             INT,
  height            INT,
  processing_status photo_proc_status NOT NULL DEFAULT 'uploaded',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_photos_event_sha256 UNIQUE (event_id, sha256_hash)
);

-- Indexes for photos
CREATE INDEX IF NOT EXISTS idx_photos_event_status ON public.photos(event_id, processing_status);
CREATE INDEX IF NOT EXISTS idx_photos_event_id ON public.photos(event_id);
CREATE INDEX IF NOT EXISTS idx_photos_sha256 ON public.photos(sha256_hash);

-- 2. JOBS TABLE
-- Background task queue for worker processing (face detection, enrollment, matching, cleanup).
CREATE TABLE IF NOT EXISTS public.jobs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id    UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  type        job_type NOT NULL,
  status      job_status NOT NULL DEFAULT 'queued',
  payload     JSONB NOT NULL DEFAULT '{}'::jsonb,
  attempts    INT NOT NULL DEFAULT 0,
  run_after   TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at  TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  error       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for jobs
CREATE INDEX IF NOT EXISTS idx_jobs_status_run ON public.jobs(status, run_after);
CREATE INDEX IF NOT EXISTS idx_jobs_event_id ON public.jobs(event_id);

-- 3. ROW-LEVEL SECURITY (RLS) POLICIES

-- Enable RLS
ALTER TABLE public.photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;

-- Photos RLS: Event owner has full access
DROP POLICY IF EXISTS "photos_owner_all" ON public.photos;
CREATE POLICY "photos_owner_all"
ON public.photos FOR ALL
TO authenticated
USING (public.is_event_owner(event_id))
WITH CHECK (public.is_event_owner(event_id));

-- Note: Guests have NO direct access to photos table (C-SEC-04).
-- Guests access their photos exclusively via signed URLs returned by get_my_photos().

-- Jobs RLS: Event owner can read/manage jobs for their event
DROP POLICY IF EXISTS "jobs_owner_all" ON public.jobs;
CREATE POLICY "jobs_owner_all"
ON public.jobs FOR ALL
TO authenticated
USING (public.is_event_owner(event_id))
WITH CHECK (public.is_event_owner(event_id));

-- 4. RPC: get_signed_upload_urls
-- Verifies caller is event owner, validates filenames, and returns batch signed PUT upload URLs.
-- Enforces:
--   - 10-minute expiry per C-SEC-04 (600s)
--   - Storage bucket 'originals'
--   - Path convention: {event_id}/{photo_id}.{ext}
--   - Supported image types: jpg, jpeg, png, webp
CREATE OR REPLACE FUNCTION public.get_signed_upload_urls(
  p_event_id UUID,
  p_filenames TEXT[]
)
RETURNS TABLE (
  photo_id UUID,
  filename TEXT,
  storage_path TEXT,
  signed_url TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_event RECORD;
  v_filename TEXT;
  v_clean_filename TEXT;
  v_ext TEXT;
  v_photo_id UUID;
  v_storage_path TEXT;
  v_jwt_secret TEXT;
  v_header_b64 TEXT;
  v_payload_json TEXT;
  v_payload_b64 TEXT;
  v_signature_b64 TEXT;
  v_token TEXT;
  v_signed_url TEXT;
  v_exp BIGINT;
  v_iat BIGINT;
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

  -- 3. Verify event ownership (C-SEC-04)
  IF v_event.owner_id != v_user_id THEN
    RAISE EXCEPTION 'Not authorized: only event owner can request upload URLs';
  END IF;

  -- 4. Verify event is active
  IF v_event.status != 'active' THEN
    RAISE EXCEPTION 'Event is not active';
  END IF;

  -- 5. Validate input array
  IF p_filenames IS NULL OR array_length(p_filenames, 1) = 0 THEN
    RAISE EXCEPTION 'Filenames array cannot be empty';
  END IF;

  IF array_length(p_filenames, 1) > 500 THEN
    RAISE EXCEPTION 'Batch size exceeds maximum limit of 500 files';
  END IF;

  -- JWT secret for signing storage upload URLs
  v_jwt_secret := COALESCE(
    current_setting('app.settings.jwt_secret', true),
    current_setting('pgrst.jwt_secret', true),
    'super-secret-jwt-token-with-at-least-32-characters-long'
  );
  v_header_b64 := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9'; -- {"alg":"HS256","typ":"JWT"}

  -- Process each requested filename
  FOREACH v_filename IN ARRAY p_filenames LOOP
    v_clean_filename := trim(v_filename);
    IF v_clean_filename = '' THEN
      RAISE EXCEPTION 'Filename cannot be blank';
    END IF;

    -- Extract extension and validate
    v_ext := lower(substring(v_clean_filename FROM '\.([^\.]+)$'));
    IF v_ext IS NULL OR v_ext NOT IN ('jpg', 'jpeg', 'png', 'webp') THEN
      RAISE EXCEPTION 'Unsupported file extension for "%": allowed extensions are jpg, jpeg, png, webp', v_clean_filename;
    END IF;

    -- Generate UUID for the photo
    v_photo_id := gen_random_uuid();
    v_storage_path := p_event_id::TEXT || '/' || v_photo_id::TEXT || '.' || v_ext;

    -- 10-minute expiry (600s)
    v_iat := extract(epoch from now())::BIGINT;
    v_exp := v_iat + 600;

    -- Supabase Storage signed upload payload
    v_payload_json := jsonb_build_object(
      'url', 'originals/' || v_storage_path,
      'iat', v_iat,
      'exp', v_exp
    )::TEXT;

    -- Base64URL encode payload
    v_payload_b64 := rtrim(replace(replace(replace(encode(v_payload_json::bytea, 'base64'), '+', '-'), '/', '_'), E'\n', ''), '=');

    -- Compute HMAC-SHA256 signature
    v_signature_b64 := rtrim(replace(replace(replace(encode(hmac((v_header_b64 || '.' || v_payload_b64)::bytea, v_jwt_secret::bytea, 'sha256'), 'base64'), '+', '-'), '/', '_'), E'\n', ''), '=');

    -- Final token and relative signed upload URL
    v_token := v_header_b64 || '.' || v_payload_b64 || '.' || v_signature_b64;
    v_signed_url := '/storage/v1/object/upload/sign/originals/' || v_storage_path || '?token=' || v_token;

    photo_id := v_photo_id;
    filename := v_clean_filename;
    storage_path := 'originals/' || v_storage_path;
    signed_url := v_signed_url;

    RETURN NEXT;
  END LOOP;

  RETURN;
END;
$$;

-- Alias overload supporting parameter names without 'p_' prefix
CREATE OR REPLACE FUNCTION public.get_signed_upload_urls(
  event_id UUID,
  filenames TEXT[]
)
RETURNS TABLE (
  photo_id UUID,
  filename TEXT,
  storage_path TEXT,
  signed_url TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM public.get_signed_upload_urls(p_event_id => event_id, p_filenames => filenames);
$$;
