-- ============================================================================
-- GROVE GROWTH — Spin Wheel: Auto-Redeem Vouchers
-- Step 18: When a student wins a voucher from the spin wheel, automatically
--          create a PENDING redemption record (0 points deducted) and notify
--          all admins, exactly like student_redeem_reward() does.
-- ============================================================================
--
-- PROBLEM:
--   Migration 017 recorded voucher wins in spin_wheel_record and told students
--   to "go to the marketplace to redeem" — which would deduct points. This
--   defeats the purpose of winning the prize.
--
-- FIX:
--   Options 4 & 5 (vouchers) now:
--     1. Lock + decrement the reward's stock atomically
--     2. Insert a redemption row with points_spent = 0 and status = PENDING
--     3. Broadcast REWARD_REQUEST to all active admins (same notification
--        admins receive when a student buys from the marketplace)
--     4. Notify the student that the request was auto-submitted
--   No points are deducted.  The admin sees and approves/rejects the same way.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.student_spin_wheel()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user_id         UUID;
  _today           DATE := CURRENT_DATE;
  _existing        RECORD;
  _rnd             NUMERIC;
  _option          INTEGER;
  _points_won      INTEGER := 0;
  _xp_won          INTEGER := 0;
  _free_spin       BOOLEAN := false;
  _prize_label     TEXT;
  _message         TEXT;
  _reward1         RECORD;
  _reward2         RECORD;
  _spin_id         UUID;
  -- Voucher redemption tracking
  _redemption_id   UUID   := NULL;
  _student_name    TEXT;
  _won_reward_name TEXT;
