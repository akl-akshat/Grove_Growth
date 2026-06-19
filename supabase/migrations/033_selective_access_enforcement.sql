-- ============================================================
-- Migration 033: Selective Program Access Enforcement
-- Adds:
--   1. RLS on session table for SELECTIVE campaigns (PROGRAM_ONLY visibility)
--   2. get_program_leaderboard(campaign_id) RPC
--   3. get_program_tasks(campaign_id) RPC (filtered to selected members)
-- All changes are purely additive — zero impact on OPEN campaigns.
-- ============================================================

-- ── 1. Session RLS: SELECTIVE campaign sessions only visible to SELECTED members ──

-- Drop the policy if it already exists (safe re-run)
DROP POLICY IF EXISTS "student_view_selective_sessions" ON session;

-- Students can only view sessions for selective campaigns if they are SELECTED
-- For OPEN campaigns, all sessions remain visible (existing RLS handles that)
CREATE POLICY "student_view_selective_sessions"
  ON session FOR SELECT
  USING (
    -- Must be authenticated
    auth.uid() IS NOT NULL
    AND (
      -- OPEN campaign → always visible
      EXISTS (
        SELECT 1 FROM campaign c
        WHERE c.id = session.campaign_id
          AND c.campaign_type = 'OPEN'
      )
      OR
      -- SELECTIVE campaign → only if status = SELECTED
      EXISTS (
        SELECT 1 FROM campaign c
        WHERE c.id = session.campaign_id
          AND c.campaign_type = 'SELECTIVE'
          AND EXISTS (
            SELECT 1 FROM campaign_application ca
            WHERE ca.campaign_id = c.id
              AND ca.user_id = auth.uid()
              AND ca.status = 'SELECTED'
          )
      )
    )
  );

-- ── 2. RPC: get_program_leaderboard ──────────────────────────────
-- Returns ranked leaderboard of SELECTED members for a specific program.
-- Ranks by total XP earned from tasks that belong to this campaign.
-- Only admins and SELECTED members can call this.

CREATE OR REPLACE FUNCTION get_program_leaderboard(p_campaign_id UUID)
RETURNS TABLE(
  rank          BIGINT,
  user_id       UUID,
  full_name     TEXT,
  avatar_url    TEXT,
  college_name  TEXT,
  program_xp    BIGINT,
  tasks_done    BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_is_admin   BOOLEAN;
  v_caller_is_selected BOOLEAN;
BEGIN
  -- Check caller access
  SELECT EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'ADMIN')
    INTO v_caller_is_admin;

  SELECT EXISTS (
    SELECT 1 FROM campaign_application
    WHERE campaign_id = p_campaign_id
      AND user_id = auth.uid()
      AND status = 'SELECTED'
  ) INTO v_caller_is_selected;

  IF NOT (v_caller_is_admin OR v_caller_is_selected) THEN
    RAISE EXCEPTION 'Forbidden: not a selected member or admin';
  END IF;

  RETURN QUERY
    SELECT
      RANK() OVER (ORDER BY COALESCE(SUM(pt.xp_amount), 0) DESC) AS rank,
      u.id                    AS user_id,
      u.full_name,
      u.avatar_url,
      col.name                AS college_name,
      COALESCE(SUM(pt.xp_amount), 0)::BIGINT  AS program_xp,
      COUNT(DISTINCT s.id)::BIGINT            AS tasks_done
    FROM campaign_application ca
    JOIN users u ON u.id = ca.user_id
    LEFT JOIN college col ON col.id = u.college_id
    -- Find tasks belonging to this campaign
    LEFT JOIN task t ON t.campaign_id = p_campaign_id
    -- Find submissions approved for those tasks
    LEFT JOIN enrollment e ON e.task_id = t.id AND e.user_id = ca.user_id
    LEFT JOIN submission s ON s.enrollment_id = e.id AND s.status = 'APPROVED'
    -- Find XP transactions earned from those tasks
    LEFT JOIN points_transaction pt
           ON pt.user_id = ca.user_id
          AND pt.transaction_type = 'TASK_COMPLETION'
          AND pt.reference_id = t.id::TEXT
          AND pt.amount_xp > 0
    WHERE ca.campaign_id = p_campaign_id
      AND ca.status = 'SELECTED'
    GROUP BY u.id, u.full_name, u.avatar_url, col.name
    ORDER BY program_xp DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION get_program_leaderboard(UUID) TO authenticated;


-- ── 3. RPC: get_selected_members ─────────────────────────────────
-- Returns the list of SELECTED members for a program.
-- Callable by: admins, and SELECTED members of that program.

CREATE OR REPLACE FUNCTION get_selected_members(p_campaign_id UUID)
RETURNS TABLE(
  user_id      UUID,
  full_name    TEXT,
  avatar_url   TEXT,
  college_name TEXT,
  selected_at  TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ok BOOLEAN;
BEGIN
  SELECT (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'ADMIN')
    OR EXISTS (
      SELECT 1 FROM campaign_application
      WHERE campaign_id = p_campaign_id
        AND user_id = auth.uid()
        AND status = 'SELECTED'
    )
  ) INTO v_ok;

  IF NOT v_ok THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  RETURN QUERY
    SELECT
      u.id          AS user_id,
      u.full_name,
      u.avatar_url,
      col.name      AS college_name,
      ca.reviewed_at AS selected_at
    FROM campaign_application ca
    JOIN users u ON u.id = ca.user_id
    LEFT JOIN college col ON col.id = u.college_id
    WHERE ca.campaign_id = p_campaign_id
      AND ca.status = 'SELECTED'
    ORDER BY ca.reviewed_at ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION get_selected_members(UUID) TO authenticated;
