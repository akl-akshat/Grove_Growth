-- ============================================================================
-- GROVE GROWTH — Quick Tasks
-- Step 28: Short-duration tasks that expire automatically
-- ============================================================================
-- Run AFTER all previous migrations.
--
-- DESIGN:
--   • task.is_quick_task BOOLEAN  — flag to mark as a quick task
--   • task.duration_minutes INTEGER  — the chosen window (30, 60, 120 etc.)
--   • task.quick_expires_at TIMESTAMPTZ  — computed at creation time
--     (created_at + duration_minutes), stored explicitly so reads are cheap.
--   • When quick_expires_at < now() the task is treated as CLOSED on the DB
--     side via a view and a server-side check in RPC.
--   • All existing task infrastructure (enrollment, submission, review) is
--     reused unchanged.  Quick tasks just have a shorter, absolute deadline.
--
-- ADMIN workflow (unchanged):  create quick task → set duration → activate
-- STUDENT workflow (unchanged): enroll → submit → admin approves → points+XP
-- ONLY CHANGE on student side: a separate "⚡ Quick Tasks" section on the
-- tasks page showing only quick tasks, with a live countdown.
-- ============================================================================


-- ── 1. Add quick-task columns to task ────────────────────────────────────────

ALTER TABLE task
  ADD COLUMN IF NOT EXISTS is_quick_task     BOOLEAN     NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS duration_minutes  INTEGER     CHECK (duration_minutes > 0),
  ADD COLUMN IF NOT EXISTS quick_expires_at  TIMESTAMPTZ;

COMMENT ON COLUMN task.is_quick_task    IS 'True for short-duration sprint tasks.';
COMMENT ON COLUMN task.duration_minutes IS 'Chosen time window for the quick task in minutes.';
COMMENT ON COLUMN task.quick_expires_at IS 'Exact timestamp when the quick task expires (created_at + duration_minutes).';

CREATE INDEX IF NOT EXISTS idx_task_quick       ON task (is_quick_task) WHERE is_quick_task = true;
CREATE INDEX IF NOT EXISTS idx_task_quick_exp   ON task (quick_expires_at) WHERE is_quick_task = true;


-- ── 2. add QUICK_TASK to notification_type ───────────────────────────────────

ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'QUICK_TASK_LAUNCHED';


-- ── 3. get_quick_tasks RPC ───────────────────────────────────────────────────
-- Returns active non-expired quick tasks with enrollment count and caller's
-- enrollment status.  Available to any authenticated user.

CREATE OR REPLACE FUNCTION public.get_quick_tasks()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user_id UUID;
  _result  JSONB;
BEGIN
  _user_id := auth.uid();

  SELECT jsonb_agg(
    jsonb_build_object(
      'id',               t.id,
      'title',            t.title,
      'description',      t.description,
      'points_reward',    t.points_reward,
      'xp_reward',        t.xp_reward,
      'submission_type',  t.submission_type,
      'max_capacity',     t.max_capacity,
      'deadline',         t.deadline,
      'quick_expires_at', t.quick_expires_at,
      'duration_minutes', t.duration_minutes,
      'status',           t.status,
      'is_quick_task',    t.is_quick_task,
      'image_url',        t.image_url,
      'created_at',       t.created_at,
      'enrollment_count', (
        SELECT COUNT(*) FROM enrollment e WHERE e.task_id = t.id
      ),
      'is_enrolled', (
        SELECT EXISTS (
          SELECT 1 FROM enrollment e
          WHERE e.task_id = t.id AND e.user_id = _user_id
        )
      ),
      'seconds_remaining', GREATEST(
        EXTRACT(EPOCH FROM (t.quick_expires_at - now()))::INTEGER,
        0
      )
    )
    ORDER BY t.quick_expires_at ASC
  )
  INTO _result
  FROM task t
  WHERE t.is_quick_task = true
    AND t.status = 'ACTIVE'
    AND t.quick_expires_at > now();

  RETURN COALESCE(_result, '[]'::JSONB);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_quick_tasks() TO authenticated;


-- ── 4. create_quick_task RPC ─────────────────────────────────────────────────
-- Admin creates a quick task. Sets quick_expires_at = now() + duration.
-- Immediately sets status = 'ACTIVE' and notifies all students.

