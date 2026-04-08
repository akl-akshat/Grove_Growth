-- ============================================================================
-- GROVE GROWTH — Separate XP Reward from Points Reward on Tasks
-- Step 15: Add xp_reward column to task table
-- ============================================================================
--
-- PROBLEM:
--   points_reward was used as both the spendable points amount AND the XP
--   amount, so points == XP on every task.
--
-- SOLUTION:
--   • task.points_reward  → spendable points awarded on completion (stays)
--   • task.xp_reward      → XP awarded on completion (NEW, always >= points)
--
-- DEFAULT RATIO for existing tasks: xp_reward = points_reward * 2
-- Admins can set any independent values going forward.
--
-- Example task with points_reward=100:
--   → Back-filled xp_reward = 200
--   → Student earns 100 spendable PTS + 200 XP for rank progression
--
-- ============================================================================


-- ────────────────────────────────────────────────────────────────────────────
-- 1. ADD xp_reward COLUMN TO task
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE task
  ADD COLUMN IF NOT EXISTS xp_reward INTEGER NOT NULL DEFAULT 0
    CHECK (xp_reward >= 0);

-- Back-fill existing tasks: XP = 2× the spendable points
UPDATE task
SET xp_reward = points_reward * 2
WHERE xp_reward = 0;

-- ────────────────────────────────────────────────────────────────────────────
-- 2. UPDATE award_points() TO ACCEPT EXPLICIT XP AMOUNT
--    Drop the old 6-parameter signature first to eliminate overload ambiguity.
--    The new function has p_xp_amount DEFAULT NULL so all existing callers
--    (daily check-in, spin wheel, etc.) continue to work without changes.
-- ────────────────────────────────────────────────────────────────────────────

-- Drop old signature (6 params, created in migration 014)
DROP FUNCTION IF EXISTS public.award_points(
  UUID, INTEGER, points_tx_type, TEXT, UUID, TEXT
);

