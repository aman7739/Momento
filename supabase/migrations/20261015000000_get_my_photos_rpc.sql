-- Migration: 20261015000000_get_my_photos_rpc.sql
-- Description: Day 25 - Guest private gallery RPC (get_my_photos), download access verification, "Not Me" false positive removal, and storage access policies (C-SEC-04, C-SEC-06, C-PRIV-01, DATA.md §1.9 & §3.2, FLOW.md Flow 6)

-- 1. RPC: get_my_photos
-- Returns guest's private matches for an event with strict status filtering (auto and accepted only).
-- Raw vectors and similarity scores NEVER leave the server (C-SEC-06).
-- Requires active, non-withdrawn consent (C-PRIV-01).
CREATE OR REPLACE FUNCTION public.get_my_photos(
  p_event_id UUID,
  p_cursor TIMESTAMPTZ DEFAULT NULL,
  p_limit INT DEFAULT 20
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
  -- 1. Authenticate caller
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

  -- 2. Verify active, non-withdrawn DPDP consent (C-PRIV-01)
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

  -- 3. Retrieve completed enrollment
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

  -- 4. Calculate total matches count (status auto or accepted only; review and rejected strictly excluded)
  SELECT COUNT(*) INTO v_total_count
  FROM public.matches m
  WHERE m.enrollment_id = v_enrollment_id
    AND m.event_id = p_event_id
    AND m.status IN ('auto', 'accepted');

  -- 5. Query matching photos with cursor pagination
  FOR v_record IN
    SELECT
      m.id AS match_id,
      m.photo_id,
      m.status::text AS match_status,
      m.created_at AS match_created_at,
      p.storage_path,
      COALESCE(p.thumbnail_path, 'thumbs/' || p_event_id::text || '/' || p.id::text || '.webp') AS thumbnail_path,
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
      -- Append photo to results (excluding embeddings and similarity scores per C-SEC-06)
      v_photos := v_photos || jsonb_build_array(
        jsonb_build_object(
          'match_id', v_record.match_id,
          'photo_id', v_record.photo_id,
          'storage_path', v_record.storage_path,
          'thumbnail_path', v_record.thumbnail_path,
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

-- 2. RPC: get_photo_download_access
-- Verifies caller has permission to download original photo (either matched guest or event owner).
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

  SELECT p.id, p.event_id, p.storage_path INTO v_photo
  FROM public.photos p
  WHERE p.id = p_photo_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'photo_id', p_photo_id,
      'storage_path', NULL,
      'allowed', false,
      'error', 'Photo not found'
    );
  END IF;

  -- Check if caller is event photographer
  SELECT public.is_event_owner(v_photo.event_id) INTO v_is_owner;

  IF NOT v_is_owner THEN
    -- Check if caller is guest with auto/accepted match and active consent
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
      'allowed', false,
      'error', 'Access denied: No accepted match or event ownership'
    );
  END IF;

  RETURN jsonb_build_object(
    'photo_id', v_photo.id,
    'event_id', v_photo.event_id,
    'storage_path', v_photo.storage_path,
    'allowed', true
  );
END;
$$;

-- 3. RPC: report_match_not_me
-- Guest false positive report: transitions match to 'rejected' with source 'guest_report' (FLOW.md Flow 6).
CREATE OR REPLACE FUNCTION public.report_match_not_me(
  p_match_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_enrollment_id UUID;
  v_rows_updated INT;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Verify match belongs to user's enrollment
  SELECT m.enrollment_id INTO v_enrollment_id
  FROM public.matches m
  JOIN public.enrollments e ON e.id = m.enrollment_id
  WHERE m.id = p_match_id
    AND e.user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match % not found or not owned by user', p_match_id;
  END IF;

  -- Update match status to rejected
  UPDATE public.matches
  SET
    status = 'rejected',
    source = 'guest_report'
  WHERE id = p_match_id
    AND enrollment_id = v_enrollment_id;

  GET DIAGNOSTICS v_rows_updated = ROW_COUNT;

  IF v_rows_updated = 0 THEN
    RAISE EXCEPTION 'Failed to update match %', p_match_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'match_id', p_match_id,
    'status', 'rejected'
  );
END;
$$;

-- 4. STORAGE RLS POLICIES FOR MATCHED GUESTS (C-SEC-04)
-- Allow matched guests to select thumbnail and original files for photos they have auto/accepted match on

DROP POLICY IF EXISTS "storage_thumbs_matched_guest_select" ON storage.objects;
CREATE POLICY "storage_thumbs_matched_guest_select"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'thumbs' AND
  EXISTS (
    SELECT 1
    FROM public.matches m
    JOIN public.enrollments e ON e.id = m.enrollment_id
    WHERE e.user_id = auth.uid()
      AND m.status IN ('auto', 'accepted')
      AND m.photo_id::text = split_part(split_part(name, '/', 2), '.', 1)
  )
);

DROP POLICY IF EXISTS "storage_originals_matched_guest_select" ON storage.objects;
CREATE POLICY "storage_originals_matched_guest_select"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'originals' AND
  EXISTS (
    SELECT 1
    FROM public.matches m
    JOIN public.enrollments e ON e.id = m.enrollment_id
    WHERE e.user_id = auth.uid()
      AND m.status IN ('auto', 'accepted')
      AND m.photo_id::text = split_part(split_part(name, '/', 2), '.', 1)
  )
);
