-- ==============================================================================
-- STUDYPATH AI - UNIT-WISE SYLLABUS LEARNING ENHANCEMENTS
-- Migration: 20261202000000_unit_wise_learning_enhancements.sql
-- Description: Non-destructive enhancements for unit-wise syllabus learning:
--   - Adds completed_at to topic_progress
--   - Adds duration to video_resources
--   - Adds unit_label to units (preserves original heading format e.g. UNIT I / Module 1)
--   - Makes quiz_attempts.topic_id nullable if NOT NULL from initial migration
--   - Ensures safe RLS policies and performance indexes
-- ==============================================================================

-- 1. Topic Progress: add completed_at timestamp
ALTER TABLE public.topic_progress
ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

-- 2. Video Resources: add duration column
ALTER TABLE public.video_resources
ADD COLUMN IF NOT EXISTS duration TEXT;

-- 3. Units: optional unit_label to preserve original heading format
ALTER TABLE public.units
ADD COLUMN IF NOT EXISTS unit_label TEXT;

-- 4. Quiz Attempts: ensure topic_id is nullable for standalone/lesson-scoped quizzes
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'quiz_attempts'
          AND column_name = 'topic_id'
          AND is_nullable = 'NO'
    ) THEN
        ALTER TABLE public.quiz_attempts ALTER COLUMN topic_id DROP NOT NULL;
    END IF;
END $$;

-- Ensure quiz_attempts has lesson_id and answers_json
ALTER TABLE public.quiz_attempts
ADD COLUMN IF NOT EXISTS lesson_id UUID REFERENCES public.lessons(id) ON DELETE CASCADE,
ADD COLUMN IF NOT EXISTS answers_json JSONB DEFAULT '{}'::jsonb;

-- 5. Indexes for fast unit/topic/progress queries
CREATE INDEX IF NOT EXISTS idx_topic_progress_user_topic ON public.topic_progress(user_id, topic_id);
CREATE INDEX IF NOT EXISTS idx_topic_progress_status ON public.topic_progress(user_id, status);
CREATE INDEX IF NOT EXISTS idx_topics_unit_recommended ON public.topics(unit_id, recommended_order);
CREATE INDEX IF NOT EXISTS idx_units_syllabus_order ON public.units(syllabus_id, order_number);

-- 6. Ensure complete RLS coverage on video_resources (allow owner update/delete)
ALTER TABLE public.video_resources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can update video resources for their lessons" ON public.video_resources;
CREATE POLICY "Users can update video resources for their lessons"
    ON public.video_resources FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM public.lessons
            WHERE lessons.id = video_resources.lesson_id
              AND lessons.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Users can delete video resources for their lessons" ON public.video_resources;
CREATE POLICY "Users can delete video resources for their lessons"
    ON public.video_resources FOR DELETE
    USING (
        EXISTS (
            SELECT 1 FROM public.lessons
            WHERE lessons.id = video_resources.lesson_id
              AND lessons.user_id = auth.uid()
        )
    );
