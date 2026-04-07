-- ============================================================================
-- GROVE GROWTH — Client-Safe Task Enrollment RPC
-- Step 12: Direct RPC for task enrollment (replaces enroll-in-task Edge Function)
-- ============================================================================
--
-- WHY THIS EXISTS:
--   The original "enroll-in-task" Edge Function requires a live Supabase Functions
--   server. In local development this fails immediately.
--
--   This function provides the same validation and insertion logic entirely
--   inside PostgreSQL, callable directly via supabase.rpc() from the frontend.
--
-- WHAT IT DOES (same as the Edge Function):
--   1. Resolves the student from auth.uid() — cannot be spoofed
--   2. Checks the user is verified and active
--   3. Verifies the task is ACTIVE and not past deadline
--   4. Checks enrollment capacity (if max_capacity is set)
--   5. Prevents duplicate enrollments
--   6. Inserts the enrollment record
--
-- SECURITY:
--   SECURITY DEFINER — runs with owner privileges
--   auth.uid() inside — user can only enroll for themselves
-- ============================================================================

CREATE OR REPLACE FUNCTION public.student_enroll_in_task(p_task_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user_id     UUID;
  _user        RECORD;
  _task        RECORD;
  _count       INTEGER;
  _enrollment  RECORD;
  _enroll_id   UUID;
BEGIN
  -- 1. Resolve authenticated user from JWT
  _user_id := auth.uid();
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: must be logged in';
  END IF;

  -- 2. Check user exists, is active, and is verified
  SELECT verification_status, is_active, role
  INTO _user
  FROM users
  WHERE id = _user_id;

  IF _user IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;
  IF NOT _user.is_active THEN
    RAISE EXCEPTION 'Account is deactivated';
  END IF;
  IF _user.verification_status != 'VERIFIED' THEN
    RAISE EXCEPTION 'Account must be verified before enrolling in tasks';
  END IF;

  -- 3. Check task is ACTIVE and not past deadline
  SELECT id, status, deadline, max_capacity
  INTO _task
  FROM task
  WHERE id = p_task_id;

  IF _task IS NULL THEN
    RAISE EXCEPTION 'Task not found';
  END IF;
  IF _task.status != 'ACTIVE' THEN
    RAISE EXCEPTION 'Task is not active';
  END IF;
  IF _task.deadline IS NOT NULL AND _task.deadline < now() THEN
    RAISE EXCEPTION 'Task deadline has passed';
  END IF;

  -- 4. Check enrollment capacity
  IF _task.max_capacity IS NOT NULL THEN
    SELECT COUNT(*)::INTEGER INTO _count
    FROM enrollment
    WHERE task_id = p_task_id;

    IF _count >= _task.max_capacity THEN
      RAISE EXCEPTION 'Task enrollment is full';
    END IF;
  END IF;

  -- 5. Check for duplicate enrollment
  SELECT id, status
  INTO _enrollment
  FROM enrollment
  WHERE user_id = _user_id AND task_id = p_task_id;

  IF _enrollment IS NOT NULL THEN
    IF _enrollment.status = 'COMPLETED' THEN
      RAISE EXCEPTION 'Already completed this task';
    END IF;
    RAISE EXCEPTION 'Already enrolled in this task';
  END IF;

  -- 6. Insert enrollment
  INSERT INTO enrollment (user_id, task_id, status)
  VALUES (_user_id, p_task_id, 'ENROLLED')
  RETURNING id INTO _enroll_id;

  RETURN jsonb_build_object(
    'enrollment_id', _enroll_id,
    'message',       'Enrolled successfully'
  );

EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'Already enrolled in this task';
END;
$$;

-- Grant to authenticated users; verification enforcement is inside the function
GRANT EXECUTE ON FUNCTION public.student_enroll_in_task(UUID) TO authenticated;

-- ============================================================================
-- END OF STEP 12
-- ============================================================================
--
-- FRONTEND INTEGRATION (replaces Edge Function call):
--
--   const { data, error } = await supabase.rpc('student_enroll_in_task', {
--     p_task_id: '<uuid>'
--   });
--
-- Requires: migrations 001–011 applied first.
-- ============================================================================