BEGIN
  -- ── Resolve caller ──────────────────────────────────────────────────────
  _user_id := auth.uid();
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- ── Cooldown check ──────────────────────────────────────────────────────
  SELECT id, free_spin
  INTO _existing
  FROM spin_wheel_record
  WHERE user_id = _user_id
    AND spin_date = _today
  LIMIT 1;

  IF FOUND THEN
    IF NOT _existing.free_spin THEN
      RAISE EXCEPTION 'Already spun today. Come back tomorrow!';
    ELSE
      -- Consuming the free spin: clear the flag first
      UPDATE spin_wheel_record
      SET free_spin = false
      WHERE id = _existing.id;
    END IF;
  END IF;

  -- ── Weighted random draw ─────────────────────────────────────────────────
  -- Cumulative thresholds [0, 1):
  --   [0.00, 0.25) → option 1  (XP Bonus)       25%
  --   [0.25, 0.45) → option 2  (Points Bonus)    20%
  --   [0.45, 0.65) → option 3  (Better Luck)     20%
  --   [0.65, 0.85) → option 6  (Spin Again)      20%
  --   [0.85, 0.95) → option 4  (2nd Voucher)     10%
  --   [0.95, 1.00) → option 5  (Top Voucher)      5%

  _rnd := random();

  IF    _rnd < 0.25 THEN _option := 1;
  ELSIF _rnd < 0.45 THEN _option := 2;
  ELSIF _rnd < 0.65 THEN _option := 3;
  ELSIF _rnd < 0.85 THEN _option := 6;
  ELSIF _rnd < 0.95 THEN _option := 4;
  ELSE                    _option := 5;
  END IF;

  -- ── TESTING OVERRIDE ─────────────────────────────────────────────────────
  -- Uncomment the line below and change the number (1 to 6) to force a
  -- specific reward for testing. Re-run this file in the Supabase SQL Editor.
  --
  -- _option := 5;  -- <--- UNCOMMENT AND CHANGE NUMBER TO TEST
  --
  -- 1 = XP Bonus, 2 = Points Bonus, 3 = Better Luck, 4 = 2nd Voucher,
  -- 5 = Top Voucher, 6 = Spin Again
  -- ─────────────────────────────────────────────────────────────────────────

  -- ── Resolve prize ────────────────────────────────────────────────────────

  CASE _option

  WHEN 1 THEN
    -- XP Bonus: random 100–1000 XP (10–100 × 10)
    _xp_won      := (floor(random() * 91) + 10)::INTEGER * 10;
    _prize_label := '+' || _xp_won || ' XP Bonus!';
    _message     := 'You earned ' || _xp_won || ' XP! Keep climbing the ranks.';

    UPDATE users
    SET cached_xp = cached_xp + _xp_won
    WHERE id = _user_id;

  WHEN 2 THEN
    -- Points Bonus: random 50–500 points (10–100 × 5)
    _points_won  := (floor(random() * 91) + 10)::INTEGER * 5;
    _prize_label := '+' || _points_won || ' Bonus Points!';
    _message     := 'You earned ' || _points_won || ' spendable points!';

    PERFORM public.award_points(
      _user_id, _points_won, 'SPIN_WHEEL',
      'Spin Wheel: points bonus', NULL, 'spin_wheel'
    );

  WHEN 3 THEN
    _prize_label := 'Better Luck Next Time';
    _message     := 'No prize this time — come back tomorrow and try again!';

  WHEN 4 THEN
    -- 2nd-lowest voucher from marketplace (sorted by cost asc, row 2)
    SELECT id, name, cost_points INTO _reward2
    FROM reward
    WHERE is_active = true AND stock > 0
    ORDER BY cost_points ASC
    LIMIT 1 OFFSET 1;

    IF _reward2 IS NULL THEN
      -- Fallback if no 2nd voucher exists
      _option      := 3;
      _prize_label := 'Better Luck Next Time';
      _message     := 'No gift voucher available right now. Try again tomorrow!';
    ELSE
      -- Atomically decrement stock (race-safe: re-check stock > 0)
      UPDATE reward SET stock = stock - 1
      WHERE id = _reward2.id AND stock > 0;

      IF NOT FOUND THEN
        -- Stock ran out between the SELECT and UPDATE
        _option      := 3;
        _prize_label := 'Better Luck Next Time';
        _message     := 'That voucher just ran out — bad timing! Try again tomorrow.';
      ELSE
        -- Create PENDING redemption with 0 points (it's a prize, not a purchase)
        INSERT INTO redemption (user_id, reward_id, points_spent, status)
        VALUES (_user_id, _reward2.id, 0, 'PENDING')
        RETURNING id INTO _redemption_id;

        _won_reward_name := _reward2.name;
        _prize_label := 'Gift Voucher: ' || _reward2.name;
        _message     := 'You won "' || _reward2.name || '"! Your redemption request has been automatically sent to an admin. No points were deducted.';
      END IF;
    END IF;

  WHEN 5 THEN
    -- Lowest-cost voucher (the "top prize" with lowest weight)
    SELECT id, name, cost_points INTO _reward1
    FROM reward
    WHERE is_active = true AND stock > 0
    ORDER BY cost_points ASC
    LIMIT 1;

    IF _reward1 IS NULL THEN
      _option      := 3;
      _prize_label := 'Better Luck Next Time';
      _message     := 'No gift voucher available right now. Try again tomorrow!';
    ELSE
      UPDATE reward SET stock = stock - 1
      WHERE id = _reward1.id AND stock > 0;

      IF NOT FOUND THEN
        _option      := 3;
        _prize_label := 'Better Luck Next Time';
        _message     := 'That voucher just ran out — bad timing! Try again tomorrow.';
      ELSE
        INSERT INTO redemption (user_id, reward_id, points_spent, status)
        VALUES (_user_id, _reward1.id, 0, 'PENDING')
        RETURNING id INTO _redemption_id;

        _won_reward_name := _reward1.name;
        _prize_label := 'Gift Voucher: ' || _reward1.name;
        _message     := 'You won "' || _reward1.name || '"! Your redemption request has been automatically sent to an admin. No points were deducted.';
      END IF;
    END IF;

  WHEN 6 THEN
    _free_spin   := true;
    _prize_label := 'Spin Again!';
    _message     := 'Lucky you — spin again immediately!';

  END CASE;

  -- ── Record the spin ──────────────────────────────────────────────────────

  IF FOUND AND _existing.free_spin THEN
    -- Consuming a free spin: update the existing row
    UPDATE spin_wheel_record
    SET points_won   = _points_won,
        xp_won       = _xp_won,
        prize_label  = _prize_label,
        option_index = _option,
        free_spin    = _free_spin,
        spun_at      = now()
    WHERE id = _existing.id
    RETURNING id INTO _spin_id;
  ELSE
    INSERT INTO spin_wheel_record (
      user_id, points_won, xp_won, prize_label, option_index, free_spin, spin_date
    ) VALUES (
      _user_id, _points_won, _xp_won, _prize_label, _option, _free_spin, _today
    )
    RETURNING id INTO _spin_id;
  END IF;

  -- ── Notify student of spin result ─────────────────────────────────────────
  -- FIX (017): reference_type = 'spin' (allowed by chk_notification_ref_type)
  INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
  VALUES (
    _user_id,
    'POINTS_AWARDED',
    'Spin Result: ' || _prize_label,
    _message,
    _spin_id,
    'spin'
  );

  -- ── Notify admins about voucher win ───────────────────────────────────────
  -- Only triggered for options 4 & 5 when a redemption was successfully created.
  -- This is identical to the admin notification from student_redeem_reward(),
  -- so admins see it in the same redemption queue, approve/reject the same way.
  IF _redemption_id IS NOT NULL THEN
    SELECT full_name INTO _student_name FROM users WHERE id = _user_id;

    INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
    SELECT
      u.id,
      'REWARD_REQUEST'::notification_type,
      'Spin Wheel Voucher Won',
      COALESCE(_student_name, 'A student')
        || ' won "'
        || COALESCE(_won_reward_name, 'a reward')
        || '" from the Spin Wheel (0 points — auto-redeemed)',
      _redemption_id,
      'redemption'
    FROM users u
    WHERE u.role = 'ADMIN' AND u.is_active = true;
  END IF;

  -- ── Return result ────────────────────────────────────────────────────────
  RETURN jsonb_build_object(
    'prize_label',    _prize_label,
    'points_won',     _points_won,
    'xp_won',         _xp_won,
    'option_index',   _option,
    'free_spin',      _free_spin,
    'message',        _message,
    'redemption_id',  _redemption_id   -- null for non-voucher prizes
  );
END;
$$;

-- Re-grant execute permission
GRANT EXECUTE ON FUNCTION public.student_spin_wheel() TO authenticated;

-- ============================================================================
-- END OF STEP 18 — SPIN WHEEL AUTO-VOUCHER REDEMPTION
-- ============================================================================
-- APPLY: Run this entire file in the Supabase SQL Editor.
-- No table structure changes needed — uses existing redemption table.
-- After applying, winning a voucher will:
--   1. Create a PENDING redemption (0 pts deducted) visible in admin panel
--   2. Notify all admins with REWARD_REQUEST (same as marketplace purchase)
--   3. Tell the student their request is confirmed, no points taken
-- ============================================================================
