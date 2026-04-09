-- ============================================================================
-- GROVE GROWTH — Spin Wheel RPC
-- Step 16: Server-side spin wheel with weighted prize draw
-- ============================================================================
--
-- PURPOSE:
--   Replaces the Edge Function `spin-wheel` with a pure-SQL RPC callable
--   directly by authenticated students (SECURITY DEFINER).
--   No Edge Function server required.
--
-- PRIZE OPTIONS (with server-side weights):
--   1: XP Bonus      → rand(10–100) × 10 XP           weight = 25%
--   2: Points Bonus  → rand(10–100) × 5 spendable pts  weight = 20%
--   3: Better Luck   → 0                                weight = 20%
--   4: 2nd Voucher   → 2nd cheapest active marketplace  weight = 10%
--   5: Lowest Voucher→ cheapest active marketplace     weight =  5%
--   6: Spin Again    → free immediate re-spin           weight = 20%
--
-- COOLDOWN:
--   1 spin per user per calendar day (UTC).
--   Option 6 grants a free_spin token — DB allows one immediate re-spin.
--
-- XP NOTE:
--   Option 1 directly updates cached_xp (bypass award_points because
--   SPIN_WHEEL type never grants XP in the standard flow per migration 014).
-- ============================================================================

-- ────────────────────────────────────────────────────────────────────────────
-- 1. EXTEND spin_wheel_record
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE spin_wheel_record
  ADD COLUMN IF NOT EXISTS xp_won        INTEGER NOT NULL DEFAULT 0 CHECK (xp_won >= 0),
  ADD COLUMN IF NOT EXISTS option_index  INTEGER,          -- 1-6
  ADD COLUMN IF NOT EXISTS free_spin     BOOLEAN NOT NULL DEFAULT false;

