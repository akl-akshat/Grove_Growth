-- ============================================================================
-- GROVE GROWTH — Redemption Admin Flow
-- Step 9: Admin notifications for reward redemptions + process_redemption RPC
-- ============================================================================
-- Run this AFTER migrations 001–008.
-- Prerequisites: notification_type enum must already exist (from 001_schema.sql)
-- ============================================================================


-- ── 1. Extend notification_type enum ────────────────────────────────────────
-- Adds 'REWARD_REQUEST' type (for admin notifications when student redeems).
-- 'IF NOT EXISTS' is safe to re-run.

ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'REWARD_REQUEST';


-- ── 2. process_redemption ───────────────────────────────────────────────────
-- Atomically approve or reject a pending redemption.
-- Called by admin from the frontend via supabase.rpc().
--
-- APPROVE: status → FULFILLED, student notified
-- REJECT:  status → CANCELLED, points refunded + stock restored + student notified
-- POST:    all admin REWARD_REQUEST notifications for this redemption marked as read

CREATE OR REPLACE FUNCTION public.process_redemption(
  p_redemption_id UUID,
  p_action        TEXT    -- 'APPROVE' or 'REJECT'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _admin_id     UUID;
  _redemption   RECORD;
  _reward_name  TEXT;
  _refunded     INTEGER := 0;
BEGIN
  -- Resolve caller identity from JWT
  _admin_id := auth.uid();

  -- Only admins may process redemptions
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = _admin_id AND role = 'ADMIN') THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  -- Validate action string
  IF p_action NOT IN ('APPROVE', 'REJECT') THEN
    RAISE EXCEPTION 'Invalid action "%" — must be APPROVE or REJECT', p_action;
  END IF;

  -- Lock redemption row to prevent concurrent double-processing
  SELECT id, user_id, reward_id, points_spent, status
  INTO _redemption
  FROM redemption
  WHERE id = p_redemption_id
  FOR UPDATE;

  IF _redemption IS NULL THEN
    RAISE EXCEPTION 'Redemption not found';
  END IF;

  IF _redemption.status != 'PENDING' THEN
    RAISE EXCEPTION 'Redemption already processed (current status: %)', _redemption.status;
  END IF;

  -- Fetch reward name for notification messages
  SELECT name INTO _reward_name FROM reward WHERE id = _redemption.reward_id;

  -- ── APPROVE ─────────────────────────────────────────────────────────────
  IF p_action = 'APPROVE' THEN

    UPDATE redemption
    SET status = 'FULFILLED', fulfilled_at = now()
    WHERE id = p_redemption_id;

    -- Notify student of approval
    INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
    VALUES (
      _redemption.user_id,
      'REWARD_REDEEMED',
      'Reward Request Approved! 🎉',
      'Your request for "' || COALESCE(_reward_name, 'a reward') || '" has been approved and will be delivered to you soon.',
      p_redemption_id,
      'redemption'
    );

  -- ── REJECT ──────────────────────────────────────────────────────────────
  ELSIF p_action = 'REJECT' THEN

    UPDATE redemption
    SET status = 'CANCELLED', fulfilled_at = now()
    WHERE id = p_redemption_id;

    -- Refund points to student (positive amount = credit back)
    PERFORM public.award_points(
      _redemption.user_id,
      _redemption.points_spent,
      'ADMIN_ADJUSTMENT',
      'Refund: "' || COALESCE(_reward_name, 'reward') || '" request was rejected',
      p_redemption_id,
      'redemption'
    );
    _refunded := _redemption.points_spent;

    -- Restore stock (undo decrement from redeem_reward_atomic)
    UPDATE reward SET stock = stock + 1 WHERE id = _redemption.reward_id;

    -- Notify student of rejection + refund
    INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
    VALUES (
      _redemption.user_id,
      'REWARD_REDEEMED',
      'Reward Request Rejected',
      'Your request for "' || COALESCE(_reward_name, 'a reward') || '" was rejected. ' ||
      _redemption.points_spent || ' points have been refunded to your account.',
      p_redemption_id,
      'redemption'
    );

  END IF;

  -- Mark all REWARD_REQUEST notifications for this redemption as read
  -- so all admins see it as resolved automatically.
  UPDATE notification
  SET is_read = true
  WHERE reference_id = p_redemption_id
    AND reference_type = 'redemption'
    AND type = 'REWARD_REQUEST';

  RETURN jsonb_build_object(
    'success',         true,
    'action',          p_action,
    'redemption_id',   p_redemption_id,
    'refunded_points', _refunded
  );
END;
$$;


-- ── 3. Grants ──────────────────────────────────────────────────────────────
-- Authenticated users can call process_redemption.
-- The function enforces admin-only internally.
GRANT EXECUTE ON FUNCTION public.process_redemption(UUID, TEXT) TO authenticated;


-- ============================================================================
-- END OF STEP 9
-- ============================================================================
--
-- FRONTEND INTEGRATION:
--   // Process a redemption (admin only, enforced in DB)
--   const { data, error } = await supabase.rpc('process_redemption', {
--     p_redemption_id: 'uuid-here',
--     p_action: 'APPROVE'   // or 'REJECT'
--   });
--
-- AFTER APPLYING:
--   1. Update redeem-reward edge function to send admin notifications
--   2. Admin notifications page can now use type = 'REWARD_REQUEST' filter
-- ============================================================================
