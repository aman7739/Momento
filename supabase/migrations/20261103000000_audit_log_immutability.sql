-- Migration: 20261103000000_audit_log_immutability.sql
-- Description: Day 46 - Regulatory compliance hardening: Append-only immutable audit trail trigger,
-- no-biometrics constraint, and DPDP notice versioning enforcement (C-SEC-06, C-PRIV-01, C-PRIV-04)

-- 1. Enforce physical append-only immutability on audit_log
CREATE OR REPLACE FUNCTION public.reject_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Audit log is strictly append-only and tamper-evident. UPDATE and DELETE operations are forbidden.';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_log_immutable ON public.audit_log;
CREATE TRIGGER trg_audit_log_immutable
  BEFORE UPDATE OR DELETE ON public.audit_log
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_audit_log_mutation();

-- 2. Enforce C-SEC-06: Biometric feature vectors must never exist in audit_log metadata
ALTER TABLE public.audit_log
  DROP CONSTRAINT IF EXISTS chk_audit_log_no_biometrics;
ALTER TABLE public.audit_log
  ADD CONSTRAINT chk_audit_log_no_biometrics
  CHECK (
    NOT (metadata ? 'embedding' OR metadata ? 'vector' OR metadata ? 'embeddings' OR metadata ? 'vectors')
  );

-- 3. Enforce DPDP Notice Versioning (C-PRIV-04): non-empty string requirement
ALTER TABLE public.consents
  DROP CONSTRAINT IF EXISTS chk_consent_notice_version_nonempty;
ALTER TABLE public.consents
  ADD CONSTRAINT chk_consent_notice_version_nonempty
  CHECK (length(trim(notice_version)) > 0);

-- 4. Prevent tampering or backdating of consented_at timestamp
CREATE OR REPLACE FUNCTION public.protect_consent_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.consented_at <> OLD.consented_at THEN
    RAISE EXCEPTION 'consented_at timestamp is immutable and cannot be altered or backdated.';
  END IF;
  IF NEW.notice_version <> OLD.notice_version THEN
    RAISE EXCEPTION 'notice_version is immutable on existing consent. A new notice requires re-consent.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_consent_immutability ON public.consents;
CREATE TRIGGER trg_consent_immutability
  BEFORE UPDATE ON public.consents
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_consent_immutability();

-- 5. Record event_purged in audit_log when purge_event_data executes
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
BEGIN
  -- 1. Delete matches
  DELETE FROM public.matches
  WHERE event_id = p_event_id;
  GET DIAGNOSTICS v_deleted_matches = ROW_COUNT;

  -- 2. Delete enrollment embeddings for this event
  DELETE FROM public.enrollment_embeddings
  WHERE enrollment_id IN (
    SELECT id FROM public.enrollments WHERE event_id = p_event_id
  );
  GET DIAGNOSTICS v_deleted_embeddings = ROW_COUNT;

  -- 3. Delete enrollments
  DELETE FROM public.enrollments
  WHERE event_id = p_event_id;
  GET DIAGNOSTICS v_deleted_enrollments = ROW_COUNT;

  -- 4. Delete faces
  DELETE FROM public.faces
  WHERE event_id = p_event_id;
  GET DIAGNOSTICS v_deleted_faces = ROW_COUNT;

  -- 5. Delete photos
  DELETE FROM public.photos
  WHERE event_id = p_event_id;
  GET DIAGNOSTICS v_deleted_photos = ROW_COUNT;

  -- Ensure event status is archived
  UPDATE public.events
  SET status = 'archived'
  WHERE id = p_event_id;

  -- Record permanent purge event in audit log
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
    'deleted_photos', v_deleted_photos
  );
END;
$$;
