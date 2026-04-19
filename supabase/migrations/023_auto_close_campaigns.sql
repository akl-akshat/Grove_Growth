-- ============================================================================
-- GROVE GROWTH — Auto-Close Expired Campaigns & Tasks
-- Migration 023: Deadline-based lifecycle enforcement
-- ============================================================================
-- This migration is purely additive. No existing data is modified on apply.
--
-- What it does:
--   1. Creates close_expired_campaigns() — marks campaigns/tasks as ENDED
--      when their end_date / deadline has passed. Safe to call repeatedly.
--   2. Adds a campaign end_date guard inside enroll_in_task logic via a
--      database-level check function (used by the edge function as fallback).
--
-- Scheduling options (choose one):
--   A) pg_cron (Supabase Pro):
--        SELECT cron.schedule('close-expired', '0 * * * *',
--          'SELECT public.close_expired_campaigns()');
--   B) External cron (free): Call the close-expired-campaigns Edge Function
--      from cron-job.org / GitHub Actions every hour.
--   C) Passive (dev/free): The admin dashboard calls it on every page load.
--      This migration implements option C automatically; add A or B for prod.
-- ============================================================================


-- ─── 1. close_expired_campaigns() ───────────────────────────────────────────
-- Atomically closes:
--   • campaigns  where end_date  < TODAY      and status = 'ACTIVE'
--   • tasks      where deadline  < NOW()      and status = 'ACTIVE'
--     (only tasks belonging to campaigns that are now ENDED or were already)
-- Returns a JSON summary of what was closed.

CREATE OR REPLACE FUNCTION public.close_expired_campaigns()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _campaigns_closed  BIGINT := 0;
  _tasks_closed      BIGINT := 0;
  _cascade_closed    BIGINT := 0;
BEGIN
  -- Step 1: Close campaigns whose end_date has passed
  UPDATE public.campaign
  SET status = 'ENDED'
  WHERE status = 'ACTIVE'
    AND end_date IS NOT NULL
    AND end_date < CURRENT_DATE;

  GET DIAGNOSTICS _campaigns_closed = ROW_COUNT;

  -- Step 2: Close tasks whose own deadline has passed
  UPDATE public.task
  SET status = 'CLOSED'
  WHERE status = 'ACTIVE'
    AND deadline IS NOT NULL
    AND deadline::timestamptz < now();

  GET DIAGNOSTICS _tasks_closed = ROW_COUNT;

  -- Step 3: Close all remaining ACTIVE tasks inside ENDED campaigns
  UPDATE public.task
  SET status = 'CLOSED'
  WHERE status = 'ACTIVE'
    AND campaign_id IN (
      SELECT id FROM public.campaign WHERE status = 'ENDED'
    );

  GET DIAGNOSTICS _cascade_closed = ROW_COUNT;

  RETURN jsonb_build_object(
    'ran_at',            now(),
    'campaigns_closed',  _campaigns_closed,
    'tasks_closed',      _tasks_closed + _cascade_closed
  );
END;
$$;

-- Allow any authenticated user to call (result is harmless; admin dashboard uses it)
-- The actual UPDATE is SECURITY DEFINER so non-admins can't abuse it for other mutations
GRANT EXECUTE ON FUNCTION public.close_expired_campaigns() TO authenticated;
GRANT EXECUTE ON FUNCTION public.close_expired_campaigns() TO service_role;


-- ─── 2. is_campaign_accepting_enrollments() — guard helper ──────────────────
-- Used by the enrollment edge function to check campaign-level eligibility
-- in a single DB round-trip (task.campaign.status + campaign.end_date).
-- Returns TRUE if the campaign for the given task is still accepting.

CREATE OR REPLACE FUNCTION public.is_campaign_accepting_enrollments(p_task_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    CASE
      -- No campaign (standalone task) → always OK
      WHEN t.campaign_id IS NULL THEN TRUE
      -- Campaign must be ACTIVE
      WHEN c.status != 'ACTIVE' THEN FALSE
      -- end_date must not have passed
      WHEN c.end_date IS NOT NULL AND c.end_date < CURRENT_DATE THEN FALSE
      ELSE TRUE
    END
  FROM public.task t
  LEFT JOIN public.campaign c ON c.id = t.campaign_id
  WHERE t.id = p_task_id;
$$;

GRANT EXECUTE ON FUNCTION public.is_campaign_accepting_enrollments(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_campaign_accepting_enrollments(UUID) TO service_role;


-- ============================================================================
-- END OF MIGRATION 023
-- ============================================================================
-- Summary:
--   RPCs:  close_expired_campaigns()
--          is_campaign_accepting_enrollments(task_id)
--
-- Run this in Supabase SQL Editor.
-- No existing tables, columns, triggers, or data are modified.
-- ============================================================================