-- ────────────────────────────────────────────────────────────────────────────
-- 2. CREATE student_spin_wheel() RPC
-- ────────────────────────────────────────────────────────────────────────────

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
  _reward1         RECORD;   -- lowest-cost active reward
  _reward2         RECORD;   -- 2nd-lowest-cost active reward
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
    -- A record exists for today
    IF NOT _existing.free_spin THEN
      -- No free spin available → enforce 24-hour lock
      RAISE EXCEPTION 'Already spun today. Come back tomorrow!';
    ELSE
      -- Consuming the free spin: clear the flag so they can't spin again
      UPDATE spin_wheel_record
      SET free_spin = false
      WHERE id = _existing.id;
    END IF;
  END IF;

  -- ── Weighted random draw ─────────────────────────────────────────────────
  -- Weights: opt1=25, opt2=20, opt3=20, opt6=20, opt4=10, opt5=5  → total 100
  -- Cumulative thresholds [0, 1):
  --   [0.00, 0.25) → option 1  (XP Bonus)
  --   [0.25, 0.45) → option 2  (Points Bonus)
  --   [0.45, 0.65) → option 3  (Better Luck)
  --   [0.65, 0.85) → option 6  (Spin Again)
  --   [0.85, 0.95) → option 4  (2nd Cheapest Voucher)
  --   [0.95, 1.00) → option 5  (Cheapest Voucher)

  _rnd := random();  -- [0, 1)

  IF    _rnd < 0.25 THEN _option := 1;
  ELSIF _rnd < 0.45 THEN _option := 2;
  ELSIF _rnd < 0.65 THEN _option := 3;
  ELSIF _rnd < 0.85 THEN _option := 6;
  ELSIF _rnd < 0.95 THEN _option := 4;
  ELSE                    _option := 5;
  END IF;

  -- ── Resolve prize ────────────────────────────────────────────────────────

  CASE _option

  WHEN 1 THEN
    -- XP Bonus: random(10–100) * 10 XP
    _xp_won := (floor(random() * 91) + 10)::INTEGER * 10;
    _prize_label := '+' || _xp_won || ' XP Bonus!';
    _message     := 'You earned ' || _xp_won || ' XP! Keep climbing the ranks.';

    -- Directly credit cached_xp (SPIN_WHEEL type doesn't normally grant XP)
    UPDATE users
    SET cached_xp = cached_xp + _xp_won
    WHERE id = _user_id;

  WHEN 2 THEN
    -- Points Bonus: random(10–100) * 5 spendable points
    _points_won := (floor(random() * 91) + 10)::INTEGER * 5;
    _prize_label := '+' || _points_won || ' Bonus Points!';
    _message     := 'You earned ' || _points_won || ' spendable points!';

    PERFORM public.award_points(
      _user_id,
      _points_won,
      'SPIN_WHEEL',
      'Spin Wheel: points bonus',
      NULL,
      'spin_wheel'
    );

  WHEN 3 THEN
    _points_won  := 0;
    _prize_label := 'Better Luck Next Time';
    _message     := 'No prize this time — come back tomorrow and try again!';

  WHEN 4 THEN
    -- 2nd cheapest active reward
    SELECT id, name, cost_points
    INTO _reward2
    FROM reward
    WHERE is_active = true AND stock > 0
    ORDER BY cost_points ASC
    LIMIT 1
    OFFSET 1;

    IF _reward2 IS NULL THEN
      -- Fallback to Better Luck if no 2nd reward exists
      _prize_label := 'Better Luck Next Time';
      _message     := 'No voucher available — no prize this time. Try again tomorrow!';
    ELSE
      _prize_label := 'Gift Voucher: ' || _reward2.name;
      _message     := 'You won a gift voucher: ' || _reward2.name || '! Head to the Marketplace to redeem it.';
    END IF;

  WHEN 5 THEN
    -- Cheapest active reward
    SELECT id, name, cost_points
    INTO _reward1
    FROM reward
    WHERE is_active = true AND stock > 0
    ORDER BY cost_points ASC
    LIMIT 1;

    IF _reward1 IS NULL THEN
      _prize_label := 'Better Luck Next Time';
      _message     := 'No voucher available — no prize this time. Try again tomorrow!';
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
    SET points_won    = _points_won,
        xp_won        = _xp_won,
        prize_label   = _prize_label,
        option_index  = _option,
        free_spin     = _free_spin,
        spun_at       = now()
    WHERE id = _existing.id
    RETURNING id INTO _spin_id;
  ELSE
    -- Fresh spin: insert new row
    INSERT INTO spin_wheel_record (
      user_id, points_won, xp_won, prize_label, option_index, free_spin, spin_date
    ) VALUES (
      _user_id, _points_won, _xp_won, _prize_label, _option, _free_spin, _today
    )
    RETURNING id INTO _spin_id;
  END IF;

  -- ── Notification ────────────────────────────────────────────────────────
  INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
  VALUES (
    _user_id,
    'POINTS_AWARDED',
    'Spin Result: ' || _prize_label,
    _message,
    _spin_id,
    'spin_wheel'
  );

  -- ── Return result ────────────────────────────────────────────────────────
  RETURN jsonb_build_object(
    'prize_label',   _prize_label,
    'points_won',    _points_won,
    'xp_won',        _xp_won,
    'option_index',  _option,
    'free_spin',     _free_spin,
    'message',       _message
  );
END;
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 3. RLS: Students can read their own spin records
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE spin_wheel_record ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Students select own spins" ON spin_wheel_record;
CREATE POLICY "Students select own spins"
  ON spin_wheel_record FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- ────────────────────────────────────────────────────────────────────────────
-- 4. GRANTS
-- ────────────────────────────────────────────────────────────────────────────

GRANT EXECUTE ON FUNCTION public.student_spin_wheel() TO authenticated;

-- ============================================================================
-- END OF STEP 16
-- ============================================================================
--
-- HOW TO APPLY:
--   Run this file in the Supabase SQL Editor.
--   No Edge Function required — call via supabase.rpc('student_spin_wheel').
--
-- NOTES:
--   • Option 1 (XP) directly updates cached_xp — SPIN_WHEEL type bypasses
--     the normal XP gate in award_points() which only grants XP for TASK_REWARD.
--   • Option 6 (Spin Again) sets free_spin=true on the record.
--     studentspins again → the RPC consumes the flag, then inserts a new row.
--   • Voucher options 4/5 only record the prize label; student redeems
--     manually in the marketplace (no auto-redemption to avoid stock race).
-- ============================================================================
