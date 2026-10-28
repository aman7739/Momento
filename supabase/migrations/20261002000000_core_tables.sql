-- Migration: 20261002000000_core_tables.sql
-- Description: Core tables for FaceFind (profiles, events, event_members, consents, join_attempts) + auth trigger

-- 1. ENUMERATIONS
CREATE TYPE event_status      AS ENUM ('active', 'closed', 'archived');
CREATE TYPE member_status     AS ENUM ('pending', 'active', 'revoked', 'left');
CREATE TYPE photo_proc_status AS ENUM ('uploaded', 'queued', 'processing', 'done', 'failed');
CREATE TYPE match_status      AS ENUM ('auto', 'review', 'accepted', 'rejected');
CREATE TYPE match_source      AS ENUM ('automatic', 'photographer', 'guest_report');
CREATE TYPE job_type          AS ENUM ('detect', 'enroll', 'match', 'cleanup');
CREATE TYPE job_status        AS ENUM ('queued', 'running', 'done', 'failed');

-- 2. USER PROFILES
-- Matches auth.users.id; automatically created via trigger on signup
CREATE TABLE public.profiles (
  id           UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  avatar_url   TEXT,
  role         TEXT NOT NULL DEFAULT 'guest' CHECK (role IN ('photographer', 'guest')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. EVENTS
-- Private photo sessions created and managed by a photographer
CREATE TABLE public.events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id        UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  event_date      DATE,
  join_code_hash  TEXT NOT NULL UNIQUE,  -- SHA-256 hex of the plain code
  code_expires_at TIMESTAMPTZ,
  status          event_status NOT NULL DEFAULT 'active',
  expires_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. EVENT MEMBERS
-- Association between guests and events
CREATE TABLE public.event_members (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id   UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status     member_status NOT NULL DEFAULT 'pending',
  joined_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);

-- 5. CONSENTS
-- Explicit DPDP consent record before selfie enrollment
CREATE TABLE public.consents (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_id       UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  notice_version TEXT NOT NULL DEFAULT '1.0',
  consented_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  withdrawn_at   TIMESTAMPTZ,
  UNIQUE (user_id, event_id)
);

-- 6. JOIN ATTEMPTS
-- Rate-limiting table to prevent brute-force attacks on event join codes
CREATE TABLE public.join_attempts (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_id     UUID REFERENCES public.events(id) ON DELETE CASCADE,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  success      BOOLEAN NOT NULL DEFAULT false
);

-- 7. TRIGGER: AUTO-CREATE PROFILE ON SIGNUP
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url, role)
  VALUES (
    new.id,
    COALESCE(
      new.raw_user_meta_data->>'display_name',
      split_part(new.email, '@', 1),
      'User'
    ),
    new.raw_user_meta_data->>'avatar_url',
    COALESCE(new.raw_user_meta_data->>'role', 'guest')
  )
  ON CONFLICT (id) DO UPDATE
  SET
    display_name = EXCLUDED.display_name,
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
    role = COALESCE(EXCLUDED.role, public.profiles.role);

  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
