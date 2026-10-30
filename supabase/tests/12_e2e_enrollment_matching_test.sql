-- FaceFind pgTAP Test Suite: Day 27 - Full End-to-End Guest Enrollment & Discovery Flow
-- Run via: supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;

SELECT plan(12);

-- Fixtures:
-- User 1 (Photographer): u0000000-0000-0000-0000-000000000001
-- User 2 (Guest):        u0000000-0000-0000-0000-000000000002
-- User 3 (Non-member):   u0000000-0000-0000-0000-000000000003
-- Event:                 e0000000-0000-0000-0000-000000000001
-- Photo 1 (High match):  p0000000-0000-0000-0000-000000000201
-- Photo 2 (Review match):p0000000-0000-0000-0000-000000000202
-- Photo 3 (Low match):   p0000000-0000-0000-0000-000000000203

--------------------------------------------------------------------------------
-- STAGE 1: Event & Membership Setup (Flow 1 & 2)
--------------------------------------------------------------------------------
INSERT INTO public.events (id, owner_id, name, status)
VALUES ('e0000000-0000-0000-0000-000000000001', 'u0000000-0000-0000-0000-000000000001', 'Annual Gala 2026', 'active')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.event_members (event_id, user_id, status)
VALUES ('e0000000-0000-0000-0000-000000000001', 'u0000000-0000-0000-0000-000000000002', 'active')
ON CONFLICT (event_id, user_id) DO UPDATE SET status = 'active';

SELECT ok(
  public.is_event_member('e0000000-0000-0000-0000-000000000001', 'u0000000-0000-0000-0000-000000000002'),
  'Stage 1: Guest is an active member of the event'
);

--------------------------------------------------------------------------------
-- STAGE 2: Photo Ingestion & Face Detection (Flow 3 & 4)
--------------------------------------------------------------------------------
INSERT INTO public.photos (id, event_id, storage_path, thumbnail_path, sha256_hash, processing_status)
VALUES
  ('p0000000-0000-0000-0000-000000000201', 'e0000000-0000-0000-0000-000000000001', 'originals/e1/p201.jpg', 'thumbs/e1/p201.webp', '2012012012012012012012012012012012012012012012012012012012012012', 'done'),
  ('p0000000-0000-0000-0000-000000000202', 'e0000000-0000-0000-0000-000000000001', 'originals/e1/p202.jpg', 'thumbs/e1/p202.webp', '2022022022022022022022022022022022022022022022022022022022022022', 'done'),
  ('p0000000-0000-0000-0000-000000000203', 'e0000000-0000-0000-0000-000000000001', 'originals/e1/p203.jpg', 'thumbs/e1/p203.webp', '2032032032032032032032032032032032032032032032032032032032032032', 'done')
ON CONFLICT (id) DO NOTHING;

-- Normalized 512-d ArcFace vectors:
-- Face 201: Target vector ~ 1.0 similarity with guest (0.04419)
-- Face 202: Moderate vector ~ 0.40 similarity with guest (0.01767)
-- Face 203: Discarded vector ~ -0.10 similarity (-0.04419)
INSERT INTO public.faces (id, event_id, photo_id, embedding, matchable, model_version)
VALUES
  ('f0000000-0000-0000-0000-000000000201', 'e0000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000201', ('[' || string_agg('0.04419', ',') || ']')::vector(512), true, 'insightface-buffalo_l-v1'),
  ('f0000000-0000-0000-0000-000000000202', 'e0000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000202', ('[' || string_agg('0.01767', ',') || ']')::vector(512), true, 'insightface-buffalo_l-v1'),
  ('f0000000-0000-0000-0000-000000000203', 'e0000000-0000-0000-0000-000000000001', 'p0000000-0000-0000-0000-000000000203', ('[' || string_agg('-0.04419', ',') || ']')::vector(512), true, 'insightface-buffalo_l-v1')
FROM generate_series(1, 512)
ON CONFLICT (id) DO NOTHING;

SELECT is(
  (SELECT COUNT(*)::int FROM public.faces WHERE event_id = 'e0000000-0000-0000-0000-000000000001'),
  3,
  'Stage 2: Event photos and faces ingested with pinned model insightface-buffalo_l-v1'
);

--------------------------------------------------------------------------------
-- STAGE 3: DPDP Consent & Guest Selfie Enrollment (Flow 5)
--------------------------------------------------------------------------------
SET LOCAL "request.jwt.claim.sub" = 'u0000000-0000-0000-0000-000000000002';
SET LOCAL "request.jwt.claim.role" = 'authenticated';

SELECT lives_ok(
  $$
    SELECT public.record_consent_and_enroll(
      'e0000000-0000-0000-0000-000000000001'::uuid,
      '1.0',
      ARRAY['selfies/e1/u2/1.jpg', 'selfies/e1/u2/2.jpg', 'selfies/e1/u2/3.jpg']
    );
  $$,
  'Stage 3: record_consent_and_enroll executes atomically for guest'
);

