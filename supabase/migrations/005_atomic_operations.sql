-- ============================================================================
-- GROVE GROWTH — Atomic Operations & Hardening
-- Step 5b: Production-grade RPC functions with full transactional safety
-- ============================================================================
-- These Postgres functions wrap critical multi-table operations in a single
-- transaction. Edge Functions call them via supabase.rpc().
--
-- If ANY step fails, the ENTIRE transaction rolls back → no partial state.
-- ============================================================================


-- ────────────────────────────────────────────────────────────────────────────
-- FIX #4: Prevent multiple submissions per enrollment
-- ────────────────────────────────────────────────────────────────────────────
-- Original spec said "multiple submissions allowed" but production hardening
-- requires at most ONE active submission per enrollment to prevent abuse.
-- If a submission is REJECTED, the student can re-submit (new row).

-- We do NOT add a simple UNIQUE(enrollment_id) because rejected submissions
-- should allow re-submit. Instead, we use a partial unique index:
CREATE UNIQUE INDEX uq_submission_pending_or_approved
  ON submission (enrollment_id)
  WHERE status IN ('PENDING', 'APPROVED');

-- This means: only ONE non-rejected submission per enrollment at a time.


-- ────────────────────────────────────────────────────────────────────────────
-- HELPER: Atomic points award + cached_points sync
-- ────────────────────────────────────────────────────────────────────────────
-- Single function ensures points_transaction and users.cached_points
-- are ALWAYS in sync within the same transaction.

CREATE OR REPLACE FUNCTION public.award_points(
  p_user_id     UUID,
  p_amount      INTEGER,
  p_type        points_tx_type,
  p_description TEXT DEFAULT NULL,
  p_ref_id      UUID DEFAULT NULL,
  p_ref_type    TEXT DEFAULT NULL
)
RETURNS UUID  -- returns the points_transaction ID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _tx_id UUID;
BEGIN
  -- Validate
  IF p_amount = 0 THEN
    RAISE EXCEPTION 'Points amount cannot be zero';
  END IF;

  -- Insert transaction
  INSERT INTO points_transaction (user_id, amount, type, description, reference_id, reference_type)
  VALUES (p_user_id, p_amount, p_type, p_description, p_ref_id, p_ref_type)
  RETURNING id INTO _tx_id;

  -- Atomically update cached_points
  UPDATE users
  SET cached_points = cached_points + p_amount
  WHERE id = p_user_id;

  -- Safety: ensure points don't go negative
  IF (SELECT cached_points FROM users WHERE id = p_user_id) < 0 THEN
    RAISE EXCEPTION 'Insufficient points (would go negative)';
  END IF;

  RETURN _tx_id;
END;
$$;


-- ────────────────────────────────────────────────────────────────────────────
-- RPC: review_submission_atomic
-- ────────────────────────────────────────────────────────────────────────────
-- Uses SELECT ... FOR UPDATE to lock the submission row.
-- Only ONE admin can approve/reject at a time — prevents double-review.

