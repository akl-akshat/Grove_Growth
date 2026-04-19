-- ============================================================================
-- GROVE GROWTH — Campaign & Task Analytics
-- Migration 022: Enrollment and completion tracking views + RPC functions
-- ============================================================================
-- This migration is purely additive — no existing tables or data are modified.
-- It creates two views and two RPC functions that aggregate live data from
-- the enrollment and submission tables for analytics dashboards.
-- ============================================================================

-- ─── View: campaign_analytics ────────────────────────────────────────────────
-- Aggregates per-campaign:
--   • total_enrollments  — how many enrollment rows point to tasks in this campaign
--   • total_completions  — enrollments with status = 'COMPLETED'
--   • unique_students    — distinct user_ids enrolled in any task of this campaign
--   • completion_rate    — percentage of enrollments that reached COMPLETED

CREATE OR REPLACE VIEW public.campaign_analytics AS
SELECT
  c.id                                                                      AS campaign_id,
  c.title,
  c.status,
  COUNT(DISTINCT e.id)                                                      AS total_enrollments,
  COUNT(DISTINCT CASE WHEN e.status = 'COMPLETED' THEN e.id END)           AS total_completions,
  COUNT(DISTINCT e.user_id)                                                 AS unique_students,
  ROUND(
    COUNT(DISTINCT CASE WHEN e.status = 'COMPLETED' THEN e.id END)::NUMERIC
    / NULLIF(COUNT(DISTINCT e.id), 0) * 100,
    1
  )                                                                         AS completion_rate
FROM public.campaign c
LEFT JOIN public.task    t ON t.campaign_id = c.id
LEFT JOIN public.enrollment e ON e.task_id  = t.id
GROUP BY c.id, c.title, c.status;

-- Grant read access to authenticated users (RLS on underlying tables still applies)
GRANT SELECT ON public.campaign_analytics TO authenticated;


-- ─── View: task_analytics ─────────────────────────────────────────────────────
-- Aggregates per-task:
--   • total_enrollments      — number of enrollment rows for this task
--   • total_completions      — enrollments with status = 'COMPLETED'
--   • pending_submissions    — submissions waiting for admin review
--   • approved_submissions   — submissions that have been approved
--   • completion_rate        — percentage of enrollments that reached COMPLETED

CREATE OR REPLACE VIEW public.task_analytics AS
SELECT
  t.id                                                                       AS task_id,
  t.title,
  t.campaign_id,
  t.max_capacity,
  COUNT(DISTINCT e.id)                                                       AS total_enrollments,
  COUNT(DISTINCT CASE WHEN e.status = 'COMPLETED' THEN e.id END)            AS total_completions,
  COUNT(DISTINCT CASE WHEN s.status = 'PENDING'   THEN s.id END)            AS pending_submissions,
  COUNT(DISTINCT CASE WHEN s.status = 'APPROVED'  THEN s.id END)            AS approved_submissions,
  ROUND(
    COUNT(DISTINCT CASE WHEN e.status = 'COMPLETED' THEN e.id END)::NUMERIC
    / NULLIF(COUNT(DISTINCT e.id), 0) * 100,
    1
  )                                                                          AS completion_rate
FROM public.task t
LEFT JOIN public.enrollment e  ON e.task_id       = t.id
LEFT JOIN public.submission s  ON s.enrollment_id = e.id
GROUP BY t.id, t.title, t.campaign_id, t.max_capacity;

GRANT SELECT ON public.task_analytics TO authenticated;


-- ─── RPC: get_campaign_analytics ────────────────────────────────────────────
-- Returns campaign analytics for all campaigns, ordered by enrollment count.
-- SECURITY DEFINER so it bypasses row-level security on the view itself;
-- the caller still needs to be authenticated (enforced by Supabase JWT).

CREATE OR REPLACE FUNCTION public.get_campaign_analytics()
RETURNS TABLE (
  campaign_id       UUID,
  title             TEXT,
  status            TEXT,
  total_enrollments BIGINT,
  total_completions BIGINT,
  unique_students   BIGINT,
  completion_rate   NUMERIC
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    campaign_id,
    title,
    status::TEXT,
    total_enrollments,
    total_completions,
    unique_students,
    completion_rate
  FROM public.campaign_analytics
  ORDER BY total_enrollments DESC, title;
$$;

GRANT EXECUTE ON FUNCTION public.get_campaign_analytics() TO authenticated;


-- ─── RPC: get_task_analytics ─────────────────────────────────────────────────
-- Returns task analytics, optionally filtered to a single campaign.
-- Pass p_campaign_id = NULL to get analytics for all tasks.

CREATE OR REPLACE FUNCTION public.get_task_analytics(p_campaign_id UUID DEFAULT NULL)
RETURNS TABLE (
  task_id              UUID,
  title                TEXT,
  campaign_id          UUID,
  max_capacity         INTEGER,
  total_enrollments    BIGINT,
  total_completions    BIGINT,
  pending_submissions  BIGINT,
  approved_submissions BIGINT,
  completion_rate      NUMERIC
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    task_id,
    title,
    campaign_id,
    max_capacity,
    total_enrollments,
    total_completions,
    pending_submissions,
    approved_submissions,
    completion_rate
  FROM public.task_analytics
  WHERE (p_campaign_id IS NULL OR task_analytics.campaign_id = p_campaign_id)
  ORDER BY total_enrollments DESC, title;
$$;

GRANT EXECUTE ON FUNCTION public.get_task_analytics(UUID) TO authenticated;


-- ============================================================================
-- END OF MIGRATION 022
-- ============================================================================
-- Summary:
--   Views: campaign_analytics, task_analytics
--   RPCs:  get_campaign_analytics(), get_task_analytics(p_campaign_id?)
--
-- Run this in Supabase SQL Editor to activate analytics tracking.
-- No existing tables, columns, or data are modified.
-- ============================================================================
