-- Migration: 20261104000000_fix_hosted_extensions_search_path.sql
-- Description: Ensure RPCs from earlier migrations include `extensions` in search_path
-- so pgcrypto (gen_random_bytes, digest) resolves cleanly on Hosted Supabase Postgres 17.

ALTER FUNCTION public.generate_join_code() SET search_path = public, extensions;
ALTER FUNCTION public.create_event(TEXT, DATE) SET search_path = public, extensions;
ALTER FUNCTION public.join_event(TEXT) SET search_path = public, extensions;
