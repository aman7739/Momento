-- Migration: 20261005000000_storage_buckets.sql
-- Description: Day 8 - Create private storage buckets (originals, thumbs, selfies) and ownership-based RLS policies

-- 1. CREATE PRIVATE STORAGE BUCKETS (C-SEC-04)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
  (
    'originals',
    'originals',
    false,
    52428800, -- 50 MB
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'thumbs',
    'thumbs',
    false,
    10485760, -- 10 MB
    ARRAY['image/webp', 'image/jpeg']
  ),
  (
    'selfies',
    'selfies',
    false,
    15728640, -- 15 MB
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  )
ON CONFLICT (id) DO UPDATE
SET 
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. HELPER FUNCTION TO SAFELY EXTRACT EVENT UUID FROM STORAGE PATH
CREATE OR REPLACE FUNCTION public.extract_event_id_from_path(path TEXT)
RETURNS UUID
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_first_part TEXT;
BEGIN
  v_first_part := split_part(path, '/', 1);
  IF v_first_part ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
    RETURN v_first_part::UUID;
  END IF;
  RETURN NULL;
END;
$$;

-- 3. STORAGE OBJECT RLS POLICIES

-- Photographer upload to 'originals' bucket:
-- Path convention: {event_id}/{photo_id}.{ext}
CREATE POLICY "storage_originals_owner_insert"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'originals' AND
  public.is_event_owner(public.extract_event_id_from_path(name))
);

-- Photographer view/read from 'originals' and 'thumbs' buckets:
CREATE POLICY "storage_owner_select"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id IN ('originals', 'thumbs') AND
  public.is_event_owner(public.extract_event_id_from_path(name))
);

-- Photographer delete from 'originals' and 'thumbs' buckets:
CREATE POLICY "storage_owner_delete"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id IN ('originals', 'thumbs') AND
  public.is_event_owner(public.extract_event_id_from_path(name))
);

-- Guests upload selfies to selfies/{event_id}/{user_id}/...:
CREATE POLICY "storage_selfies_user_insert"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'selfies' AND
  auth.uid() IS NOT NULL AND
  split_part(name, '/', 2) = auth.uid()::TEXT
);

-- Guests view/manage their own selfies:
CREATE POLICY "storage_selfies_user_select"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'selfies' AND
  auth.uid() IS NOT NULL AND
  split_part(name, '/', 2) = auth.uid()::TEXT
);
