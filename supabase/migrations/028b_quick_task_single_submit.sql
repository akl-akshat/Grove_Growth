-- ============================================================================
-- GROVE GROWTH — Quick Tasks: Single-Submission Enforcement
-- Patch 028b: Run after 028_quick_tasks.sql
-- ============================================================================
-- PROBLEM: A student can submit multiple times for the same quick task because
--   the submission table has no unique constraint on enrollment_id (by design —
--   regular tasks may allow re-submission after rejection).
--
-- FIX (three layers):
--   1. DB trigger — blocks any INSERT into submission if the enrollment belongs
--      to a quick task and a submission already exists for that enrollment.
--   2. get_quick_tasks() — updated to return `has_submitted` per caller so
--      the frontend can show the correct state without an extra round-trip.
--   3. Frontend (types + UI) updated separately.
-- ============================================================================


-- ── 1. Trigger function ──────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.prevent_duplicate_quick_task_submission()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _task_id     UUID;
  _is_quick    BOOLEAN;
  _sub_count   INTEGER;
BEGIN
  -- Resolve the task_id from the enrollment
  SELECT e.task_id
  INTO   _task_id
  FROM   enrollment e
  WHERE  e.id = NEW.enrollment_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Enrollment not found for id %', NEW.enrollment_id;
  END IF;

  -- Check if the task is a quick task
  SELECT is_quick_task
  INTO   _is_quick
  FROM   task
  WHERE  id = _task_id;

  -- Only apply the restriction to quick tasks
  IF _is_quick IS TRUE THEN
    SELECT COUNT(*)
    INTO   _sub_count
    FROM   submission
    WHERE  enrollment_id = NEW.enrollment_id;

    IF _sub_count > 0 THEN
      RAISE EXCEPTION
        'You have already submitted this quick task. Only one submission is allowed per quick task.'
        USING ERRCODE = 'unique_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Attach the trigger BEFORE INSERT so the check runs before the row is written
DROP TRIGGER IF EXISTS trg_prevent_quick_task_resubmit ON submission;

CREATE TRIGGER trg_prevent_quick_task_resubmit
  BEFORE INSERT ON submission
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_duplicate_quick_task_submission();


-- ── 2. Rebuild get_quick_tasks() with has_submitted ──────────────────────────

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
      -- is the calling student enrolled?
      'is_enrolled', (
        SELECT EXISTS (
          SELECT 1 FROM enrollment e
          WHERE e.task_id = t.id AND e.user_id = _user_id
        )
      ),
      -- has the calling student already submitted? (prevents re-submit UI)
      'has_submitted', (
        SELECT EXISTS (
          SELECT 1
          FROM   submission s
          JOIN   enrollment e ON s.enrollment_id = e.id
          WHERE  e.task_id    = t.id
            AND  e.user_id    = _user_id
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


-- ── 3. Also rebuild get_admin_quick_tasks() for consistency ──────────────────
-- (no behaviour change — just keeps it in sync with the updated schema comment)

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
        SELECT COUNT(*)
        FROM   submission s
        JOIN   enrollment e ON s.enrollment_id = e.id
        WHERE  e.task_id = t.id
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
-- SUMMARY
-- ============================================================================
-- trg_prevent_quick_task_resubmit  — BEFORE INSERT trigger on submission
--   → raises unique_violation if student already has a submission for the same
--     quick-task enrollment.  Regular tasks are NOT affected.
--
-- get_quick_tasks()                — now returns `has_submitted` boolean
--   → frontend can show "Submitted ✓" state without an extra query.
-- ============================================================================
