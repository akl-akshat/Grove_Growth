-- ============================================================================
-- GROVE GROWTH — Coupon Expiry System
-- Step 27: Per-coupon expiry dates for digital (COUPON) rewards
-- ============================================================================
-- Run this AFTER migration 026_dual_mode_rewards.sql.
-- ============================================================================
-- DESIGN:
--   • reward_coupon.expires_at  — expiry date set by admin per-code or per-batch
--   • redemption.coupon_expires_at — copied at redemption time so student always
--     sees it even after it would have been removed from the coupon pool
--   • student_redeem_reward() updated to:
--       - skip expired codes (expires_at < CURRENT_DATE)
--       - copy expires_at → redemption.coupon_expires_at
--       - return coupon_expires_at in the result payload
--   • admin_upload_coupons() updated to accept p_expires_at (required)
--   • admin_set_all_coupon_expiry() — set/reset expiry for all codes of a reward
--   • get_coupon_stats() extended to include expired count
-- ============================================================================


-- ── 1. Add expires_at to reward_coupon ───────────────────────────────────────

ALTER TABLE reward_coupon
  ADD COLUMN IF NOT EXISTS expires_at DATE;

COMMENT ON COLUMN reward_coupon.expires_at IS
  'Date after which this coupon code is no longer valid. NULL = never expires (legacy codes).';


-- ── 2. Add coupon_expires_at to redemption ───────────────────────────────────
-- Snapshot copied from reward_coupon.expires_at at redemption time.
-- Lets students see the expiry even after the coupon row is updated/deleted.

ALTER TABLE redemption
  ADD COLUMN IF NOT EXISTS coupon_expires_at DATE;

COMMENT ON COLUMN redemption.coupon_expires_at IS
  'Expiry date of the coupon code assigned to this redemption. Copied from reward_coupon.expires_at.';


-- ── 3. admin_upload_coupons (REPLACEMENT) ────────────────────────────────────
-- Now requires p_expires_at for COUPON-type rewards.
-- Old signature (2-arg) is removed — all callers must pass expiry.

DROP FUNCTION IF EXISTS public.admin_upload_coupons(UUID, TEXT[]);