-- Retrieve created enrollment ID
DO $$
DECLARE
  v_enr_id UUID;
BEGIN
  SELECT id INTO v_enr_id FROM public.enrollments
  WHERE user_id = 'u0000000-0000-0000-0000-000000000002'
    AND event_id = 'e0000000-0000-0000-0000-000000000001';

  -- Simulate worker processing: save enrollment embeddings and mark complete
  PERFORM public.save_enrollment_embeddings(
    'j0000000-0000-0000-0000-000000000099'::uuid,
    v_enr_id,
    ARRAY[('(' || string_agg('0.04419', ',') || ')')::text],
    ARRAY[0.97::float],
    'insightface-buffalo_l-v1'
  ) FROM generate_series(1, 512);
END $$;

SELECT is(
  status::text,
  'complete',
  'Stage 3: Guest enrollment successfully transitioned to complete'
) FROM public.enrollments
WHERE user_id = 'u0000000-0000-0000-0000-000000000002'
  AND event_id = 'e0000000-0000-0000-0000-000000000001';

--------------------------------------------------------------------------------
-- STAGE 4: Two-Threshold Vector Matching Execution
--------------------------------------------------------------------------------
DO $$
DECLARE
  v_enr_id UUID;
BEGIN
  SELECT id INTO v_enr_id FROM public.enrollments
  WHERE user_id = 'u0000000-0000-0000-0000-000000000002'
    AND event_id = 'e0000000-0000-0000-0000-000000000001';

  PERFORM public.match_enrollment_against_photos(
    'j0000000-0000-0000-0000-000000000099'::uuid,
    v_enr_id,
    'e0000000-0000-0000-0000-000000000001'::uuid,
    0.50,
    0.35
  );
END $$;

SELECT is(
  status::text,
  'auto',
  'Stage 4: High-similarity photo classified as auto'
) FROM public.matches
WHERE photo_id = 'p0000000-0000-0000-0000-000000000201';

SELECT is(
  status::text,
  'review',
  'Stage 4: Medium-similarity photo classified as review'
) FROM public.matches
WHERE photo_id = 'p0000000-0000-0000-0000-000000000202';

SELECT is(
  COUNT(*)::int,
  0,
  'Stage 4: Low-similarity photo below 0.35 discarded'
) FROM public.matches
WHERE photo_id = 'p0000000-0000-0000-0000-000000000203';

--------------------------------------------------------------------------------
-- STAGE 5: Guest Private Gallery Access & Privacy Barrier (Flow 6 & C-SEC-06)
--------------------------------------------------------------------------------
SELECT is(
  (public.get_my_photos('e0000000-0000-0000-0000-000000000001'::uuid)->>'total_count')::int,
  1,
  'Stage 5: get_my_photos returns only the 1 auto match (review match is strictly hidden)'
);

SELECT ok(
  (public.get_my_photos('e0000000-0000-0000-0000-000000000001'::uuid)->'photos'->0->>'similarity') IS NULL,
  'Stage 5: C-SEC-06: Similarity score is completely excluded from gallery output'
);

--------------------------------------------------------------------------------
-- STAGE 6: "Not Me" False Positive Removal & Feedback
--------------------------------------------------------------------------------
DO $$
DECLARE
  v_match_id UUID;
BEGIN
  SELECT id INTO v_match_id FROM public.matches
  WHERE photo_id = 'p0000000-0000-0000-0000-000000000201';

  PERFORM public.report_match_not_me(v_match_id);
END $$;

SELECT is(
  (public.get_my_photos('e0000000-0000-0000-0000-000000000001'::uuid)->>'total_count')::int,
  0,
  'Stage 6: After report_match_not_me, photo is immediately removed from private stream'
);

--------------------------------------------------------------------------------
-- STAGE 7: Guest Missing Photo Inquiry
--------------------------------------------------------------------------------
SELECT lives_ok(
  $$
    SELECT public.submit_guest_inquiry(
      'e0000000-0000-0000-0000-000000000001'::uuid,
      'missing_photo',
      'I was near the fountain at 9 PM'
    );
  $$,
  'Stage 7: Guest successfully submits missing photo inquiry'
);

--------------------------------------------------------------------------------
-- STAGE 8: DPDP Consent Revocation Barrier (C-PRIV-01 & C-PRIV-03)
--------------------------------------------------------------------------------
UPDATE public.consents
SET withdrawn_at = now()
WHERE user_id = 'u0000000-0000-0000-0000-000000000002'
  AND event_id = 'e0000000-0000-0000-0000-000000000001';

SELECT is(
  (public.get_my_photos('e0000000-0000-0000-0000-000000000001'::uuid)->>'error'),
  'consent_required',
  'Stage 8: Withdrawn consent immediately blocks gallery access with consent_required'
);

SELECT * FROM finish();
ROLLBACK;
