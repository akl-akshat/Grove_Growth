-- ─────────────────────────────────────────────────────────────────────────────
-- Seed Existing Tasks with Skills Data
-- ─────────────────────────────────────────────────────────────────────────────

-- This query assigns 2 pseudo-random skills to all existing tasks that currently
-- have an empty skills array. It uses the ASCII value of the first letter 
-- in the task title to distribute the skills evenly.

UPDATE public.task
SET skills = CASE ascii(substring(title from 1 for 1)) % 5
  WHEN 0 THEN ARRAY['CODING', 'PROBLEM_SOLVING']::text[]
  WHEN 1 THEN ARRAY['LEADERSHIP', 'COMMUNICATION']::text[]
  WHEN 2 THEN ARRAY['TEAMWORK', 'COMMUNICATION']::text[]
  WHEN 3 THEN ARRAY['CODING', 'TEAMWORK']::text[]
  ELSE ARRAY['PROBLEM_SOLVING', 'LEADERSHIP']::text[]
END
WHERE skills = '{}' OR skills IS NULL;
