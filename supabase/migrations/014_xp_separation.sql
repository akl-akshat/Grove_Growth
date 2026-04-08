-- ============================================================================
-- GROVE GROWTH — XP / Points Separation
-- Step 14: Decouple leveling (XP) from marketplace currency (Points)
-- ============================================================================
--
-- PROBLEM:
--   cached_points was used for BOTH spending in the marketplace AND leveling.
--   Spending in the marketplace reduced a student's effective level.
--
-- SOLUTION:
--   • cached_xp  → ONLY increases, drives rank progression, immune to spending
--   • cached_points → net spendable balance (can go down on redemption)
--
-- XP SOURCE: Only TASK_REWARD events grant XP. Daily check-ins, spin wheel,
--            and badge bonuses give spendable points but NOT XP.
--
-- NEW RANK TIERS (replaces numeric level 1-10 system):
--   Pioneer   :     0 XP
--   Advocate  : 2,000 XP
--   Vanguard  : 5,000 XP
--   Elite     :15,000 XP
--   Visionary :40,000 XP
--
-- ============================================================================


-- ────────────────────────────────────────────────────────────────────────────
-- 1. ADD cached_xp COLUMN
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS cached_xp INTEGER NOT NULL DEFAULT 0;

-- Ensure it can never go negative (idempotent — skips if constraint already exists)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name       = 'users'
      AND constraint_name  = 'chk_cached_xp_non_negative'
      AND constraint_schema = 'public'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT chk_cached_xp_non_negative CHECK (cached_xp >= 0);
  END IF;
END
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 2. BACK-FILL cached_xp FOR EXISTING USERS
--    Sum all TASK_REWARD positive transactions per user.
-- ────────────────────────────────────────────────────────────────────────────

UPDATE users u
SET cached_xp = COALESCE(
  (
    SELECT SUM(pt.amount)
    FROM points_transaction pt
    WHERE pt.user_id = u.id
      AND pt.type = 'TASK_REWARD'
      AND pt.amount > 0
  ),
  0
);

-- ────────────────────────────────────────────────────────────────────────────
-- 3. RANK HELPER FUNCTIONS
-- ────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_rank_name(p_xp INTEGER)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_xp >= 40000 THEN 'Visionary'
    WHEN p_xp >= 15000 THEN 'Elite'
    WHEN p_xp >= 5000  THEN 'Vanguard'
    WHEN p_xp >= 2000  THEN 'Advocate'
    ELSE                    'Pioneer'
  END;
$$;

CREATE OR REPLACE FUNCTION public.get_rank_xp_threshold(p_rank TEXT)
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_rank
    WHEN 'Pioneer'   THEN 0
    WHEN 'Advocate'  THEN 2000
    WHEN 'Vanguard'  THEN 5000
    WHEN 'Elite'     THEN 15000
    WHEN 'Visionary' THEN 40000
    ELSE 0
  END;
$$;

