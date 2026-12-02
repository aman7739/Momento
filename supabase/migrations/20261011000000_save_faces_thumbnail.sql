-- Migration: 20261011000000_save_faces_thumbnail.sql
-- Description: Day 18 - Update save_photo_faces RPC to accept and persist thumbnail_path

CREATE OR REPLACE FUNCTION public.save_photo_faces(
  p_job_id UUID,
  p_photo_id UUID,
  p_event_id UUID,
  p_faces JSONB DEFAULT '[]'::jsonb,
  p_thumbnail_path TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_face RECORD;
  v_inserted_count INT := 0;
BEGIN
  -- 1. Idempotency per C-ENG-03: clear existing faces for this photo if retried/reprocessed
  DELETE FROM public.faces
  WHERE photo_id = p_photo_id;

  -- 2. Insert new face records if any
  IF p_faces IS NOT NULL AND jsonb_array_length(p_faces) > 0 THEN
    FOR v_face IN SELECT * FROM jsonb_to_recordset(p_faces) AS f(
      embedding vector(512),
      bbox JSONB,
      quality_score FLOAT,
      matchable BOOLEAN,
      model_version TEXT
    )
    LOOP
      INSERT INTO public.faces (
        event_id,
        photo_id,
        embedding,
        bbox,
        quality_score,
        matchable,
        model_version
      ) VALUES (
        p_event_id,
        p_photo_id,
        v_face.embedding,
        v_face.bbox,
        v_face.quality_score,
        COALESCE(v_face.matchable, true),
        COALESCE(v_face.model_version, 'insightface-buffalo_l-v1')
      );
      v_inserted_count := v_inserted_count + 1;
    END LOOP;
  END IF;

  -- 3. Mark photo as 'done' and save thumbnail_path per FM-004 & FEATURE.md
  UPDATE public.photos
  SET
    processing_status = 'done',
    thumbnail_path = COALESCE(p_thumbnail_path, thumbnail_path)
  WHERE id = p_photo_id;

  -- 4. Mark job as 'done'
  UPDATE public.jobs
  SET
    status = 'done',
    finished_at = now()
  WHERE id = p_job_id;

  RETURN jsonb_build_object(
    'success', true,
    'photo_id', p_photo_id,
    'job_id', p_job_id,
    'faces_saved', v_inserted_count,
    'thumbnail_path', p_thumbnail_path
  );
END;
$$;
