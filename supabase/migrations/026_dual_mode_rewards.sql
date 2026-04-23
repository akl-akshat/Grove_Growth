-- ============================================================================
-- GROVE GROWTH — Dual-Mode Reward Handling System
-- Step 26: Coupon-based (instant) vs Manual fulfillment (admin-reviewed) rewards
-- ============================================================================
-- Run this AFTER migrations 001–025.
-- ============================================================================

-- ── 1. fulfillment_type enum ─────────────────────────────────────────────────

DO $$ BEGIN
  CREATE TYPE reward_fulfillment_type AS ENUM ('COUPON', 'MANUAL');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ── 2. Add fulfillment_type to reward table ───────────────────────────────────

ALTER TABLE reward
  ADD COLUMN IF NOT EXISTS fulfillment_type reward_fulfillment_type NOT NULL DEFAULT 'MANUAL';

-- Auto-set categories that are inherently digital/coupon-based
UPDATE reward
SET fulfillment_type = 'COUPON'
WHERE category IN ('Vouchers', 'Subscriptions', 'Gaming')
  AND fulfillment_type = 'MANUAL';

-- ── 3. reward_coupon table — stores the actual codes admins upload ────────────

CREATE TABLE IF NOT EXISTS reward_coupon (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reward_id  UUID NOT NULL REFERENCES reward(id) ON DELETE CASCADE,
  code       TEXT NOT NULL,
  is_used    BOOLEAN NOT NULL DEFAULT false,
  used_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- One code string per reward (prevents accidental duplicates in same batch)
  CONSTRAINT uq_reward_coupon UNIQUE (reward_id, code)
);

CREATE INDEX IF NOT EXISTS idx_coupon_reward    ON reward_coupon (reward_id);
CREATE INDEX IF NOT EXISTS idx_coupon_unused    ON reward_coupon (reward_id, is_used) WHERE is_used = false;
CREATE INDEX IF NOT EXISTS idx_coupon_used_by   ON reward_coupon (used_by);

-- ── 4. Extend redemption table with delivery / coupon / rejection fields ──────

ALTER TABLE redemption
  ADD COLUMN IF NOT EXISTS coupon_code        TEXT,
  ADD COLUMN IF NOT EXISTS rejection_reason   TEXT,
  ADD COLUMN IF NOT EXISTS expected_delivery  DATE,
  ADD COLUMN IF NOT EXISTS admin_notes        TEXT,
  ADD COLUMN IF NOT EXISTS processed_by       UUID REFERENCES users(id) ON DELETE SET NULL;

-- ── 5. Extend notification_type enum ─────────────────────────────────────────

ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'REWARD_APPROVED';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'REWARD_REJECTED';

-- ── 6. RLS for reward_coupon ──────────────────────────────────────────────────
-- Admins: full access.  Students: read only their own used coupon (via used_by).

ALTER TABLE reward_coupon ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admins_all_coupons"      ON reward_coupon;
DROP POLICY IF EXISTS "students_read_own_coupon" ON reward_coupon;

CREATE POLICY "admins_all_coupons" ON reward_coupon
  FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'ADMIN')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'ADMIN')
  );

CREATE POLICY "students_read_own_coupon" ON reward_coupon
  FOR SELECT
  TO authenticated
  USING (used_by = auth.uid());

-- ── 7. admin_upload_coupons ───────────────────────────────────────────────────
-- Admin uploads an array of coupon codes for a given COUPON-type reward.
-- Returns { inserted: N, skipped_duplicates: M }

