-- ============================================================================
-- GROVE GROWTH — Client-Safe Reward Redemption RPC
-- Step 10: Direct RPC for reward redemption (replaces Edge Function)
-- ============================================================================
--
-- WHY THIS EXISTS:
--   The original "redeem-reward" Edge Function requires a live Supabase
--   Functions server (local dev via `supabase functions serve` OR deployed).
--   In local development without that, the call fails immediately.
--
--   This function provides the same logic entirely inside PostgreSQL, callable
--   directly from the Supabase JS client via supabase.rpc().
--
-- WHAT IT DOES (same as the Edge Function):
--   1. Resolves the student from auth.uid() — cannot be spoofed by client
--   2. Calls redeem_reward_atomic() — atomic: deducts points, creates
--      PENDING redemption, decrements stock, notifies student
--   3. Broadcasts REWARD_REQUEST notification to ALL active admins
--   4. Returns the same JSON shape the Edge Function returned
--
-- SECURITY:
--   SECURITY DEFINER — runs with owner privileges, bypasses RLS
--   auth.uid() check inside — only the authenticated student themselves
--   role = 'STUDENT' guard — admins cannot self-redeem via this function
-- ============================================================================

CREATE OR REPLACE FUNCTION public.student_redeem_reward(p_reward_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user_id       UUID;
  _result        JSONB;
  _redemption_id UUID;
  _reward_name   TEXT;
  _student_name  TEXT;
BEGIN
  -- 1. Resolve authenticated user from JWT (cannot be passed by client)
  _user_id := auth.uid();

  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: must be logged in';
  END IF;

  -- 2. Only students may redeem (admins have separate management tools)
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = _user_id AND role = 'STUDENT') THEN
    RAISE EXCEPTION 'Only students can redeem rewards';
  END IF;

  -- 3. Call the existing atomic function (handles all business logic + locks)
  _result := public.redeem_reward_atomic(_user_id, p_reward_id);

  -- 4. Extract the new redemption ID from the result
  _redemption_id := (_result->>'redemption_id')::UUID;

  -- 5. Fetch names for the admin notification message
  SELECT name      INTO _reward_name  FROM reward WHERE id = p_reward_id;
  SELECT full_name INTO _student_name FROM users  WHERE id = _user_id;

  -- 6. Broadcast REWARD_REQUEST notification to all active admins
  --    Each admin gets their own notification row so each can see + act on it.
  INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
  SELECT
    u.id,
    'REWARD_REQUEST'::notification_type,
    'New Reward Redemption Request',
    COALESCE(_student_name, 'A student') || ' requested "' || COALESCE(_reward_name, 'a reward') || '"',
    _redemption_id,
    'redemption'
  FROM users u
  WHERE u.role = 'ADMIN' AND u.is_active = true;

  -- 7. Return same shape as the old Edge Function response
  RETURN jsonb_build_object(
    'redemption_id',    _redemption_id,
    'points_spent',     (_result->>'points_spent')::INTEGER,
    'remaining_points', (_result->>'remaining_points')::INTEGER,
    'message',          'Reward redeemed successfully. Pending admin approval.'
  );
END;
$$;

-- Grant to authenticated users; role enforcement is inside the function
GRANT EXECUTE ON FUNCTION public.student_redeem_reward(UUID) TO authenticated;

-- ============================================================================
-- END OF STEP 10
-- ============================================================================
--
-- FRONTEND INTEGRATION (replaces Edge Function call):
--
--   const { data, error } = await supabase.rpc('student_redeem_reward', {
--     p_reward_id: '<uuid>'
--   });
--
-- This must be called AFTER running 009_redemption_admin_flow.sql since it
-- depends on the 'REWARD_REQUEST' notification_type added there.
-- ============================================================================
