-- ─────────────────────────────────────────────────────────────────────────────
-- Skills Radar Migration — run in Supabase SQL Editor
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. Add skills column as a text array with a CHECK constraint
ALTER TABLE public.task
  ADD COLUMN IF NOT EXISTS skills text[] NOT NULL DEFAULT '{}';

-- 2. Enforce only valid skill values
ALTER TABLE public.task
  ADD CONSTRAINT task_skills_valid CHECK (
    skills <@ ARRAY[
      'CODING',
      'LEADERSHIP',
      'TEAMWORK',
      'COMMUNICATION',
      'PROBLEM_SOLVING'
    ]::text[]
  );

-- 3. GIN index for fast skill-based queries
CREATE INDEX IF NOT EXISTS task_skills_gin_idx ON public.task USING gin(skills);