CREATE OR REPLACE FUNCTION public.admin_upload_coupons(
  p_reward_id UUID,
  p_codes     TEXT[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _admin_id        UUID;
  _fulfillment     reward_fulfillment_type;
  _inserted        INTEGER := 0;
  _skipped         INTEGER := 0;
  _code            TEXT;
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
    RAISE EXCEPTION 'This reward is not coupon-type. Change fulfillment_type to COUPON first.';
  END IF;

  FOREACH _code IN ARRAY p_codes LOOP
    _code := trim(_code);
    IF _code = '' THEN CONTINUE; END IF;

    BEGIN
      INSERT INTO reward_coupon (reward_id, code)
      VALUES (p_reward_id, _code);
      _inserted := _inserted + 1;

      -- Increment stock to match the available codes
      UPDATE reward SET stock = stock + 1 WHERE id = p_reward_id;
    EXCEPTION WHEN unique_violation THEN
      _skipped := _skipped + 1;
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'inserted',           _inserted,
    'skipped_duplicates', _skipped
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_upload_coupons(UUID, TEXT[]) TO authenticated;

-- ── 8. get_coupon_stats ───────────────────────────────────────────────────────
-- Returns total / used / available counts for a reward's coupons. Admin-only.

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
BEGIN
  _admin_id := auth.uid();
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = _admin_id AND role = 'ADMIN') THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  SELECT
    COUNT(*)                                      INTO _total
  FROM reward_coupon WHERE reward_id = p_reward_id;

  SELECT
    COUNT(*) FILTER (WHERE is_used = true)        INTO _used
  FROM reward_coupon WHERE reward_id = p_reward_id;

  RETURN jsonb_build_object(
    'total',     _total,
    'used',      _used,
    'available', _total - _used
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_coupon_stats(UUID) TO authenticated;

-- ── 9. student_redeem_reward (REPLACEMENT) ────────────────────────────────────
-- Routes redemption based on fulfillment_type:
--   COUPON → atomically assign code → status FULFILLED immediately → notify student
--   MANUAL → create PENDING → notify all admins (existing behaviour)

CREATE OR REPLACE FUNCTION public.student_redeem_reward(p_reward_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user_id         UUID;
  _reward          RECORD;
  _redemption_id   UUID;
  _coupon_code     TEXT := NULL;
  _student_name    TEXT;
  _points_spent    INTEGER;
  _remaining       INTEGER;
  _coupon_row      RECORD;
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
  _points_spent  := _reward.cost_points;
  _remaining     := (SELECT cached_points FROM users WHERE id = _user_id);

  -- 5. Log the points transaction
  INSERT INTO points_transaction (user_id, amount, type, description, reference_id, reference_type)
  VALUES (_user_id, -_reward.cost_points, 'REWARD_REDEMPTION',
          'Redeemed: ' || _reward.name, p_reward_id, 'reward');

  -- 6. Decrement stock
  UPDATE reward SET stock = stock - 1 WHERE id = p_reward_id;

  -- ── COUPON PATH ──────────────────────────────────────────────────────────
  IF _reward.fulfillment_type = 'COUPON' THEN

    -- Find and lock one unused coupon code
    SELECT id, code INTO _coupon_row
    FROM reward_coupon
    WHERE reward_id = p_reward_id AND is_used = false
    ORDER BY created_at ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

    IF NOT FOUND THEN
      -- No code available — treat as MANUAL (failsafe)
      RAISE EXCEPTION 'No coupon codes available for this reward. Please contact an admin.';
    END IF;

    -- Mark the coupon as used
    UPDATE reward_coupon
    SET is_used  = true,
        used_by  = _user_id,
        used_at  = now()
    WHERE id = _coupon_row.id;

    _coupon_code := _coupon_row.code;

    -- Insert FULFILLED redemption immediately (no admin step needed)
    INSERT INTO redemption (user_id, reward_id, points_spent, status, coupon_code, fulfilled_at)
    VALUES (_user_id, p_reward_id, _points_spent, 'FULFILLED', _coupon_code, now())
    RETURNING id INTO _redemption_id;

    -- Notify the student with their code
    INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
    VALUES (
      _user_id,
      'REWARD_APPROVED',
      'Your coupon code is ready! 🎉',
      'You redeemed "' || _reward.name || '". Your code: ' || _coupon_code ||
      '. Use it now before it expires!',
      _redemption_id,
      'redemption'
    );

    RETURN jsonb_build_object(
      'redemption_id',    _redemption_id,
      'points_spent',     _points_spent,
      'remaining_points', _remaining,
      'fulfillment_type', 'COUPON',
      'coupon_code',      _coupon_code,
      'message',          'Your coupon code: ' || _coupon_code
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
      'redemption_id',    _redemption_id,
      'points_spent',     _points_spent,
      'remaining_points', _remaining,
      'fulfillment_type', 'MANUAL',
      'coupon_code',      NULL,
      'message',          'Reward redeemed successfully. Pending admin approval.'
    );

  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.student_redeem_reward(UUID) TO authenticated;

-- ── 10. process_redemption (REPLACEMENT) ─────────────────────────────────────
-- Updated to handle delivery details (APPROVE) and rejection reason (REJECT).
-- Also collapses admin REWARD_REQUEST notifications as read.

CREATE OR REPLACE FUNCTION public.process_redemption(
  p_redemption_id    UUID,
  p_action           TEXT,            -- 'APPROVE' | 'REJECT'
  p_delivery_date    DATE   DEFAULT NULL,
  p_admin_notes      TEXT   DEFAULT NULL,
  p_rejection_reason TEXT   DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _admin_id        UUID;
  _redemption      RECORD;
  _reward          RECORD;
  _refunded        INTEGER := 0;
  _notif_title     TEXT;
  _notif_message   TEXT;
  _notif_type      notification_type;
BEGIN
  _admin_id := auth.uid();

  IF NOT EXISTS (SELECT 1 FROM users WHERE id = _admin_id AND role = 'ADMIN') THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  IF p_action NOT IN ('APPROVE', 'REJECT') THEN
    RAISE EXCEPTION 'Invalid action "%" — must be APPROVE or REJECT', p_action;
  END IF;

  -- Lock the redemption row
  SELECT id, user_id, reward_id, points_spent, status, coupon_code
  INTO _redemption
  FROM redemption
  WHERE id = p_redemption_id
  FOR UPDATE;

  IF _redemption IS NULL THEN
    RAISE EXCEPTION 'Redemption not found';
  END IF;

  IF _redemption.status != 'PENDING' THEN
    RAISE EXCEPTION 'Redemption already processed (status: %)', _redemption.status;
  END IF;

  SELECT id, name, fulfillment_type INTO _reward FROM reward WHERE id = _redemption.reward_id;

  -- ── APPROVE ──────────────────────────────────────────────────────────────
  IF p_action = 'APPROVE' THEN

    -- Require delivery date for MANUAL rewards in admin approval
    IF _reward.fulfillment_type = 'MANUAL' AND p_delivery_date IS NULL THEN
      RAISE EXCEPTION 'Delivery date is required when approving a manual reward';
    END IF;

    UPDATE redemption
    SET
      status            = 'FULFILLED',
      fulfilled_at      = now(),
      expected_delivery = p_delivery_date,
      admin_notes       = p_admin_notes,
      processed_by      = _admin_id
    WHERE id = p_redemption_id;

    _notif_type    := 'REWARD_APPROVED';
    _notif_title   := 'Reward Request Approved! 🎉';
    IF p_delivery_date IS NOT NULL THEN
      _notif_message := 'Your request for "' || COALESCE(_reward.name, 'a reward') ||
                        '" has been approved! Expected delivery: ' ||
                        to_char(p_delivery_date, 'DD Mon YYYY') ||
                        CASE WHEN p_admin_notes IS NOT NULL
                             THEN '. Note: ' || p_admin_notes
                             ELSE '' END || '.';
    ELSE
      _notif_message := 'Your request for "' || COALESCE(_reward.name, 'a reward') ||
                        '" has been approved and will be fulfilled soon.' ||
                        CASE WHEN p_admin_notes IS NOT NULL
                             THEN ' Note: ' || p_admin_notes
                             ELSE '' END;
    END IF;

  -- ── REJECT ───────────────────────────────────────────────────────────────
  ELSIF p_action = 'REJECT' THEN

    IF p_rejection_reason IS NULL OR trim(p_rejection_reason) = '' THEN
      RAISE EXCEPTION 'A rejection reason is required';
    END IF;

    UPDATE redemption
    SET
      status           = 'CANCELLED',
      fulfilled_at     = now(),
      rejection_reason = p_rejection_reason,
      processed_by     = _admin_id
    WHERE id = p_redemption_id;

    -- Refund points
    PERFORM public.award_points(
      _redemption.user_id,
      _redemption.points_spent,
      'ADMIN_ADJUSTMENT',
      'Refund: "' || COALESCE(_reward.name, 'reward') || '" request was rejected',
      p_redemption_id,
      'redemption'
    );
    _refunded := _redemption.points_spent;

    -- Restore stock
    UPDATE reward SET stock = stock + 1 WHERE id = _redemption.reward_id;

    _notif_type    := 'REWARD_REJECTED';
    _notif_title   := 'Reward Request Rejected';
    _notif_message := 'Your request for "' || COALESCE(_reward.name, 'a reward') ||
                      '" was rejected. Reason: ' || p_rejection_reason ||
                      '. ' || _redemption.points_spent || ' points have been refunded.';

  END IF;

  -- Notify the student
  INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
  VALUES (
    _redemption.user_id,
    _notif_type,
    _notif_title,
    _notif_message,
    p_redemption_id,
    'redemption'
  );

  -- Mark all admin REWARD_REQUEST notifications for this redemption as read
  UPDATE notification
  SET is_read = true
  WHERE reference_id   = p_redemption_id
    AND reference_type = 'redemption'
    AND type           = 'REWARD_REQUEST';

  RETURN jsonb_build_object(
    'success',          true,
    'action',           p_action,
    'redemption_id',    p_redemption_id,
    'refunded_points',  _refunded,
    'fulfillment_type', COALESCE(_reward.fulfillment_type::TEXT, 'MANUAL')
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.process_redemption(UUID, TEXT, DATE, TEXT, TEXT) TO authenticated;

-- Keep backward-compatible 2-arg signature pointing to the new function
CREATE OR REPLACE FUNCTION public.process_redemption(
  p_redemption_id UUID,
  p_action        TEXT
)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.process_redemption(p_redemption_id, p_action, NULL, NULL, NULL);
$$;

GRANT EXECUTE ON FUNCTION public.process_redemption(UUID, TEXT) TO authenticated;

-- ============================================================================
-- END OF STEP 26 — DUAL-MODE REWARD HANDLING SYSTEM
-- ============================================================================
-- APPLY: Run this entire file in the Supabase SQL Editor.
-- WHAT CHANGED:
--   • reward.fulfillment_type column (COUPON | MANUAL, default MANUAL)
--   • reward_coupon table (code pool per reward)
--   • redemption: coupon_code, rejection_reason, expected_delivery, admin_notes
--   • student_redeem_reward(): routes COUPON vs MANUAL automatically
--   • process_redemption(): requires delivery_date (approve) / reason (reject)
--   • admin_upload_coupons(): bulk code upload
--   • get_coupon_stats(): per-reward code inventory stats
-- ============================================================================
