-- ==============================================================================
-- STUDYPATH AI - SYLLABUS UPLOAD & LEARNING WORKFLOW UPGRADE
-- Migration: 20261102000000_syllabus_workflow_upgrade.sql
-- Description: Adds syllabus description, last_accessed_at, lesson-to-syllabus linkage,
--              and comprehensive Row Level Security policies for user data isolation.
-- ==============================================================================

-- 1. Ensure columns on public.syllabi
ALTER TABLE public.syllabi 
ADD COLUMN IF NOT EXISTS description TEXT,
ADD COLUMN IF NOT EXISTS last_accessed_at TIMESTAMPTZ DEFAULT NOW();

-- Index for sorting user syllabi by last accessed or creation date
CREATE INDEX IF NOT EXISTS idx_syllabi_user_accessed ON public.syllabi(user_id, last_accessed_at DESC);

-- 2. Ensure public.lessons has syllabus_id
ALTER TABLE public.lessons 
ADD COLUMN IF NOT EXISTS syllabus_id UUID REFERENCES public.syllabi(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_lessons_syllabus_id ON public.lessons(syllabus_id);
CREATE INDEX IF NOT EXISTS idx_lessons_topic_id ON public.lessons(topic_id);

-- 3. Ensure topics table has all required columns and indexes
ALTER TABLE public.topics
ADD COLUMN IF NOT EXISTS description TEXT,
ADD COLUMN IF NOT EXISTS theory TEXT,
ADD COLUMN IF NOT EXISTS completed BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS topic_number TEXT,
ADD COLUMN IF NOT EXISTS subtopics TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS prerequisites TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS learning_objectives TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS recommended_order INTEGER DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_topics_unit_id ON public.topics(unit_id);
CREATE INDEX IF NOT EXISTS idx_topics_completed ON public.topics(unit_id, completed);

-- 4. Ensure units table has syllabus_id and indexes
CREATE INDEX IF NOT EXISTS idx_units_syllabus_id ON public.units(syllabus_id);

-- 5. Row Level Security Policies (Strict User Isolation)
ALTER TABLE public.syllabi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topic_progress ENABLE ROW LEVEL SECURITY;

-- Syllabi RLS
DROP POLICY IF EXISTS "Users can view their own syllabi" ON public.syllabi;
CREATE POLICY "Users can view their own syllabi"
    ON public.syllabi FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can create their own syllabi" ON public.syllabi;
CREATE POLICY "Users can create their own syllabi"
    ON public.syllabi FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own syllabi" ON public.syllabi;
CREATE POLICY "Users can update their own syllabi"
    ON public.syllabi FOR UPDATE
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own syllabi" ON public.syllabi;
CREATE POLICY "Users can delete their own syllabi"
    ON public.syllabi FOR DELETE
    USING (auth.uid() = user_id);

-- Units RLS (through syllabus_id or course_id)
DROP POLICY IF EXISTS "Users can view their own units" ON public.units;
CREATE POLICY "Users can view their own units"
    ON public.units FOR SELECT
    USING (
        (syllabus_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.syllabi s
            WHERE s.id = public.units.syllabus_id AND s.user_id = auth.uid()
        ))
        OR
        (course_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.courses c
            WHERE c.id = public.units.course_id AND c.user_id = auth.uid()
        ))
    );

DROP POLICY IF EXISTS "Users can insert their own units" ON public.units;
CREATE POLICY "Users can insert their own units"
    ON public.units FOR INSERT
    WITH CHECK (
        (syllabus_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.syllabi s
            WHERE s.id = public.units.syllabus_id AND s.user_id = auth.uid()
        ))
        OR
        (course_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.courses c
            WHERE c.id = public.units.course_id AND c.user_id = auth.uid()
        ))
    );

DROP POLICY IF EXISTS "Users can update their own units" ON public.units;
CREATE POLICY "Users can update their own units"
    ON public.units FOR UPDATE
    USING (
        (syllabus_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.syllabi s
            WHERE s.id = public.units.syllabus_id AND s.user_id = auth.uid()
        ))
        OR
        (course_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.courses c
            WHERE c.id = public.units.course_id AND c.user_id = auth.uid()
        ))
    );

DROP POLICY IF EXISTS "Users can delete their own units" ON public.units;
CREATE POLICY "Users can delete their own units"
    ON public.units FOR DELETE
    USING (
        (syllabus_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.syllabi s
            WHERE s.id = public.units.syllabus_id AND s.user_id = auth.uid()
        ))
        OR
        (course_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.courses c
            WHERE c.id = public.units.course_id AND c.user_id = auth.uid()
        ))
    );

-- Topics RLS (through unit -> syllabus or course)
DROP POLICY IF EXISTS "Users can view their own topics" ON public.topics;
CREATE POLICY "Users can view their own topics"
    ON public.topics FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM public.units u
        LEFT JOIN public.syllabi s ON s.id = u.syllabus_id
        LEFT JOIN public.courses c ON c.id = u.course_id
        WHERE u.id = public.topics.unit_id
          AND (s.user_id = auth.uid() OR c.user_id = auth.uid())
    ));

DROP POLICY IF EXISTS "Users can insert their own topics" ON public.topics;
CREATE POLICY "Users can insert their own topics"
    ON public.topics FOR INSERT
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.units u
        LEFT JOIN public.syllabi s ON s.id = u.syllabus_id
        LEFT JOIN public.courses c ON c.id = u.course_id
        WHERE u.id = public.topics.unit_id
          AND (s.user_id = auth.uid() OR c.user_id = auth.uid())
    ));

DROP POLICY IF EXISTS "Users can update their own topics" ON public.topics;
CREATE POLICY "Users can update their own topics"
    ON public.topics FOR UPDATE
    USING (EXISTS (
        SELECT 1 FROM public.units u
        LEFT JOIN public.syllabi s ON s.id = u.syllabus_id
        LEFT JOIN public.courses c ON c.id = u.course_id
        WHERE u.id = public.topics.unit_id
          AND (s.user_id = auth.uid() OR c.user_id = auth.uid())
    ));

DROP POLICY IF EXISTS "Users can delete their own topics" ON public.topics;
CREATE POLICY "Users can delete their own topics"
    ON public.topics FOR DELETE
    USING (EXISTS (
        SELECT 1 FROM public.units u
        LEFT JOIN public.syllabi s ON s.id = u.syllabus_id
        LEFT JOIN public.courses c ON c.id = u.course_id
        WHERE u.id = public.topics.unit_id
          AND (s.user_id = auth.uid() OR c.user_id = auth.uid())
    ));

-- Lessons RLS
DROP POLICY IF EXISTS "Users can manage their own lessons" ON public.lessons;
CREATE POLICY "Users can manage their own lessons"
    ON public.lessons FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- Topic Progress RLS
DROP POLICY IF EXISTS "Users can manage their own topic progress" ON public.topic_progress;
CREATE POLICY "Users can manage their own topic progress"
    ON public.topic_progress FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);