CREATE OR REPLACE FUNCTION public.review_submission_atomic(
  p_submission_id UUID,
  p_admin_id      UUID,
  p_action        review_status,   -- 'APPROVED' or 'REJECTED'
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
BEGIN
  -- Validate action
  IF p_action NOT IN ('APPROVED', 'REJECTED') THEN
    RAISE EXCEPTION 'Action must be APPROVED or REJECTED';
  END IF;

  -- Verify admin
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_admin_id AND role = 'ADMIN') THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  -- FIX #2: Lock the submission row with FOR UPDATE to prevent race condition
  SELECT id, enrollment_id, status
  INTO _sub
  FROM submission
  WHERE id = p_submission_id
  FOR UPDATE;  -- ← THIS PREVENTS DOUBLE-REVIEW

  IF _sub IS NULL THEN
    RAISE EXCEPTION 'Submission not found';
  END IF;

  IF _sub.status != 'PENDING' THEN
    RAISE EXCEPTION 'Submission already reviewed (status: %)', _sub.status;
  END IF;

  -- Get enrollment + task
  SELECT e.id, e.user_id, e.task_id
  INTO _enrollment
  FROM enrollment e
  WHERE e.id = _sub.enrollment_id;

  SELECT t.id, t.title, t.points_reward
  INTO _task
  FROM task t
  WHERE t.id = _enrollment.task_id;

  _student_id := _enrollment.user_id;

  -- Update submission (still under lock)
  UPDATE submission
  SET status = p_action,
      reviewed_by = p_admin_id,
      reviewed_at = now(),
      review_notes = p_review_notes
  WHERE id = p_submission_id;

  -- If APPROVED: award points + complete enrollment (all atomic)
  IF p_action = 'APPROVED' AND _task.points_reward > 0 THEN
    PERFORM public.award_points(
      _student_id,
      _task.points_reward,
      'TASK_REWARD',
      'Approved: ' || _task.title,
      p_submission_id,
      'submission'
    );
    _pts_awarded := _task.points_reward;

    -- Mark enrollment as COMPLETED
    UPDATE enrollment
    SET status = 'COMPLETED', completed_at = now()
    WHERE id = _enrollment.id;
  END IF;

  -- Create notification
  INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
  VALUES (
    _student_id,
    CASE WHEN p_action = 'APPROVED' THEN 'SUBMISSION_APPROVED'::notification_type
         ELSE 'SUBMISSION_REJECTED'::notification_type END,
    CASE WHEN p_action = 'APPROVED'
         THEN 'Submission Approved! +' || _task.points_reward || ' pts'
         ELSE 'Submission Rejected' END,
    CASE WHEN p_action = 'APPROVED'
         THEN 'Your submission for "' || _task.title || '" was approved.'
         ELSE 'Your submission for "' || _task.title || '" was rejected.' ||
              COALESCE(' Reason: ' || p_review_notes, '') END,
    p_submission_id,
    'submission'
  );

  RETURN jsonb_build_object(
    'success', true,
    'points_awarded', _pts_awarded,
    'action', p_action::text
  );
END;
$$;


-- ────────────────────────────────────────────────────────────────────────────
-- RPC: redeem_reward_atomic
-- ────────────────────────────────────────────────────────────────────────────
-- FIX #3 & #6: Atomic stock decrement + points deduction.
-- Uses UPDATE ... WHERE stock > 0 RETURNING to prevent overselling.