CREATE OR REPLACE FUNCTION public.get_next_rank_name(p_rank TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_rank
    WHEN 'Pioneer'   THEN 'Advocate'
    WHEN 'Advocate'  THEN 'Vanguard'
    WHEN 'Vanguard'  THEN 'Elite'
    WHEN 'Elite'     THEN 'Visionary'
    ELSE NULL  -- already max
  END;
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 4. UPDATE award_points() TO ALSO CREDIT cached_xp FOR TASK_REWARD
--    All other types (DAILY_CHECKIN, SPIN_WHEEL, BADGE_BONUS, REWARD_REDEMPTION)
--    do NOT touch cached_xp.
-- ────────────────────────────────────────────────────────────────────────────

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

  -- Insert transaction record
  INSERT INTO points_transaction (user_id, amount, type, description, reference_id, reference_type)
  VALUES (p_user_id, p_amount, p_type, p_description, p_ref_id, p_ref_type)
  RETURNING id INTO _tx_id;

  -- Atomically update spendable cached_points (all types)
  UPDATE users
  SET cached_points = cached_points + p_amount
  WHERE id = p_user_id;

  -- Safety: ensure points don't go negative
  IF (SELECT cached_points FROM users WHERE id = p_user_id) < 0 THEN
    RAISE EXCEPTION 'Insufficient points (would go negative)';
  END IF;

  -- XP update: ONLY for TASK_REWARD and only if amount is positive
  -- XP never decreases — redemptions, admin adjustments do not affect it
  IF p_type = 'TASK_REWARD' AND p_amount > 0 THEN
    UPDATE users
    SET cached_xp = cached_xp + p_amount
    WHERE id = p_user_id;
  END IF;

  RETURN _tx_id;
END;
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 5. REPLACE get_user_level() — NOW XP-BASED WITH RANK NAMES
-- ────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_user_level(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _xp           INTEGER;
  _rank_name    TEXT;
  _next_rank    TEXT;
  _current_min  INTEGER;
  _next_min     INTEGER;
  _progress     NUMERIC;
BEGIN
  SELECT cached_xp INTO _xp
  FROM users WHERE id = p_user_id;

  IF _xp IS NULL THEN
    RETURN jsonb_build_object('error', 'User not found');
  END IF;

  _rank_name   := public.get_rank_name(_xp);
  _next_rank   := public.get_next_rank_name(_rank_name);
  _current_min := public.get_rank_xp_threshold(_rank_name);

  IF _next_rank IS NULL THEN
    -- Max rank (Visionary)
    RETURN jsonb_build_object(
      'rank_name',        _rank_name,
      'current_xp',       _xp,
      'rank_min_xp',      _current_min,
      'next_rank_name',   NULL,
      'next_rank_xp',     NULL,
      'xp_to_next',       0,
      'progress_pct',     100.0,
      'is_max_rank',      true,
      -- Legacy fields for backwards compat
      'level',            5,
      'current_points',   _xp,
      'level_min_points', _current_min,
      'next_level_points', NULL,
      'points_to_next',   0,
      'is_max_level',     true
    );
  END IF;

  _next_min := public.get_rank_xp_threshold(_next_rank);
  _progress := ROUND(
    100.0 * (_xp - _current_min)::NUMERIC / GREATEST(_next_min - _current_min, 1),
    1
  );

  RETURN jsonb_build_object(
    'rank_name',        _rank_name,
    'current_xp',       _xp,
    'rank_min_xp',      _current_min,
    'next_rank_name',   _next_rank,
    'next_rank_xp',     _next_min,
    'xp_to_next',       _next_min - _xp,
    'progress_pct',     _progress,
    'is_max_rank',      false,
    -- Legacy fields for backwards compat
    'level', CASE _rank_name
      WHEN 'Pioneer'   THEN 1
      WHEN 'Advocate'  THEN 2
      WHEN 'Vanguard'  THEN 3
      WHEN 'Elite'     THEN 4
      WHEN 'Visionary' THEN 5
      ELSE 1
    END,
    'current_points',   _xp,
    'level_min_points', _current_min,
    'next_level_points', _next_min,
    'points_to_next',   _next_min - _xp,
    'is_max_level',     false
  );
END;
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 6. UPDATE get_user_stats() — ADD cached_xp + rank info
-- ────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_user_stats(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _result JSONB;
BEGIN
  WITH stats AS (
    SELECT
      u.id,
      u.full_name,
      u.avatar_url,
      u.cached_points,
      u.cached_xp,
      u.level,
      u.streak_days,
      (SELECT COUNT(*) FROM user_badge WHERE user_id = u.id)            AS badge_count,
      (SELECT COUNT(*) FROM enrollment WHERE user_id = u.id)            AS tasks_enrolled,
      (SELECT COUNT(*) FROM enrollment
       WHERE user_id = u.id AND status = 'COMPLETED')                   AS tasks_completed,
      (SELECT COUNT(*) FROM submission s
       JOIN enrollment e ON e.id = s.enrollment_id
       WHERE e.user_id = u.id AND s.status = 'PENDING')                AS pending_submissions
    FROM users u
    WHERE u.id = p_user_id
  )
  SELECT jsonb_build_object(
    'user_id',             s.id,
    'full_name',           s.full_name,
    'avatar_url',          s.avatar_url,
    'cached_points',       s.cached_points,
    'cached_xp',           s.cached_xp,
    'streak_days',         s.streak_days,
    'rank',                public.get_user_rank(p_user_id),
    'level',               public.get_user_level(p_user_id),
    'badge_count',         s.badge_count,
    'tasks_enrolled',      s.tasks_enrolled,
    'tasks_completed',     s.tasks_completed,
    'pending_submissions', s.pending_submissions
  ) INTO _result
  FROM stats s;

  IF _result IS NULL THEN
    RETURN jsonb_build_object('error', 'User not found');
  END IF;

  RETURN _result;
END;
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 7. UPDATE get_leaderboard() — RANK BY cached_xp, INCLUDE rank_name
--    MUST drop first — adding columns to RETURNS TABLE changes the signature.
-- ────────────────────────────────────────────────────────────────────────────

DROP FUNCTION IF EXISTS public.get_leaderboard(INTEGER, INTEGER);

CREATE OR REPLACE FUNCTION public.get_leaderboard(
  p_limit  INTEGER DEFAULT 50,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  rank         BIGINT,
  user_id      UUID,
  full_name    TEXT,
  avatar_url   TEXT,
  college_name TEXT,
  cached_points INTEGER,
  cached_xp    INTEGER,
  rank_name    TEXT,
  level        INTEGER,
  badge_count  BIGINT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ranked.* FROM (
    SELECT
      ROW_NUMBER() OVER (ORDER BY u.cached_xp DESC, u.created_at ASC) AS rank,
      u.id          AS user_id,
      u.full_name,
      u.avatar_url,
      c.name        AS college_name,
      u.cached_points,
      u.cached_xp,
      public.get_rank_name(u.cached_xp) AS rank_name,
      u.level,
      COALESCE(b.cnt, 0) AS badge_count
    FROM (
      SELECT * FROM users
      WHERE is_active = true AND role = 'STUDENT'
      ORDER BY cached_xp DESC, created_at ASC
      LIMIT p_limit + p_offset
    ) u
    LEFT JOIN college c ON c.id = u.college_id
    LEFT JOIN LATERAL (
      SELECT COUNT(*) AS cnt FROM user_badge WHERE user_id = u.id
    ) b ON true
  ) ranked
  ORDER BY ranked.rank
  LIMIT p_limit
  OFFSET p_offset;
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 8. UPDATE get_user_rank() — RANK BY cached_xp (tie-break preserved)
-- ────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_user_rank(
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user_xp         INTEGER;
  _user_points     INTEGER;
  _user_created_at TIMESTAMPTZ;
  _rank            BIGINT;
  _total_users     BIGINT;
BEGIN
  SELECT cached_xp, cached_points, created_at
  INTO _user_xp, _user_points, _user_created_at
  FROM users WHERE id = p_user_id AND is_active = true;

  IF _user_xp IS NULL THEN
    RETURN jsonb_build_object('error', 'User not found');
  END IF;

  -- Rank by cached_xp (same tie-break: earlier signup wins)
  SELECT COUNT(*) + 1 INTO _rank
  FROM users
  WHERE is_active = true
    AND role = 'STUDENT'
    AND (
      cached_xp > _user_xp
      OR (cached_xp = _user_xp AND created_at < _user_created_at)
    );

  SELECT COUNT(*) INTO _total_users
  FROM users
  WHERE is_active = true AND role = 'STUDENT';

  RETURN jsonb_build_object(
    'rank',          _rank,
    'total_users',   _total_users,
    'percentile',    ROUND(100.0 * (1.0 - (_rank::NUMERIC / GREATEST(_total_users, 1))), 1),
    'cached_points', _user_points,
    'cached_xp',     _user_xp
  );
END;
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 9. REPLACE sync_user_level TRIGGER — NOW FIRES ON cached_xp CHANGES
--    (level column updated to reflect rank index 1–5 for legacy compat)
-- ────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.sync_user_rank()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.cached_xp IS DISTINCT FROM OLD.cached_xp THEN
    -- Store rank index (1–5) in the legacy `level` column for any old queries
    NEW.level := CASE public.get_rank_name(NEW.cached_xp)
      WHEN 'Pioneer'   THEN 1
      WHEN 'Advocate'  THEN 2
      WHEN 'Vanguard'  THEN 3
      WHEN 'Elite'     THEN 4
      WHEN 'Visionary' THEN 5
      ELSE 1
    END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_user_level ON users;
DROP TRIGGER IF EXISTS trg_sync_user_rank  ON users;

CREATE TRIGGER trg_sync_user_rank
  BEFORE UPDATE OF cached_xp ON users
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_user_rank();

-- ────────────────────────────────────────────────────────────────────────────
-- 10. RE-SYNC level column FOR ALL EXISTING USERS
-- ────────────────────────────────────────────────────────────────────────────

UPDATE users
SET level = CASE public.get_rank_name(cached_xp)
  WHEN 'Pioneer'   THEN 1
  WHEN 'Advocate'  THEN 2
  WHEN 'Vanguard'  THEN 3
  WHEN 'Elite'     THEN 4
  WHEN 'Visionary' THEN 5
  ELSE 1
END
WHERE role = 'STUDENT';

-- ────────────────────────────────────────────────────────────────────────────
-- 11. INDEX FOR XP-BASED LEADERBOARD ORDERING
-- ────────────────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_users_xp_leaderboard
  ON users (cached_xp DESC, created_at ASC)
  WHERE is_active = true AND role = 'STUDENT';

-- ────────────────────────────────────────────────────────────────────────────
-- 12. GRANTS
-- ────────────────────────────────────────────────────────────────────────────

GRANT EXECUTE ON FUNCTION public.get_rank_name           TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_rank_xp_threshold   TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_next_rank_name      TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_user_level          TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_user_stats          TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_user_rank           TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_leaderboard         TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.award_points            TO service_role;

-- ============================================================================
-- END OF STEP 14 — XP / POINTS SEPARATION
-- ============================================================================
--
-- SUMMARY OF CHANGES:
--   • users.cached_xp  → new column, only grows, driven by TASK_REWARD only
--   • users.cached_points → unchanged; decreases on marketplace redemption
--   • Leaderboard → sorted by cached_xp (fair, never decreases)
--   • Rank tiers → Pioneer(0) / Advocate(2k) / Vanguard(5k) / Elite(15k) / Visionary(40k)
--   • Legacy users.level column preserved (1–5 mapped from rank name)
--
-- APPLY: Run this in your Supabase SQL Editor.
-- ============================================================================
