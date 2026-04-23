-- ============================================================================
-- GROVE GROWTH — Configurable Spin Wheel
-- Step 29: Admin-controlled 6-slot wheel with per-slot probabilities
--          and voucher stock management
-- ============================================================================

-- ── 1. Enum ─────────────────────────────────────────────────────────────────

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'wheel_slot_type') THEN
    CREATE TYPE wheel_slot_type AS ENUM (
      'BETTER_LUCK',
      'SPIN_AGAIN',
      'XP_BONUS',
      'POINTS_BONUS',
      'VOUCHER'
    );
  END IF;
END $$;

-- ── 2. wheel_config table ────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS wheel_config (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slots        JSONB NOT NULL,
  is_active    BOOLEAN NOT NULL DEFAULT false,
  created_by   UUID REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_wheel_slots_count
    CHECK (jsonb_array_length(slots) = 6)
);

CREATE INDEX IF NOT EXISTS idx_wheel_config_active ON wheel_config (is_active)
  WHERE is_active = true;

ALTER TABLE wheel_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin full access wheel_config" ON wheel_config;
CREATE POLICY "Admin full access wheel_config"
  ON wheel_config
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'ADMIN')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'ADMIN')
  );

DROP POLICY IF EXISTS "Students read active wheel_config" ON wheel_config;
CREATE POLICY "Students read active wheel_config"
  ON wheel_config FOR SELECT
  TO authenticated
  USING (is_active = true);


-- ── 3. admin_save_wheel_config(slots JSONB) ──────────────────────────────────