CREATE OR REPLACE FUNCTION public.redeem_reward_atomic(
  p_user_id   UUID,
  p_reward_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _reward    RECORD;
  _user_pts  INTEGER;
  _red_id    UUID;
BEGIN
  -- Lock reward row + check stock atomically
  SELECT id, name, cost_points, stock, is_active
  INTO _reward
  FROM reward
  WHERE id = p_reward_id
  FOR UPDATE;

  IF _reward IS NULL THEN
    RAISE EXCEPTION 'Reward not found';
  END IF;
  IF NOT _reward.is_active THEN
    RAISE EXCEPTION 'Reward is no longer available';
  END IF;
  IF _reward.stock <= 0 THEN
    RAISE EXCEPTION 'Reward is out of stock';
  END IF;

  -- Check user points
  SELECT cached_points INTO _user_pts
  FROM users WHERE id = p_user_id FOR UPDATE;  -- lock user row too

  IF _user_pts IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;
  IF _user_pts < _reward.cost_points THEN
    RAISE EXCEPTION 'Insufficient points. Need %, have %', _reward.cost_points, _user_pts;
  END IF;

  -- FIX #3: Atomic stock decrement
  UPDATE reward
  SET stock = stock - 1
  WHERE id = p_reward_id AND stock > 0;

  -- Deduct points atomically via helper
  PERFORM public.award_points(
    p_user_id,
    -_reward.cost_points,
    'REWARD_REDEMPTION',
    'Redeemed: ' || _reward.name,
    p_reward_id,
    'reward'
  );

  -- Create redemption record
  INSERT INTO redemption (user_id, reward_id, points_spent, status)
  VALUES (p_user_id, p_reward_id, _reward.cost_points, 'PENDING')
  RETURNING id INTO _red_id;

  -- Notification
  INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
  VALUES (
    p_user_id,
    'REWARD_REDEEMED',
    'Reward Redeemed: ' || _reward.name,
    'You spent ' || _reward.cost_points || ' points to redeem "' || _reward.name || '".',
    _red_id,
    'redemption'
  );

  RETURN jsonb_build_object(
    'success', true,
    'redemption_id', _red_id,
    'points_spent', _reward.cost_points,
    'remaining_points', _user_pts - _reward.cost_points
  );
END;
$$;


-- ────────────────────────────────────────────────────────────────────────────
-- RPC: daily_checkin_atomic
-- ────────────────────────────────────────────────────────────────────────────
-- Atomic: check, insert, update streak, award points — all in one TX.

CREATE OR REPLACE FUNCTION public.daily_checkin_atomic(
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _today       DATE := CURRENT_DATE;
  _user        RECORD;
  _new_streak  INTEGER;
  _pts_earned  INTEGER;
BEGIN
  -- Lock user row
  SELECT last_checkin_date, streak_days, cached_points
  INTO _user
  FROM users
  WHERE id = p_user_id
  FOR UPDATE;

  IF _user IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  -- Calculate streak
  IF _user.last_checkin_date IS NOT NULL AND _user.last_checkin_date = _today - INTERVAL '1 day' THEN
    _new_streak := _user.streak_days + 1;  -- consecutive
  ELSE
    _new_streak := 1;  -- reset
  END IF;

  -- Streak-scaled points
  _pts_earned := CASE
    WHEN _new_streak >= 30 THEN 50
    WHEN _new_streak >= 14 THEN 30
    WHEN _new_streak >= 7  THEN 20
    WHEN _new_streak >= 3  THEN 15
    ELSE 10
  END;

  -- Insert checkin (UNIQUE constraint prevents double)
  INSERT INTO daily_checkin (user_id, checkin_date, points_earned, streak_count)
  VALUES (p_user_id, _today, _pts_earned, _new_streak);

  -- Award points atomically
  PERFORM public.award_points(
    p_user_id,
    _pts_earned,
    'DAILY_CHECKIN',
    'Day ' || _new_streak || ' streak check-in',
    NULL,
    'checkin'
  );

  -- Update user streak info
  UPDATE users
  SET streak_days = _new_streak,
      last_checkin_date = _today
  WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'success', true,
    'points_earned', _pts_earned,
    'streak_days', _new_streak,
    'total_points', _user.cached_points + _pts_earned
  );
END;
$$;


-- ────────────────────────────────────────────────────────────────────────────
-- RPC: spin_wheel_atomic
-- ────────────────────────────────────────────────────────────────────────────
-- Atomic: check, generate prize, insert record, award points.

CREATE OR REPLACE FUNCTION public.spin_wheel_atomic(
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _today      DATE := CURRENT_DATE;
  _random     FLOAT;
  _prize_pts  INTEGER;
  _prize_label TEXT;
BEGIN
  -- Lock user row to prevent concurrent spins
  PERFORM 1 FROM users WHERE id = p_user_id FOR UPDATE;

  -- Weighted random prize selection
  _random := random() * 100;

  IF    _random < 30 THEN _prize_pts := 10;  _prize_label := '10 Coins';
  ELSIF _random < 55 THEN _prize_pts := 25;  _prize_label := '25 Coins';
  ELSIF _random < 70 THEN _prize_pts := 50;  _prize_label := '50 Coins';
  ELSIF _random < 75 THEN _prize_pts := 100; _prize_label := '100 Coins';
  ELSIF _random < 95 THEN _prize_pts := 0;   _prize_label := 'Try Again';
  ELSE                    _prize_pts := 5;   _prize_label := '5 Bonus Coins';
  END IF;

  -- Insert spin record (UNIQUE constraint prevents double)
  INSERT INTO spin_wheel_record (user_id, points_won, prize_label, spin_date)
  VALUES (p_user_id, _prize_pts, _prize_label, _today);

  -- Award points if won
  IF _prize_pts > 0 THEN
    PERFORM public.award_points(
      p_user_id,
      _prize_pts,
      'SPIN_WHEEL',
      'Spin wheel: ' || _prize_label,
      NULL,
      'spin'
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'prize_label', _prize_label,
    'points_won', _prize_pts
  );
END;
$$;


-- ────────────────────────────────────────────────────────────────────────────
-- RPC: award_badge_atomic
-- ────────────────────────────────────────────────────────────────────────────
-- FIX #7: Atomic badge award — prevents duplicate badges via
-- INSERT ON CONFLICT DO NOTHING, and awards bonus points if first insert.

CREATE OR REPLACE FUNCTION public.award_badge_atomic(
  p_user_id  UUID,
  p_badge_id UUID
)
RETURNS BOOLEAN  -- true if newly awarded, false if already had it
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _badge       RECORD;
  _inserted    BOOLEAN;
BEGIN
  -- Get badge info
  SELECT id, name, description, bonus_points
  INTO _badge
  FROM badge WHERE id = p_badge_id;

  IF _badge IS NULL THEN RETURN false; END IF;

  -- Insert only if not already earned (ON CONFLICT = skip)
  INSERT INTO user_badge (user_id, badge_id)
  VALUES (p_user_id, p_badge_id)
  ON CONFLICT (user_id, badge_id) DO NOTHING;

  -- Check if the insert actually happened
  GET DIAGNOSTICS _inserted = ROW_COUNT;

  IF NOT _inserted THEN
    RETURN false;  -- already had this badge
  END IF;

  -- Award bonus points if any
  IF _badge.bonus_points > 0 THEN
    PERFORM public.award_points(
      p_user_id,
      _badge.bonus_points,
      'BADGE_BONUS',
      'Badge earned: ' || _badge.name,
      p_badge_id,
      'badge'
    );
  END IF;

  -- Notification
  INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
  VALUES (
    p_user_id,
    'BADGE_EARNED',
    'Badge Earned: ' || _badge.name,
    _badge.description,
    p_badge_id,
    'badge'
  );

  RETURN true;
END;
$$;


-- ────────────────────────────────────────────────────────────────────────────
-- RPC: check_and_award_badges
-- ────────────────────────────────────────────────────────────────────────────
-- Checks all badge criteria for a user and awards any newly met badges.
-- Called after review_submission_atomic, but can be called independently.

CREATE OR REPLACE FUNCTION public.check_and_award_badges(
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user             RECORD;
  _completed_tasks  INTEGER;
  _badge            RECORD;
  _newly_earned     TEXT[] := '{}';
BEGIN
  -- Get user stats
  SELECT cached_points, streak_days INTO _user
  FROM users WHERE id = p_user_id;

  IF _user IS NULL THEN RETURN '{"badges_earned":[]}'::jsonb; END IF;

  -- Count completed tasks
  SELECT COUNT(*) INTO _completed_tasks
  FROM enrollment
  WHERE user_id = p_user_id AND status = 'COMPLETED';

  -- Check each badge
  FOR _badge IN SELECT * FROM badge LOOP
    DECLARE
      _met BOOLEAN := false;
    BEGIN
      CASE _badge.criteria_type
        WHEN 'tasks_completed' THEN _met := _completed_tasks >= _badge.criteria_value;
        WHEN 'streak_days'     THEN _met := _user.streak_days >= _badge.criteria_value;
        WHEN 'total_points'    THEN _met := _user.cached_points >= _badge.criteria_value;
        ELSE _met := false;
      END CASE;

      IF _met THEN
        IF public.award_badge_atomic(p_user_id, _badge.id) THEN
          _newly_earned := array_append(_newly_earned, _badge.name);
        END IF;
      END IF;
    END;
  END LOOP;

  RETURN jsonb_build_object('badges_earned', to_jsonb(_newly_earned));
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- GRANT EXECUTE to authenticated and service_role
-- ════════════════════════════════════════════════════════════════════════════
-- Edge Functions use service_role, but we also grant to authenticated
-- for direct client SDK calls where appropriate.

GRANT EXECUTE ON FUNCTION public.award_points           TO service_role;
GRANT EXECUTE ON FUNCTION public.review_submission_atomic TO service_role;
GRANT EXECUTE ON FUNCTION public.redeem_reward_atomic    TO service_role;
GRANT EXECUTE ON FUNCTION public.daily_checkin_atomic    TO service_role;
GRANT EXECUTE ON FUNCTION public.spin_wheel_atomic       TO service_role;
GRANT EXECUTE ON FUNCTION public.award_badge_atomic      TO service_role;
GRANT EXECUTE ON FUNCTION public.check_and_award_badges  TO service_role;


-- ============================================================================
-- END OF STEP 5b — ATOMIC OPERATIONS
-- ============================================================================
