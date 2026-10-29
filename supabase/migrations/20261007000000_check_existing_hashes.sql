-- Migration: 20261007000000_check_existing_hashes.sql
-- Description: Day 11 - RPC to check for existing SHA-256 photo hashes in an event (deduplication check)

CREATE OR REPLACE FUNCTION public.check_existing_hashes(
  p_event_id UUID,
  p_hashes TEXT[]
)
RETURNS TABLE (
  sha256_hash TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
BEGIN
  -- 1. Check authentication
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- 2. Verify caller is event owner (C-SEC-04)
  IF NOT public.is_event_owner(p_event_id) THEN
    RAISE EXCEPTION 'Not authorized: only event owner can check event photo hashes';
  END IF;

  -- 3. Return empty if no hashes provided
  IF p_hashes IS NULL OR array_length(p_hashes, 1) = 0 THEN
    RETURN;
  END IF;

  -- 4. Return matching hashes existing in this event
  RETURN QUERY
  SELECT p.sha256_hash
  FROM public.photos p
  WHERE p.event_id = p_event_id
    AND p.sha256_hash = ANY(p_hashes);
END;
$$;

-- Alias overload for unprefixed parameter names
CREATE OR REPLACE FUNCTION public.check_existing_hashes(
  event_id UUID,
  hashes TEXT[]
)
RETURNS TABLE (
  sha256_hash TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM public.check_existing_hashes(p_event_id => event_id, p_hashes => hashes);
$$;
