-- ============================================================================
-- GROVE GROWTH — Client-Safe Task Submission RPC
-- Step 11: Direct RPC for task submission (replaces submit-task Edge Function)
-- ============================================================================
--
-- WHY THIS EXISTS:
--   The original "submit-task" Edge Function requires a live Supabase Functions
--   server. In local dev this fails immediately with "non-2xx status code".
--
--   This function provides the same validation and insertion logic entirely
--   inside PostgreSQL, callable directly via supabase.rpc() from the frontend.
--
-- WHAT IT DOES (same as the Edge Function):
--   1. Resolves the student from auth.uid() — cannot be spoofed
--   2. Verifies the enrollment belongs to the authenticated user
--   3. Verifies the task is ACTIVE and not past deadline
--   4. Validates the submission type matches what was provided
--   5. For FILE submissions, validates the storage path contains user_id/
--      enrollment_id to prevent path traversal attacks
--   6. Inserts the submission record (partial unique index prevents duplicates)
--
-- SECURITY:
--   SECURITY DEFINER — runs with owner privileges
--   auth.uid() check inside — student can only submit for themselves
--   Enrollment ownership enforced in DB — no client trust
-- ============================================================================

CREATE OR REPLACE FUNCTION public.student_submit_task(
  p_enrollment_id UUID,
  p_file_url      TEXT    DEFAULT NULL,
  p_link_url      TEXT    DEFAULT NULL,
  p_form_data     JSONB   DEFAULT NULL,
  p_notes         TEXT    DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user_id     UUID;
  _enrollment  RECORD;
  _task        RECORD;
  _sub_id      UUID;
  _submitted_at TIMESTAMPTZ;
  _sub_type    TEXT;
  _file_url    TEXT := p_file_url;
  _link_url    TEXT := p_link_url;
  _form_data   JSONB := p_form_data;
BEGIN
  -- 1. Resolve authenticated user from JWT
  _user_id := auth.uid();
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: must be logged in';
  END IF;

  -- 2. Verify enrollment exists and belongs to this user
  SELECT id, user_id, task_id, status
  INTO _enrollment
  FROM enrollment
  WHERE id = p_enrollment_id;

  IF _enrollment IS NULL THEN
    RAISE EXCEPTION 'Enrollment not found';
  END IF;
  IF _enrollment.user_id != _user_id THEN
    RAISE EXCEPTION 'Forbidden: this enrollment does not belong to you';
  END IF;
  IF _enrollment.status = 'COMPLETED' THEN
    RAISE EXCEPTION 'Task already completed';
  END IF;
  IF _enrollment.status = 'DROPPED' THEN
    RAISE EXCEPTION 'Enrollment was dropped';
  END IF;

  -- 3. Verify task is ACTIVE and within deadline
  SELECT id, title, status, deadline, submission_type
  INTO _task
  FROM task
  WHERE id = _enrollment.task_id;

  IF _task IS NULL THEN
    RAISE EXCEPTION 'Task not found';
  END IF;
  IF _task.status != 'ACTIVE' THEN
    RAISE EXCEPTION 'Task is no longer active';
  END IF;
  IF _task.deadline IS NOT NULL AND _task.deadline < now() THEN
    RAISE EXCEPTION 'Task deadline has passed';
  END IF;

  _sub_type := _task.submission_type;

  -- 4. Validate submission type fields match what was provided
  IF _sub_type = 'FILE' AND (p_file_url IS NULL OR p_file_url = '') THEN
    RAISE EXCEPTION 'file_url is required for FILE submissions';
  END IF;
  IF _sub_type = 'URL' AND (p_link_url IS NULL OR p_link_url = '') THEN
    RAISE EXCEPTION 'link_url is required for URL submissions';
  END IF;
  IF _sub_type = 'FORM' AND p_form_data IS NULL THEN
    RAISE EXCEPTION 'form_data is required for FORM submissions';
  END IF;

  -- 5. Validate storage path for FILE submissions (path traversal protection)
  --    Expected format: {user_id}/{enrollment_id}/filename
  IF _sub_type = 'FILE' AND p_file_url IS NOT NULL THEN
    IF p_file_url NOT LIKE '%' || _user_id::TEXT || '%' THEN
      RAISE EXCEPTION 'Invalid file path: must contain your user ID';
    END IF;
    IF p_file_url NOT LIKE '%' || p_enrollment_id::TEXT || '%' THEN
      RAISE EXCEPTION 'Invalid file path: must contain the enrollment ID';
    END IF;
  END IF;

  -- 6. Clean payloads — only populate the correct type column
  IF _sub_type != 'FILE'  THEN _file_url  := NULL; END IF;
  IF _sub_type != 'URL'   THEN _link_url  := NULL; END IF;
  IF _sub_type != 'FORM'  THEN _form_data := NULL; END IF;

  -- 7. Insert submission
  --    The partial unique index uq_submission_pending_or_approved prevents
  --    multiple active submissions per enrollment automatically.
  INSERT INTO submission (enrollment_id, file_url, link_url, form_data, notes, status)
  VALUES (p_enrollment_id, _file_url, _link_url, _form_data, p_notes, 'PENDING')
  RETURNING id, submitted_at
  INTO _sub_id, _submitted_at;

  RETURN jsonb_build_object(
    'submission_id',  _sub_id,
    'submitted_at',   _submitted_at,
    'message',        'Submission created successfully'
  );

EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'You already have an active submission for this task. Wait for review or contact admin.';
END;
$$;

-- Grant to authenticated users; ownership enforcement is inside the function
GRANT EXECUTE ON FUNCTION public.student_submit_task(UUID, TEXT, TEXT, JSONB, TEXT) TO authenticated;

-- ============================================================================
-- END OF STEP 11
-- ============================================================================
--
-- FRONTEND INTEGRATION (replaces Edge Function call):
--
--   const { data, error } = await supabase.rpc('student_submit_task', {
--     p_enrollment_id: enrollmentId,
--     p_file_url:      fileUrl ?? null,   // for FILE tasks
--     p_link_url:      linkUrl ?? null,   // for URL tasks
--     p_form_data:     formData ?? null,  // for FORM tasks
--     p_notes:         notes ?? null,
--   });
--
-- FILE UPLOAD (in browser, before calling this RPC):
--   const path = `${userId}/${enrollmentId}/${Date.now()}.${ext}`;
--   await supabase.storage.from('submissions').upload(path, file);
--   // then pass `path` as p_file_url
--
-- Requires: migrations 001–010 applied first.
-- ============================================================================
