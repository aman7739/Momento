-- Migration: 20261214000000_heic_and_camera_raw_support.sql
-- Description: Expand supported image formats across Storage buckets, local signed uploads,
-- and Google Drive imports to support iPhone HEIC/HEIF and Camera RAW (.cr2, .cr3, .nef,
-- .arw, .dng, .raf, .orf, .rw2, .pef, .srw) with untouched original storage & downloads.

-- 1. Expand private bucket MIME allowlists
UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
  'image/x-canon-cr2',
  'image/x-canon-cr3',
  'image/x-nikon-nef',
  'image/x-sony-arw',
  'image/x-adobe-dng',
  'image/dng',
  'image/x-fuji-raf',
  'image/x-olympus-orf',
  'image/x-panasonic-rw2',
  'image/x-pentax-pef',
  'image/x-samsung-srw',
  'image/tiff'
]
WHERE id = 'originals';

UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence'
]
WHERE id = 'selfies';

-- 2. Update get_signed_upload_urls to allow HEIC/HEIF and Camera RAW extensions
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
SET search_path = public, extensions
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
    IF v_ext IS NULL OR v_ext NOT IN (
      'jpg', 'jpeg', 'png', 'webp',
      'heic', 'heif',
      'cr2', 'cr3', 'nef', 'arw', 'dng', 'raf', 'orf', 'rw2', 'pef', 'srw'
    ) THEN
      RAISE EXCEPTION 'Unsupported file extension for "%": allowed extensions are jpg, jpeg, png, webp, heic, heif, cr2, cr3, nef, arw, dng, raf, orf, rw2, pef, srw', v_clean_filename;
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

REVOKE ALL ON FUNCTION public.get_signed_upload_urls(UUID, TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_signed_upload_urls(UUID, TEXT[]) TO authenticated;

-- 3. Update register_drive_photo (service_role only) to allow HEIC/HEIF and Camera RAW MIME types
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

  IF v_clean_mime NOT IN (
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/heif',
    'image/heic-sequence',
    'image/heif-sequence',
    'image/x-canon-cr2',
    'image/x-canon-cr3',
    'image/x-nikon-nef',
    'image/x-sony-arw',
    'image/x-adobe-dng',
    'image/dng',
    'image/x-fuji-raf',
    'image/x-olympus-orf',
    'image/x-panasonic-rw2',
    'image/x-pentax-pef',
    'image/x-samsung-srw',
    'image/tiff'
  ) THEN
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

REVOKE ALL ON FUNCTION public.register_drive_photo(UUID, TEXT, TEXT, TEXT, TEXT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_drive_photo(UUID, TEXT, TEXT, TEXT, TEXT, INT, INT) TO service_role;
