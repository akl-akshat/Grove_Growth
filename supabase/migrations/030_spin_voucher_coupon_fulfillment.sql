-- ============================================================================
-- GROVE GROWTH — Spin Wheel: Coupon-aware voucher fulfillment
-- Step 30: When a student wins a VOUCHER slot whose reward is fulfillment_type
--          = 'COUPON', auto-assign an unused coupon code (same logic as the
--          normal student_redeem_reward coupon path) and mark the redemption
--          FULFILLED immediately. MANUAL rewards keep the existing PENDING flow.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.student_spin_wheel()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user_id          UUID;
  _today            DATE    := CURRENT_DATE;
  _existing         RECORD;
  _spin_id          UUID;
  _redemption_id    UUID    := NULL;
  _student_name     TEXT;
  _reward_name      TEXT;
  _fulfillment_type TEXT    := 'MANUAL';
  _coupon_code      TEXT    := NULL;
  _coupon_row       RECORD;

  -- Config
  _cfg_id           UUID;
  _slots            JSONB;
  _slot             JSONB;
  _slot_idx         INTEGER;

  -- Prize
  _winning_idx      INTEGER := -1;
  _slot_type        TEXT    := 'BETTER_LUCK';
  _prize_label      TEXT    := 'Better Luck Next Time';
  _message          TEXT    := 'No prize this time — come back tomorrow and try again!';
  _points_won       INTEGER := 0;
  _xp_won           INTEGER := 0;
  _free_spin        BOOLEAN := false;
  _reward_id        UUID;

  -- Probability
  _eff_prob         INTEGER[] := ARRAY[0,0,0,0,0,0];
  _total_prob       INTEGER   := 0;
  _cumulative       INTEGER   := 0;
  _rnd_int          INTEGER;

  -- Voucher slot stock
  _ws               INTEGER;
  _us               INTEGER;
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
          _eff_prob[_slot_idx + 1] := 0;
        ELSE
          _eff_prob[_slot_idx + 1] := (_slot ->> 'probability')::INTEGER;
        END IF;
      ELSE
        _eff_prob[_slot_idx + 1] := (_slot ->> 'probability')::INTEGER;
      END IF;
    END LOOP;
  ELSE
    _eff_prob := ARRAY[25, 20, 20, 20, 10, 5];
  END IF;

  -- Sum effective probabilities
  FOR _slot_idx IN 1..6 LOOP
    _total_prob := _total_prob + _eff_prob[_slot_idx];
  END LOOP;

  -- ── Weighted draw ─────────────────────────────────────────────────────────
  IF _total_prob > 0 THEN
    _rnd_int    := (floor(random() * _total_prob) + 1)::INTEGER;
    _cumulative := 0;
    FOR _slot_idx IN 1..6 LOOP
      _cumulative := _cumulative + _eff_prob[_slot_idx];
      IF _rnd_int <= _cumulative THEN
        _winning_idx := _slot_idx - 1;
        EXIT;
      END IF;
    END LOOP;

    -- ── Resolve slot type ────────────────────────────────────────────────────
    IF _cfg_id IS NOT NULL THEN
      _slot      := _slots -> _winning_idx;
      _slot_type := _slot ->> 'type';
    ELSE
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

    -- ── Prize logic ──────────────────────────────────────────────────────────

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
      _prize_label := 'Better Luck Next Time';
      _message     := 'No prize this time — come back tomorrow and try again!';

    ELSIF _slot_type = 'VOUCHER' THEN

      IF _cfg_id IS NOT NULL THEN
        _reward_id := (_slot ->> 'reward_id')::UUID;
      ELSE
        -- Legacy: pick cheapest available reward
        SELECT id INTO _reward_id
        FROM reward WHERE is_active = true AND stock > 0
        ORDER BY cost_points ASC LIMIT 1;
      END IF;

      IF _reward_id IS NULL THEN
        _slot_type   := 'BETTER_LUCK';
        _prize_label := 'Better Luck Next Time';
        _message     := 'No reward available right now. Try again tomorrow!';
      ELSE
        -- Resolve reward name and fulfillment type
        SELECT name, fulfillment_type::TEXT
        INTO   _reward_name, _fulfillment_type
        FROM   reward WHERE id = _reward_id;

        -- Atomically decrement marketplace stock
        UPDATE reward SET stock = stock - 1
        WHERE id = _reward_id AND stock > 0;

        IF NOT FOUND THEN
          -- Race: stock ran out
          _slot_type   := 'BETTER_LUCK';
          _prize_label := 'Better Luck Next Time';
          _message     := 'That prize just ran out — bad timing! Try again tomorrow.';
        ELSE
          -- Increment wheel config used_stock
          IF _cfg_id IS NOT NULL THEN
            UPDATE wheel_config
            SET slots = jsonb_set(
              slots,
              ARRAY[_winning_idx::TEXT, 'used_stock'],
              to_jsonb(COALESCE((_slots -> _winning_idx ->> 'used_stock')::INTEGER, 0) + 1)
            )
            WHERE id = _cfg_id;
          END IF;

          -- ── COUPON PATH ───────────────────────────────────────────────────
          IF _fulfillment_type = 'COUPON' THEN

            SELECT id, code INTO _coupon_row
            FROM reward_coupon
            WHERE reward_id = _reward_id AND is_used = false
            ORDER BY created_at ASC
            LIMIT 1
            FOR UPDATE SKIP LOCKED;

            IF NOT FOUND THEN
              -- No codes left: fall back to MANUAL pending
              INSERT INTO redemption (user_id, reward_id, points_spent, status)
              VALUES (_user_id, _reward_id, 0, 'PENDING')
              RETURNING id INTO _redemption_id;

              _prize_label := 'Voucher Won: ' || COALESCE(_reward_name, 'Gift Voucher');
              _message     := 'You won "' || COALESCE(_reward_name, 'a voucher') || '"! '
                           || 'We ran out of codes — an admin will contact you shortly.';

            ELSE
              -- Mark coupon used
              UPDATE reward_coupon
              SET is_used = true,
                  used_by = _user_id,
                  used_at = now()
              WHERE id = _coupon_row.id;

              _coupon_code := _coupon_row.code;

              -- Create FULFILLED redemption immediately (no admin action needed)
              INSERT INTO redemption (
                user_id, reward_id, points_spent, status, coupon_code, fulfilled_at
              ) VALUES (
                _user_id, _reward_id, 0, 'FULFILLED', _coupon_code, now()
              )
              RETURNING id INTO _redemption_id;

              _prize_label := 'Voucher Won: ' || COALESCE(_reward_name, 'Gift Voucher');
              _message     := 'You won "' || COALESCE(_reward_name, 'a voucher') || '"! '
                           || 'Your code: ' || _coupon_code || ' — use it before it expires!';

              -- Notify student with their code
              INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
              VALUES (
                _user_id, 'REWARD_APPROVED',
                'Your coupon code is ready! 🎉',
                'Spin Wheel prize: "' || COALESCE(_reward_name, 'voucher') || '". '
                  || 'Your code: ' || _coupon_code || '. Use it now!',
                _redemption_id, 'redemption'
              );

            END IF; -- coupon row found

          -- ── MANUAL PATH ───────────────────────────────────────────────────
          ELSE
            INSERT INTO redemption (user_id, reward_id, points_spent, status)
            VALUES (_user_id, _reward_id, 0, 'PENDING')
            RETURNING id INTO _redemption_id;

            _prize_label := 'Voucher Won: ' || COALESCE(_reward_name, 'Gift Voucher');
            _message     := 'You won "' || COALESCE(_reward_name, 'a voucher') || '"! '
                         || 'Your redemption is submitted — admin will process it shortly.';

          END IF; -- fulfillment type

          -- Notify admins regardless of path
          SELECT full_name INTO _student_name FROM users WHERE id = _user_id;
          INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
          SELECT u.id, 'REWARD_REQUEST'::notification_type,
            'Spin Wheel Voucher Won',
            COALESCE(_student_name, 'A student') || ' won "' || COALESCE(_reward_name, 'a reward')
              || '" from the Spin Wheel'
              || CASE WHEN _coupon_code IS NOT NULL THEN ' (auto-fulfilled, code: ' || _coupon_code || ')' ELSE ' (pending manual fulfillment)' END,
            _redemption_id, 'redemption'
          FROM users u WHERE u.role = 'ADMIN' AND u.is_active = true;

        END IF; -- stock update found
      END IF; -- reward_id not null

    END IF; -- slot_type

  ELSE
    -- All slots exhausted
    _winning_idx := 0;
    _slot_type   := 'BETTER_LUCK';
    _prize_label := 'Better Luck Next Time';
    _message     := 'All prizes are currently out of stock. Try again tomorrow!';
  END IF; -- total_prob > 0

  -- ── Record the spin ───────────────────────────────────────────────────────
  IF FOUND AND _existing.free_spin THEN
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

  -- General spin result notification (only for non-voucher wins, avoid duplicate)
  IF _slot_type != 'VOUCHER' OR _redemption_id IS NULL THEN
    INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
    VALUES (_user_id, 'POINTS_AWARDED', 'Spin Result: ' || _prize_label, _message, _spin_id, 'spin');
  END IF;

  -- ── Return result ─────────────────────────────────────────────────────────
  RETURN jsonb_build_object(
    'prize_label',      _prize_label,
    'points_won',       _points_won,
    'xp_won',           _xp_won,
    'slot_index',       _winning_idx,
    'free_spin',        _free_spin,
    'message',          _message,
    'redemption_id',    _redemption_id,
    'slot_type',        _slot_type,
    'coupon_code',      _coupon_code,
    'fulfillment_type', _fulfillment_type
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.student_spin_wheel() TO authenticated;

-- ============================================================================
-- END OF STEP 30 — SPIN WHEEL COUPON-AWARE FULFILLMENT
-- ============================================================================