CREATE OR REPLACE FUNCTION public.admin_upload_coupons(
  p_reward_id UUID,
  p_codes     TEXT[],
  p_expires_at DATE           -- mandatory for COUPON type rewards
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _admin_id    UUID;
  _fulfillment reward_fulfillment_type;
  _inserted    INTEGER := 0;
  _skipped     INTEGER := 0;
  _code        TEXT;
BEGIN
  _admin_id := auth.uid();

  IF NOT EXISTS (SELECT 1 FROM users WHERE id = _admin_id AND role = 'ADMIN') THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  SELECT fulfillment_type INTO _fulfillment FROM reward WHERE id = p_reward_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reward not found';
  END IF;

  IF _fulfillment != 'COUPON' THEN
    RAISE EXCEPTION 'This reward is not coupon-type.';
  END IF;

  IF p_expires_at IS NULL THEN
    RAISE EXCEPTION 'Expiry date is required for coupon codes';
  END IF;

  IF p_expires_at < CURRENT_DATE THEN
    RAISE EXCEPTION 'Expiry date cannot be in the past';
  END IF;

  FOREACH _code IN ARRAY p_codes LOOP
    _code := trim(_code);
    IF _code = '' THEN CONTINUE; END IF;

    BEGIN
      INSERT INTO reward_coupon (reward_id, code, expires_at)
      VALUES (p_reward_id, _code, p_expires_at);
      _inserted := _inserted + 1;

      -- Increment stock to match the available non-expired codes
      UPDATE reward SET stock = stock + 1 WHERE id = p_reward_id;

    EXCEPTION WHEN unique_violation THEN
      _skipped := _skipped + 1;
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'inserted',           _inserted,
    'skipped_duplicates', _skipped,
    'expires_at',         p_expires_at::TEXT
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_upload_coupons(UUID, TEXT[], DATE) TO authenticated;


-- ── 4. admin_set_all_coupon_expiry ────────────────────────────────────────────
-- Bulk-update the expiry date for ALL unused codes of a reward.
-- Useful when admin wants to change/set a global expiry after initial upload.
-- Returns how many codes were updated.

CREATE OR REPLACE FUNCTION public.admin_set_all_coupon_expiry(
  p_reward_id  UUID,
  p_expires_at DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _admin_id UUID;
  _updated  INTEGER;
BEGIN
  _admin_id := auth.uid();

  IF NOT EXISTS (SELECT 1 FROM users WHERE id = _admin_id AND role = 'ADMIN') THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  IF p_expires_at IS NULL THEN
    RAISE EXCEPTION 'Expiry date is required';
  END IF;

  IF p_expires_at < CURRENT_DATE THEN
    RAISE EXCEPTION 'Expiry date cannot be in the past';
  END IF;

  UPDATE reward_coupon
  SET expires_at = p_expires_at
  WHERE reward_id = p_reward_id
    AND is_used = false;   -- only update unused codes

  GET DIAGNOSTICS _updated = ROW_COUNT;

  RETURN jsonb_build_object(
    'updated',     _updated,
    'expires_at',  p_expires_at::TEXT
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_all_coupon_expiry(UUID, DATE) TO authenticated;


-- ── 5. get_coupon_stats (REPLACEMENT) ────────────────────────────────────────
-- Extended to include expired count.

CREATE OR REPLACE FUNCTION public.get_coupon_stats(p_reward_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _admin_id UUID;
  _total    INTEGER;
  _used     INTEGER;
  _expired  INTEGER;
BEGIN
  _admin_id := auth.uid();
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = _admin_id AND role = 'ADMIN') THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  SELECT COUNT(*) INTO _total
  FROM reward_coupon WHERE reward_id = p_reward_id;

  SELECT COUNT(*) INTO _used
  FROM reward_coupon WHERE reward_id = p_reward_id AND is_used = true;

  SELECT COUNT(*) INTO _expired
  FROM reward_coupon
  WHERE reward_id = p_reward_id
    AND is_used = false
    AND expires_at IS NOT NULL
    AND expires_at < CURRENT_DATE;

  RETURN jsonb_build_object(
    'total',     _total,
    'used',      _used,
    'expired',   _expired,
    'available', _total - _used - _expired
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_coupon_stats(UUID) TO authenticated;


-- ── 6. student_redeem_reward (REPLACEMENT) ────────────────────────────────────
-- Updated to:
--   • Skip expired coupons (expires_at < CURRENT_DATE)
--   • Copy expires_at → redemption.coupon_expires_at
--   • Return coupon_expires_at in the JSON payload

CREATE OR REPLACE FUNCTION public.student_redeem_reward(p_reward_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user_id          UUID;
  _reward           RECORD;
  _redemption_id    UUID;
  _coupon_code      TEXT := NULL;
  _coupon_expires   DATE := NULL;
  _student_name     TEXT;
  _points_spent     INTEGER;
  _remaining        INTEGER;
  _coupon_row       RECORD;
  _expiry_msg       TEXT;
BEGIN
  -- 1. Resolve authenticated user
  _user_id := auth.uid();
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: must be logged in';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM users WHERE id = _user_id AND role = 'STUDENT') THEN
    RAISE EXCEPTION 'Only students can redeem rewards';
  END IF;

  -- 2. Lock the reward row
  SELECT id, name, cost_points, stock, is_active, fulfillment_type
  INTO _reward
  FROM reward
  WHERE id = p_reward_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reward not found';
  END IF;

  IF NOT _reward.is_active THEN
    RAISE EXCEPTION 'This reward is no longer available';
  END IF;

  IF _reward.stock <= 0 THEN
    RAISE EXCEPTION 'This reward is out of stock';
  END IF;

  -- 3. Check student has enough points
  SELECT cached_points INTO _points_spent FROM users WHERE id = _user_id FOR UPDATE;
  IF _points_spent < _reward.cost_points THEN
    RAISE EXCEPTION 'Insufficient points: need %, have %', _reward.cost_points, _points_spent;
  END IF;

  -- 4. Deduct points
  UPDATE users SET cached_points = cached_points - _reward.cost_points WHERE id = _user_id;
  _points_spent := _reward.cost_points;
  _remaining    := (SELECT cached_points FROM users WHERE id = _user_id);

  -- 5. Log the points transaction
  INSERT INTO points_transaction (user_id, amount, type, description, reference_id, reference_type)
  VALUES (_user_id, -_reward.cost_points, 'REWARD_REDEMPTION',
          'Redeemed: ' || _reward.name, p_reward_id, 'reward');

  -- 6. Decrement stock
  UPDATE reward SET stock = stock - 1 WHERE id = p_reward_id;

  -- ── COUPON PATH ──────────────────────────────────────────────────────────
  IF _reward.fulfillment_type = 'COUPON' THEN

    -- Find and lock one unused, non-expired coupon code
    SELECT id, code, expires_at INTO _coupon_row
    FROM reward_coupon
    WHERE reward_id = p_reward_id
      AND is_used = false
      AND (expires_at IS NULL OR expires_at >= CURRENT_DATE)   -- ← skip expired
    ORDER BY created_at ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

    IF NOT FOUND THEN
      -- Roll back stock decrement and point deduction
      UPDATE reward SET stock = stock + 1 WHERE id = p_reward_id;
      UPDATE users SET cached_points = cached_points + _reward.cost_points WHERE id = _user_id;
      RAISE EXCEPTION 'No valid coupon codes available. All codes may have expired. Please contact an admin.';
    END IF;

    -- Mark the coupon as used
    UPDATE reward_coupon
    SET is_used  = true,
        used_by  = _user_id,
        used_at  = now()
    WHERE id = _coupon_row.id;

    _coupon_code    := _coupon_row.code;
    _coupon_expires := _coupon_row.expires_at;

    -- Build the expiry message segment
    IF _coupon_expires IS NOT NULL THEN
      _expiry_msg := ' Valid until: ' || to_char(_coupon_expires, 'DD Mon YYYY') || '.';
    ELSE
      _expiry_msg := '';
    END IF;

    -- Insert FULFILLED redemption immediately with expiry snapshot
    INSERT INTO redemption (
      user_id, reward_id, points_spent, status,
      coupon_code, coupon_expires_at, fulfilled_at
    )
    VALUES (
      _user_id, p_reward_id, _points_spent, 'FULFILLED',
      _coupon_code, _coupon_expires, now()
    )
    RETURNING id INTO _redemption_id;

    -- Notify the student with their code and expiry
    INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
    VALUES (
      _user_id,
      'REWARD_APPROVED',
      'Your coupon code is ready! 🎉',
      'You redeemed "' || _reward.name || '". Your code: ' || _coupon_code || '.' ||
      _expiry_msg || ' Keep it safe!',
      _redemption_id,
      'redemption'
    );

    RETURN jsonb_build_object(
      'redemption_id',     _redemption_id,
      'points_spent',      _points_spent,
      'remaining_points',  _remaining,
      'fulfillment_type',  'COUPON',
      'coupon_code',       _coupon_code,
      'coupon_expires_at', COALESCE(_coupon_expires::TEXT, NULL),
      'message',           'Your coupon code: ' || _coupon_code ||
                           CASE WHEN _coupon_expires IS NOT NULL
                                THEN '. Expires: ' || to_char(_coupon_expires, 'DD Mon YYYY')
                                ELSE '' END
    );

  -- ── MANUAL PATH ──────────────────────────────────────────────────────────
  ELSE

    -- Insert PENDING redemption (admin must approve)
    INSERT INTO redemption (user_id, reward_id, points_spent, status)
    VALUES (_user_id, p_reward_id, _points_spent, 'PENDING')
    RETURNING id INTO _redemption_id;

    -- Notify student that request is pending
    INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
    VALUES (
      _user_id,
      'REWARD_REDEEMED',
      'Reward Request Submitted',
      'Your request for "' || _reward.name || '" is pending admin review. ' ||
      _points_spent || ' points have been deducted.',
      _redemption_id,
      'redemption'
    );

    -- Broadcast to all active admins
    SELECT full_name INTO _student_name FROM users WHERE id = _user_id;
    INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
    SELECT
      u.id,
      'REWARD_REQUEST'::notification_type,
      'New Reward Redemption Request',
      COALESCE(_student_name, 'A student') || ' requested "' || _reward.name || '"',
      _redemption_id,
      'redemption'
    FROM users u
    WHERE u.role = 'ADMIN' AND u.is_active = true;

    RETURN jsonb_build_object(
      'redemption_id',     _redemption_id,
      'points_spent',      _points_spent,
      'remaining_points',  _remaining,
      'fulfillment_type',  'MANUAL',
      'coupon_code',       NULL,
      'coupon_expires_at', NULL,
      'message',           'Reward redeemed successfully. Pending admin approval.'
    );

  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.student_redeem_reward(UUID) TO authenticated;


-- ── 7. Fix stock count for existing rewards (expired codes reduce real stock) ─
-- This is safe to run multiple times (idempotent via CASE logic).
-- Recalculates stock = non-used, non-expired codes count for all COUPON rewards.
UPDATE reward
SET stock = (
  SELECT COUNT(*)
  FROM reward_coupon rc
  WHERE rc.reward_id = reward.id
    AND rc.is_used = false
    AND (rc.expires_at IS NULL OR rc.expires_at >= CURRENT_DATE)
)
WHERE fulfillment_type = 'COUPON';


-- ============================================================================
-- END OF STEP 27 — COUPON EXPIRY SYSTEM
-- ============================================================================
-- Run this in Supabase SQL Editor AFTER 026_dual_mode_rewards.sql.
-- WHAT CHANGED:
--   • reward_coupon.expires_at DATE column (nullable, per-code expiry)
--   • redemption.coupon_expires_at DATE column (snapshot at redemption time)
--   • admin_upload_coupons() now requires p_expires_at (mandatory)
--   • admin_set_all_coupon_expiry() — bulk update expiry for all unused codes
--   • get_coupon_stats() now returns expired count in addition to total/used/available
--   • student_redeem_reward() skips expired codes, copies expiry to redemption,
--     returns coupon_expires_at in payload
-- ============================================================================