CREATE OR REPLACE FUNCTION public.award_points(
  p_user_id     UUID,
  p_amount      INTEGER,
  p_type        points_tx_type,
  p_description TEXT    DEFAULT NULL,
  p_ref_id      UUID    DEFAULT NULL,
  p_ref_type    TEXT    DEFAULT NULL,
  p_xp_amount   INTEGER DEFAULT NULL   -- ← NEW: explicit XP to credit (TASK_REWARD only)
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _tx_id      UUID;
  _actual_xp  INTEGER;
BEGIN
  IF p_amount = 0 THEN
    RAISE EXCEPTION 'Points amount cannot be zero';
  END IF;

  -- Insert transaction record
  INSERT INTO points_transaction (user_id, amount, type, description, reference_id, reference_type)
  VALUES (p_user_id, p_amount, p_type, p_description, p_ref_id, p_ref_type)
  RETURNING id INTO _tx_id;

  -- Atomically update spendable cached_points (all tx types)
  UPDATE users
  SET cached_points = cached_points + p_amount
  WHERE id = p_user_id;

  -- Safety: ensure points don't go negative
  IF (SELECT cached_points FROM users WHERE id = p_user_id) < 0 THEN
    RAISE EXCEPTION 'Insufficient points (would go negative)';
  END IF;

  -- XP update: ONLY for TASK_REWARD and only if positive
  -- Use explicit p_xp_amount if provided, otherwise fall back to p_amount
  IF p_type = 'TASK_REWARD' AND p_amount > 0 THEN
    _actual_xp := COALESCE(p_xp_amount, p_amount);
    UPDATE users
    SET cached_xp = cached_xp + _actual_xp
    WHERE id = p_user_id;
  END IF;

  RETURN _tx_id;
END;
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 3. UPDATE review_submission_atomic() TO USE xp_reward SEPARATELY
-- ────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.review_submission_atomic(
  p_submission_id UUID,
  p_admin_id      UUID,
  p_action        review_status,
  p_review_notes  TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _sub         RECORD;
  _enrollment  RECORD;
  _task        RECORD;
  _student_id  UUID;
  _pts_awarded INTEGER := 0;
  _xp_awarded  INTEGER := 0;
BEGIN
  IF p_action NOT IN ('APPROVED', 'REJECTED') THEN
    RAISE EXCEPTION 'Action must be APPROVED or REJECTED';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_admin_id AND role = 'ADMIN') THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  -- Lock submission row (prevents double-review race)
  SELECT id, enrollment_id, status
  INTO _sub
  FROM submission
  WHERE id = p_submission_id
  FOR UPDATE;

  IF _sub IS NULL THEN
    RAISE EXCEPTION 'Submission not found';
  END IF;

  IF _sub.status != 'PENDING' THEN
    RAISE EXCEPTION 'Submission already reviewed (status: %)', _sub.status;
  END IF;

  -- Get enrollment + task (including NEW xp_reward column)
  SELECT e.id, e.user_id, e.task_id
  INTO _enrollment
  FROM enrollment e
  WHERE e.id = _sub.enrollment_id;

  SELECT t.id, t.title, t.points_reward, t.xp_reward
  INTO _task
  FROM task t
  WHERE t.id = _enrollment.task_id;

  _student_id := _enrollment.user_id;

  -- Update submission
  UPDATE submission
  SET status       = p_action,
      reviewed_by  = p_admin_id,
      reviewed_at  = now(),
      review_notes = p_review_notes
  WHERE id = p_submission_id;

  -- If APPROVED: award POINTS (spendable) and XP (rank) independently
  IF p_action = 'APPROVED' AND _task.points_reward > 0 THEN
    PERFORM public.award_points(
      _student_id,
      _task.points_reward,        -- spendable points awarded
      'TASK_REWARD',
      'Approved: ' || _task.title,
      p_submission_id,
      'submission',
      _task.xp_reward             -- explicit XP amount (may differ from points)
    );
    _pts_awarded := _task.points_reward;
    _xp_awarded  := _task.xp_reward;

    UPDATE enrollment
    SET status = 'COMPLETED', completed_at = now()
    WHERE id = _enrollment.id;
  END IF;

  -- Notification (shows both values)
  INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
  VALUES (
    _student_id,
    CASE WHEN p_action = 'APPROVED' THEN 'SUBMISSION_APPROVED'::notification_type
         ELSE 'SUBMISSION_REJECTED'::notification_type END,
    CASE WHEN p_action = 'APPROVED'
         THEN 'Submission Approved! +' || _task.points_reward || ' PTS · +' || _task.xp_reward || ' XP'
         ELSE 'Submission Rejected' END,
    CASE WHEN p_action = 'APPROVED'
         THEN 'Your submission for "' || _task.title || '" was approved. You earned ' ||
              _task.points_reward || ' spendable points and ' || _task.xp_reward || ' XP.'
         ELSE 'Your submission for "' || _task.title || '" was rejected.' ||
              COALESCE(' Reason: ' || p_review_notes, '') END,
    p_submission_id,
    'submission'
  );

  RETURN jsonb_build_object(
    'success',        true,
    'points_awarded', _pts_awarded,
    'xp_awarded',     _xp_awarded,
    'action',         p_action::text
  );
END;
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 4. GRANTS
-- ────────────────────────────────────────────────────────────────────────────

GRANT EXECUTE ON FUNCTION public.award_points(
  UUID, INTEGER, points_tx_type, TEXT, UUID, TEXT, INTEGER
) TO service_role;
GRANT EXECUTE ON FUNCTION public.review_submission_atomic(
  UUID, UUID, review_status, TEXT
) TO service_role;

-- ============================================================================
-- END OF STEP 15
-- ============================================================================
--
-- AFTER RUNNING THIS MIGRATION:
--   1. Run 014_xp_separation.sql first (if not already applied)
--   2. Existing tasks: xp_reward = points_reward × 2  (auto back-filled)
--   3. New tasks: admin sets both values independently in the create-task form
--   4. On approval: student earns points_reward PTS + xp_reward XP separately
--
-- EXAMPLE:
--   Task "Instagram Story" with points_reward=150, xp_reward=300
--   → Student earns 150 spendable PTS + 300 XP toward rank
--
-- APPLY: Run in Supabase SQL Editor.
-- ============================================================================