CREATE OR REPLACE FUNCTION public.admin_save_wheel_config(p_slots JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _admin_id       UUID;
  _old_config     RECORD;
  _old_slot       JSONB;
  _new_slot       JSONB;
  _slot_idx       INTEGER;
  _total_prob     INTEGER := 0;
  _new_config_id  UUID;
  _old_reward_id  UUID;
  _old_used       INTEGER;
  _old_reserved   INTEGER;
  _old_unused     INTEGER;
  _new_reward_id  UUID;
  _new_reserved   INTEGER;
  _clean_slots    JSONB   := '[]'::JSONB;
  _slot           JSONB;
BEGIN
  _admin_id := auth.uid();
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = _admin_id AND role = 'ADMIN') THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  IF jsonb_array_length(p_slots) <> 6 THEN
    RAISE EXCEPTION 'Wheel must have exactly 6 slots (got %)', jsonb_array_length(p_slots);
  END IF;

  -- Validate probabilities sum to 100
  FOR _slot_idx IN 0..5 LOOP
    _new_slot   := p_slots -> _slot_idx;
    _total_prob := _total_prob + (_new_slot ->> 'probability')::INTEGER;
  END LOOP;

  IF _total_prob <> 100 THEN
    RAISE EXCEPTION 'Slot probabilities must sum to 100 (got %)', _total_prob;
  END IF;

  -- Validate VOUCHER slots
  FOR _slot_idx IN 0..5 LOOP
    _new_slot := p_slots -> _slot_idx;
    IF (_new_slot ->> 'type') = 'VOUCHER' THEN
      IF (_new_slot ->> 'reward_id') IS NULL THEN
        RAISE EXCEPTION 'Slot % (VOUCHER) is missing reward_id', _slot_idx;
      END IF;
      IF (_new_slot ->> 'wheel_stock')::INTEGER <= 0 THEN
        RAISE EXCEPTION 'Slot % (VOUCHER) wheel_stock must be > 0', _slot_idx;
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM reward
        WHERE id = (_new_slot ->> 'reward_id')::UUID AND is_active = true
      ) THEN
        RAISE EXCEPTION 'Slot % reward not found or inactive', _slot_idx;
      END IF;
    END IF;
  END LOOP;

  -- Return unused stock from old config
  SELECT * INTO _old_config FROM wheel_config WHERE is_active = true LIMIT 1;

  IF FOUND THEN
    FOR _slot_idx IN 0..5 LOOP
      _old_slot := _old_config.slots -> _slot_idx;
      IF (_old_slot ->> 'type') = 'VOUCHER' THEN
        _old_reward_id := (_old_slot ->> 'reward_id')::UUID;
        _old_reserved  := COALESCE((_old_slot ->> 'wheel_stock')::INTEGER, 0);
        _old_used      := COALESCE((_old_slot ->> 'used_stock')::INTEGER, 0);
        _old_unused    := GREATEST(_old_reserved - _old_used, 0);
        IF _old_unused > 0 THEN
          UPDATE reward SET stock = stock + _old_unused WHERE id = _old_reward_id;
        END IF;
      END IF;
    END LOOP;
    UPDATE wheel_config SET is_active = false WHERE id = _old_config.id;
  END IF;

  -- Deduct new VOUCHER reservations from marketplace stock
  FOR _slot_idx IN 0..5 LOOP
    _new_slot := p_slots -> _slot_idx;
    IF (_new_slot ->> 'type') = 'VOUCHER' THEN
      _new_reward_id := (_new_slot ->> 'reward_id')::UUID;
      _new_reserved  := (_new_slot ->> 'wheel_stock')::INTEGER;
      IF NOT EXISTS (
        SELECT 1 FROM reward WHERE id = _new_reward_id AND stock >= _new_reserved
      ) THEN
        RAISE EXCEPTION 'Slot %: insufficient marketplace stock for wheel reservation', _slot_idx;
      END IF;
      UPDATE reward SET stock = stock - _new_reserved WHERE id = _new_reward_id;
    END IF;
  END LOOP;

  -- Build clean slots with used_stock reset to 0 for VOUCHER slots
  _clean_slots := '[]'::JSONB;
  FOR _slot_idx IN 0..5 LOOP
    _slot := p_slots -> _slot_idx;
    IF (_slot ->> 'type') = 'VOUCHER' THEN
      _slot := _slot || jsonb_build_object('used_stock', 0);
    END IF;
    _clean_slots := _clean_slots || jsonb_build_array(_slot);
  END LOOP;

  INSERT INTO wheel_config (slots, is_active, created_by)
  VALUES (_clean_slots, true, _admin_id)
  RETURNING id INTO _new_config_id;

  RETURN jsonb_build_object(
    'config_id', _new_config_id,
    'message',   'Wheel configuration saved and activated.'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_save_wheel_config(JSONB) TO authenticated;


-- ── 4. get_wheel_config() ────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_wheel_config()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _cfg RECORD;
BEGIN
  SELECT * INTO _cfg FROM wheel_config WHERE is_active = true LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;

  RETURN jsonb_build_object(
    'id',         _cfg.id,
    'slots',      _cfg.slots,
    'created_at', _cfg.created_at
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_wheel_config() TO authenticated;


-- ── 5. student_spin_wheel() — config-aware, no GOTO ──────────────────────────

CREATE OR REPLACE FUNCTION public.student_spin_wheel()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user_id        UUID;
  _today          DATE    := CURRENT_DATE;
  _existing       RECORD;
  _spin_id        UUID;
  _redemption_id  UUID    := NULL;
  _student_name   TEXT;
  _reward_name    TEXT;

  -- Config
  _cfg_id         UUID;
  _slots          JSONB;
  _slot           JSONB;
  _slot_idx       INTEGER;

  -- Prize
  _winning_idx    INTEGER := -1;
  _slot_type      TEXT    := 'BETTER_LUCK';
  _prize_label    TEXT    := 'Better Luck Next Time';
  _message        TEXT    := 'No prize this time — come back tomorrow and try again!';
  _points_won     INTEGER := 0;
  _xp_won         INTEGER := 0;
  _free_spin      BOOLEAN := false;
  _reward_id      UUID;

  -- Probability
  _eff_prob       INTEGER[] := ARRAY[0,0,0,0,0,0];
  _total_prob     INTEGER   := 0;
  _cumulative     INTEGER   := 0;
  _rnd_int        INTEGER;

  -- Voucher slot stock
  _ws             INTEGER;
  _us             INTEGER;
BEGIN
  -- ── Resolve caller ────────────────────────────────────────────────────────
  _user_id := auth.uid();
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;

  -- ── Cooldown check ────────────────────────────────────────────────────────
  SELECT id, free_spin INTO _existing
  FROM spin_wheel_record
  WHERE user_id = _user_id AND spin_date = _today
  LIMIT 1;

  IF FOUND THEN
    IF NOT _existing.free_spin THEN
      RAISE EXCEPTION 'Already spun today. Come back tomorrow!';
    ELSE
      UPDATE spin_wheel_record SET free_spin = false WHERE id = _existing.id;
    END IF;
  END IF;

  -- ── Load active config ────────────────────────────────────────────────────
  SELECT id, slots INTO _cfg_id, _slots
  FROM wheel_config WHERE is_active = true LIMIT 1;

  -- ── Build effective probability array ─────────────────────────────────────
  IF _cfg_id IS NOT NULL THEN
    FOR _slot_idx IN 0..5 LOOP
      _slot := _slots -> _slot_idx;
      IF (_slot ->> 'type') = 'VOUCHER' THEN
        _ws := COALESCE((_slot ->> 'wheel_stock')::INTEGER, 0);
        _us := COALESCE((_slot ->> 'used_stock')::INTEGER,  0);
        IF _us >= _ws OR _ws = 0 THEN
          _eff_prob[_slot_idx + 1] := 0;          -- stock exhausted
        ELSE
          _eff_prob[_slot_idx + 1] := (_slot ->> 'probability')::INTEGER;
        END IF;
      ELSE
        _eff_prob[_slot_idx + 1] := (_slot ->> 'probability')::INTEGER;
      END IF;
    END LOOP;
  ELSE
    -- Legacy fallback weights (XP25 / Pts20 / BL20 / Again20 / V10 / V5)
    _eff_prob := ARRAY[25, 20, 20, 20, 10, 5];
  END IF;

  -- Sum effective probabilities
  FOR _slot_idx IN 1..6 LOOP
    _total_prob := _total_prob + _eff_prob[_slot_idx];
  END LOOP;

  -- ── Weighted draw  (or fallback if all slots zeroed) ──────────────────────
  IF _total_prob > 0 THEN
    _rnd_int := (floor(random() * _total_prob) + 1)::INTEGER;
    _cumulative := 0;
    FOR _slot_idx IN 1..6 LOOP
      _cumulative := _cumulative + _eff_prob[_slot_idx];
      IF _rnd_int <= _cumulative THEN
        _winning_idx := _slot_idx - 1;   -- 0-based
        EXIT;
      END IF;
    END LOOP;

    -- ── Resolve prize ────────────────────────────────────────────────────────
    IF _cfg_id IS NOT NULL THEN
      _slot      := _slots -> _winning_idx;
      _slot_type := _slot ->> 'type';
    ELSE
      -- Legacy mapping
      CASE _winning_idx
        WHEN 0 THEN _slot_type := 'XP_BONUS';
        WHEN 1 THEN _slot_type := 'POINTS_BONUS';
        WHEN 2 THEN _slot_type := 'BETTER_LUCK';
        WHEN 3 THEN _slot_type := 'SPIN_AGAIN';
        WHEN 4 THEN _slot_type := 'VOUCHER';
        WHEN 5 THEN _slot_type := 'VOUCHER';
        ELSE         _slot_type := 'BETTER_LUCK';
      END CASE;
    END IF;

    IF _slot_type = 'XP_BONUS' THEN
      _xp_won := CASE
        WHEN _cfg_id IS NOT NULL THEN COALESCE((_slot ->> 'xp_amount')::INTEGER, 100)
        ELSE (floor(random() * 91) + 10)::INTEGER * 10
      END;
      _prize_label := '+' || _xp_won || ' XP Bonus!';
      _message     := 'You earned ' || _xp_won || ' XP! Keep climbing the ranks.';
      UPDATE users SET cached_xp = cached_xp + _xp_won WHERE id = _user_id;

    ELSIF _slot_type = 'POINTS_BONUS' THEN
      _points_won := CASE
        WHEN _cfg_id IS NOT NULL THEN COALESCE((_slot ->> 'points_amount')::INTEGER, 50)
        ELSE (floor(random() * 91) + 10)::INTEGER * 5
      END;
      _prize_label := '+' || _points_won || ' Bonus Points!';
      _message     := 'You earned ' || _points_won || ' spendable points!';
      PERFORM public.award_points(
        _user_id, _points_won, 'SPIN_WHEEL',
        'Spin Wheel: points bonus', NULL, 'spin'
      );

    ELSIF _slot_type = 'SPIN_AGAIN' THEN
      _free_spin   := true;
      _prize_label := COALESCE(_slot ->> 'label', 'Spin Again!');
      _message     := 'Lucky you — spin again immediately!';

    ELSIF _slot_type = 'BETTER_LUCK' THEN
      _prize_label := COALESCE(_slot ->> 'label', 'Better Luck Next Time');
      _message     := 'No prize this time — come back tomorrow and try again!';

    ELSIF _slot_type = 'VOUCHER' THEN
      IF _cfg_id IS NOT NULL THEN
        _reward_id := (_slot ->> 'reward_id')::UUID;
        SELECT name INTO _reward_name FROM reward WHERE id = _reward_id;

        -- Atomically decrement the marketplace copy of the unit
        UPDATE reward SET stock = stock - 1
        WHERE id = _reward_id AND stock > 0;

        IF NOT FOUND THEN
          -- Race: stock ran out between prob check and now → fallback
          _slot_type   := 'BETTER_LUCK';
          _winning_idx := _winning_idx;
          _prize_label := 'Better Luck Next Time';
          _message     := 'That voucher just ran out — bad timing! Try again tomorrow.';
        ELSE
          -- Increment used_stock on the config
          UPDATE wheel_config
          SET slots = jsonb_set(
            slots,
            ARRAY[_winning_idx::TEXT, 'used_stock'],
            to_jsonb(COALESCE((_slots -> _winning_idx ->> 'used_stock')::INTEGER, 0) + 1)
          )
          WHERE id = _cfg_id;

          INSERT INTO redemption (user_id, reward_id, points_spent, status)
          VALUES (_user_id, _reward_id, 0, 'PENDING')
          RETURNING id INTO _redemption_id;

          _prize_label := 'Voucher Won: ' || COALESCE(_reward_name, 'Gift Voucher');
          _message     := 'You won "' || COALESCE(_reward_name, 'a voucher') || '"! '
                       || 'Your redemption has been auto-submitted. No points deducted.';
        END IF;
      ELSE
        -- Legacy fallback voucher
        SELECT id, name INTO _reward_id, _reward_name
        FROM reward WHERE is_active = true AND stock > 0
        ORDER BY cost_points ASC LIMIT 1;

        IF _reward_id IS NULL THEN
          _slot_type   := 'BETTER_LUCK';
          _prize_label := 'Better Luck Next Time';
          _message     := 'No voucher available right now. Try again tomorrow!';
        ELSE
          UPDATE reward SET stock = stock - 1 WHERE id = _reward_id AND stock > 0;
          IF NOT FOUND THEN
            _slot_type   := 'BETTER_LUCK';
            _prize_label := 'Better Luck Next Time';
            _message     := 'That voucher just ran out. Try again tomorrow!';
          ELSE
            INSERT INTO redemption (user_id, reward_id, points_spent, status)
            VALUES (_user_id, _reward_id, 0, 'PENDING')
            RETURNING id INTO _redemption_id;
            _prize_label := 'Gift Voucher: ' || _reward_name;
            _message     := 'You won "' || _reward_name || '"! Auto-submitted for admin approval.';
          END IF;
        END IF;
      END IF;

    END IF; -- end slot type branching

  ELSE
    -- All slots exhausted — fallback to Better Luck
    _winning_idx := 0;
    _slot_type   := 'BETTER_LUCK';
    _prize_label := 'Better Luck Next Time';
    _message     := 'All prizes are currently out of stock. Try again tomorrow!';
  END IF; -- end _total_prob > 0

  -- ── Record the spin ───────────────────────────────────────────────────────
  IF FOUND AND _existing.free_spin THEN
    -- Consuming a free spin: update the existing row
    UPDATE spin_wheel_record
    SET points_won   = _points_won,
        xp_won       = _xp_won,
        prize_label  = _prize_label,
        option_index = _winning_idx,
        free_spin    = _free_spin,
        spun_at      = now()
    WHERE id = _existing.id
    RETURNING id INTO _spin_id;
  ELSE
    INSERT INTO spin_wheel_record (
      user_id, points_won, xp_won, prize_label, option_index, free_spin, spin_date
    ) VALUES (
      _user_id, _points_won, _xp_won, _prize_label, _winning_idx, _free_spin, _today
    )
    RETURNING id INTO _spin_id;
  END IF;

  -- ── Notifications ─────────────────────────────────────────────────────────
  INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
  VALUES (_user_id, 'POINTS_AWARDED', 'Spin Result: ' || _prize_label, _message, _spin_id, 'spin');

  IF _redemption_id IS NOT NULL THEN
    SELECT full_name INTO _student_name FROM users WHERE id = _user_id;
    INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
    SELECT u.id, 'REWARD_REQUEST'::notification_type,
      'Spin Wheel Voucher Won',
      COALESCE(_student_name, 'A student') || ' won "' || COALESCE(_reward_name, 'a reward')
        || '" from the Spin Wheel (0 points — auto-redeemed)',
      _redemption_id, 'redemption'
    FROM users u WHERE u.role = 'ADMIN' AND u.is_active = true;
  END IF;

  -- ── Return result ─────────────────────────────────────────────────────────
  RETURN jsonb_build_object(
    'prize_label',   _prize_label,
    'points_won',    _points_won,
    'xp_won',        _xp_won,
    'slot_index',    _winning_idx,
    'free_spin',     _free_spin,
    'message',       _message,
    'redemption_id', _redemption_id,
    'slot_type',     _slot_type
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.student_spin_wheel() TO authenticated;

-- ============================================================================
-- END OF STEP 29 — CONFIGURABLE SPIN WHEEL
-- ============================================================================
