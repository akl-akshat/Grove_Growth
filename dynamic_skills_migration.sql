-- ─────────────────────────────────────────────────────────────────────────────
-- Dynamic Skills System Migration
-- Run this in your Supabase SQL Editor
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. Create the `skill` table for global storage
CREATE TABLE IF NOT EXISTS public.skill (
  name text PRIMARY KEY,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 2. Seed the original 5 skills
INSERT INTO public.skill (name)
VALUES
  ('CODING'),
  ('LEADERSHIP'),
  ('TEAMWORK'),
  ('COMMUNICATION'),
  ('PROBLEM_SOLVING')
ON CONFLICT (name) DO NOTHING;

-- 3. Add skills array to the `campaign` table
ALTER TABLE public.campaign
  ADD COLUMN IF NOT EXISTS skills text[] NOT NULL DEFAULT '{}';

-- 4. Drop the old hardcoded constraint from `task`
-- This allows tasks to accept any dynamically created skill
ALTER TABLE public.task
  DROP CONSTRAINT IF EXISTS task_skills_valid;
