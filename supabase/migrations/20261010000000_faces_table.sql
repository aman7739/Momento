-- Migration: 20261010000000_faces_table.sql
-- Description: Day 17 - Faces table with 512-d vector embeddings, HNSW index, RLS, and save_photo_faces RPC

CREATE EXTENSION IF NOT EXISTS vector;

-- 1. FACES TABLE
-- Stores detected faces, 512-d ArcFace embeddings, bounding boxes, and quality scores
CREATE TABLE IF NOT EXISTS public.faces (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  photo_id      UUID NOT NULL REFERENCES public.photos(id) ON DELETE CASCADE,
  embedding     vector(512) NOT NULL,
  bbox          JSONB,                               -- {"x": int, "y": int, "w": int, "h": int}
  quality_score FLOAT,                               -- 0.0 - 1.0
  matchable     BOOLEAN NOT NULL DEFAULT true,       -- C-ML-04 quality gate
  model_version TEXT NOT NULL,                       -- C-ENG-05 / VERSION_PIN.md ("insightface-buffalo_l-v1")
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. INDEXES
-- Cosine distance HNSW index for high-speed sub-100ms vector search
CREATE INDEX IF NOT EXISTS idx_faces_embedding ON public.faces
  USING hnsw (embedding vector_cosine_ops);

-- Scoped relational queries
CREATE INDEX IF NOT EXISTS idx_faces_event_id ON public.faces(event_id);
CREATE INDEX IF NOT EXISTS idx_faces_photo_id ON public.faces(photo_id);
CREATE INDEX IF NOT EXISTS idx_faces_matchable ON public.faces(matchable);

-- 3. ROW LEVEL SECURITY (RLS)
ALTER TABLE public.faces ENABLE ROW LEVEL SECURITY;

-- Owner sees faces for events they own (never exposed to guests directly per C-SEC-06)
DROP POLICY IF EXISTS "faces_owner_all" ON public.faces;
CREATE POLICY "faces_owner_all"
ON public.faces FOR ALL
TO authenticated
USING (public.is_event_owner(event_id))
WITH CHECK (public.is_event_owner(event_id));

-- 4. RPC: save_photo_faces
-- Atomically stores detected faces for a photo and marks the detect job complete.
-- Enforces:
--   - C-ENG-03: Idempotency by deleting existing faces for the photo prior to insertion.
--   - C-ENG-05: Pinned model_version.
--   - FM-004: If p_faces is empty (zero faces detected), photo is still marked 'done' (not failed), and 0 face rows are stored.
CREATE OR REPLACE FUNCTION public.save_photo_faces(
  p_job_id UUID,
  p_photo_id UUID,
  p_event_id UUID,
  p_faces JSONB DEFAULT '[]'::jsonb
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

  -- 3. Mark photo as 'done' per FM-004 (even if 0 faces detected)
  UPDATE public.photos
  SET processing_status = 'done'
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
    'faces_saved', v_inserted_count
  );
END;
$$;
