-- ============================================================================
-- GROVE GROWTH — Spin Wheel Notification Fix
-- Step 17: Fix reference_type in student_spin_wheel() notification insert
-- ============================================================================
--
-- PROBLEM:
--   migration 016 inserts reference_type = 'spin_wheel' into the notification
--   table. The existing CHECK constraint (chk_notification_ref_type, added in
--   migration 007) only allows:
--     'submission','badge','campaign','task','reward','redemption',
--     'checkin','spin','post','user'
--   'spin_wheel' is NOT in this list → constraint violation on every spin.
--
-- FIX:
--   Recreate student_spin_wheel() with reference_type = 'spin' (which IS
--   in the allowed list). No schema changes needed.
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
      -- Consuming the free spin: clear the flag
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
  -- Uncomment the line below and change the number (1 to 6) to force a specific
  -- reward for testing. Run this SQL in Supabase Editor to apply the change.
  -- 
  -- _option := 4;  -- <--- UNCOMMENT THIS LINE AND CHANGE THE NUMBER
  -- 
  -- 1 = XP Bonus, 2 = Points Bonus, 3 = Better Luck, 4 = 2nd Voucher,
  -- 5 = Top Voucher, 6 = Spin Again
  -- ─────────────────────────────────────────────────────────────────────────

  -- ── Resolve prize ────────────────────────────────────────────────────────

  CASE _option

  WHEN 1 THEN
    _xp_won      := (floor(random() * 91) + 10)::INTEGER * 10;
    _prize_label := '+' || _xp_won || ' XP Bonus!';
    _message     := 'You earned ' || _xp_won || ' XP! Keep climbing the ranks.';

    UPDATE users
    SET cached_xp = cached_xp + _xp_won
    WHERE id = _user_id;

  WHEN 2 THEN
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
    SELECT id, name, cost_points INTO _reward2
    FROM reward WHERE is_active = true AND stock > 0
    ORDER BY cost_points ASC LIMIT 1 OFFSET 1;

    IF _reward2 IS NULL THEN
      _prize_label := 'Better Luck Next Time';
      _message     := 'No second voucher available right now. Try again tomorrow!';
    ELSE
      _prize_label := 'Gift Voucher: ' || _reward2.name;
      _message     := 'You won a gift voucher: ' || _reward2.name || '! Head to the Marketplace to redeem it.';
    END IF;

  WHEN 5 THEN
    SELECT id, name, cost_points INTO _reward1
    FROM reward WHERE is_active = true AND stock > 0
    ORDER BY cost_points ASC LIMIT 1;

    IF _reward1 IS NULL THEN
      _prize_label := 'Better Luck Next Time';
      _message     := 'No voucher available right now. Try again tomorrow!';
    ELSE
      _prize_label := 'Gift Voucher: ' || _reward1.name;
      _message     := 'You won a gift voucher: ' || _reward1.name || '! Head to the Marketplace to redeem it.';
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

  -- ── Notification ─────────────────────────────────────────────────────────
  -- FIX: use reference_type = 'spin' (allowed by chk_notification_ref_type)
  -- NOT 'spin_wheel' which violated the constraint.
  INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
  VALUES (
    _user_id,
    'POINTS_AWARDED',
    'Spin Result: ' || _prize_label,
    _message,
    _spin_id,
    'spin'          -- ← FIXED: was 'spin_wheel', now 'spin' (allowed value)
  );

  -- ── Return result ────────────────────────────────────────────────────────
  RETURN jsonb_build_object(
    'prize_label',  _prize_label,
    'points_won',   _points_won,
    'xp_won',       _xp_won,
    'option_index', _option,
    'free_spin',    _free_spin,
    'message',      _message
  );
END;
$$;

-- Re-grant (CREATE OR REPLACE preserves the grant, but be explicit)
GRANT EXECUTE ON FUNCTION public.student_spin_wheel() TO authenticated;

-- ============================================================================
-- END OF STEP 17
-- ============================================================================
-- APPLY: Run this in the Supabase SQL Editor.
-- This replaces the function body only — no table changes needed.
-- ============================================================================