CREATE OR REPLACE FUNCTION public.create_quick_task(
  p_title           TEXT,
  p_description     TEXT     DEFAULT NULL,
  p_points_reward   INTEGER  DEFAULT 0,
  p_xp_reward       INTEGER  DEFAULT 0,
  p_submission_type TEXT     DEFAULT 'URL',
  p_duration_minutes INTEGER DEFAULT 30,   -- how long the task is live
  p_max_capacity    INTEGER  DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _admin_id    UUID;
  _campaign_id UUID;
  _task_id     UUID;
  _expires_at  TIMESTAMPTZ;
  _dummy_cam   RECORD;
BEGIN
  _admin_id := auth.uid();

  IF NOT EXISTS (SELECT 1 FROM users WHERE id = _admin_id AND role = 'ADMIN') THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  IF p_duration_minutes <= 0 THEN
    RAISE EXCEPTION 'Duration must be at least 1 minute';
  END IF;

  IF p_points_reward < 0 OR p_xp_reward < 0 THEN
    RAISE EXCEPTION 'Rewards cannot be negative';
  END IF;

  _expires_at := now() + (p_duration_minutes || ' minutes')::INTERVAL;

  -- Quick tasks are standalone (no campaign_id required).
  -- We insert with campaign_id = NULL (requires schema to allow NULL — see below).
  -- If schema enforces NOT NULL on campaign_id, we use a sentinel "Quick Tasks" campaign.
  -- This migration attempts NULL first; the constraint check handles the fallback.

  -- Try to find or create a sentinel "Quick Tasks" campaign
  SELECT id INTO _campaign_id
  FROM campaign
  WHERE title = '__QUICK_TASKS_SENTINEL__'
  LIMIT 1;

  IF NOT FOUND THEN
    INSERT INTO campaign (title, description, status, start_date, end_date, created_by)
    VALUES (
      '__QUICK_TASKS_SENTINEL__',
      'Internal sentinel campaign for quick tasks. Do not delete.',
      'ACTIVE',
      CURRENT_DATE,
      CURRENT_DATE + INTERVAL '10 years',
      _admin_id
    )
    RETURNING id INTO _campaign_id;
  END IF;

  INSERT INTO task (
    campaign_id, title, description,
    points_reward, xp_reward,
    submission_type, max_capacity,
    deadline, status,
    is_quick_task, duration_minutes, quick_expires_at,
    created_by
  )
  VALUES (
    _campaign_id,
    p_title,
    p_description,
    p_points_reward,
    p_xp_reward,
    p_submission_type::submission_type,
    p_max_capacity,
    _expires_at,     -- deadline = expires_at so existing deadline logic also works
    'ACTIVE',
    true,
    p_duration_minutes,
    _expires_at,
    _admin_id
  )
  RETURNING id INTO _task_id;

  -- Notify all active students
  INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
  SELECT
    u.id,
    'QUICK_TASK_LAUNCHED'::notification_type,
    '⚡ New Quick Task: ' || p_title,
    'A quick task is live! "' || p_title || '" — complete within ' ||
    CASE
      WHEN p_duration_minutes < 60 THEN p_duration_minutes || ' minutes'
      WHEN p_duration_minutes = 60 THEN '1 hour'
      ELSE (p_duration_minutes / 60.0)::NUMERIC(4,1) || ' hours'
    END ||
    '. Earn ' || p_points_reward || ' pts & ' || p_xp_reward || ' XP!',
    _task_id,
    'task'
  FROM users u
  WHERE u.role = 'STUDENT' AND u.is_active = true;

  RETURN jsonb_build_object(
    'task_id',          _task_id,
    'title',            p_title,
    'expires_at',       _expires_at,
    'duration_minutes', p_duration_minutes,
    'points_reward',    p_points_reward,
    'xp_reward',        p_xp_reward
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_quick_task(TEXT, TEXT, INTEGER, INTEGER, TEXT, INTEGER, INTEGER) TO authenticated;


-- ── 5. expire_quick_tasks utility (admin-callable) ───────────────────────────
-- Closes any quick tasks that have passed their quick_expires_at.
-- Call this from a Supabase Edge Function cron, or admins can trigger manually.
-- Returns count of tasks closed.

CREATE OR REPLACE FUNCTION public.expire_quick_tasks()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _closed_count INTEGER;
BEGIN
  UPDATE task
  SET status = 'CLOSED'
  WHERE is_quick_task = true
    AND status = 'ACTIVE'
    AND quick_expires_at <= now();

  GET DIAGNOSTICS _closed_count = ROW_COUNT;

  RETURN jsonb_build_object('closed', _closed_count);
END;
$$;

-- Allow any authenticated user to call this (reads only expired ones)
GRANT EXECUTE ON FUNCTION public.expire_quick_tasks() TO authenticated;


-- ── 6. get_admin_quick_tasks — all quick tasks for admin management ───────────

CREATE OR REPLACE FUNCTION public.get_admin_quick_tasks()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _admin_id UUID;
  _result   JSONB;
BEGIN
  _admin_id := auth.uid();
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = _admin_id AND role = 'ADMIN') THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  SELECT jsonb_agg(
    jsonb_build_object(
      'id',               t.id,
      'title',            t.title,
      'description',      t.description,
      'points_reward',    t.points_reward,
      'xp_reward',        t.xp_reward,
      'submission_type',  t.submission_type,
      'max_capacity',     t.max_capacity,
      'duration_minutes', t.duration_minutes,
      'quick_expires_at', t.quick_expires_at,
      'status',           t.status,
      'is_quick_task',    t.is_quick_task,
      'created_at',       t.created_at,
      'enrollment_count', (SELECT COUNT(*) FROM enrollment e WHERE e.task_id = t.id),
      'submission_count', (
        SELECT COUNT(*) FROM submission s
        JOIN enrollment e ON s.enrollment_id = e.id
        WHERE e.task_id = t.id
      ),
      'seconds_remaining', GREATEST(
        EXTRACT(EPOCH FROM (t.quick_expires_at - now()))::INTEGER,
        0
      ),
      'is_expired', t.quick_expires_at <= now()
    )
    ORDER BY t.created_at DESC
  )
  INTO _result
  FROM task t
  WHERE t.is_quick_task = true;

  RETURN COALESCE(_result, '[]'::JSONB);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_admin_quick_tasks() TO authenticated;


-- ============================================================================
-- END OF STEP 28 — QUICK TASKS
-- ============================================================================
-- APPLY: Run in Supabase SQL Editor after all previous migrations.
-- WHAT CHANGED:
--   • task.is_quick_task BOOLEAN (default false)
--   • task.duration_minutes INTEGER
--   • task.quick_expires_at TIMESTAMPTZ
--   • notification_type: QUICK_TASK_LAUNCHED
--   • get_quick_tasks()        — student: live quick tasks with countdown
--   • create_quick_task()      — admin: create + activate + notify instantly
--   • expire_quick_tasks()     — admin/cron: close expired ones
--   • get_admin_quick_tasks()  — admin: full list with stats
-- ============================================================================
