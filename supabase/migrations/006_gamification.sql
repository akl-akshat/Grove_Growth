-- ============================================================================
-- GROVE GROWTH — Gamification & Leaderboard System (FIXED)
-- Step 6: Leaderboard, Rank, Levels, Advanced Badges, Performance
-- ============================================================================
-- Builds on existing schema (001) and RPC functions (005).
-- All functions are read-only or extend existing patterns.
--
-- FIXES APPLIED (elite audit):
--   1. Leaderboard rank computed in subquery → stable across pagination
--   2. get_user_rank tie-break matches leaderboard order exactly
--   3. Weekly/monthly uses LEFT JOIN → includes users with 0 points
--   4. Badge loop filters by criteria_type first
--   5. Percentile: criteria_value = direct threshold (no inversion)
--   6. get_user_stats uses CTE to minimize queries
-- ============================================================================


-- ════════════════════════════════════════════════════════════════════════════
-- 1. LEADERBOARD — ALL-TIME  (FIX #1: rank in subquery, paginate outside)
-- ════════════════════════════════════════════════════════════════════════════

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
  level        INTEGER,
  badge_count  BIGINT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  -- FIX #1+#6: Rank in subquery, pre-limit rows for performance
  SELECT ranked.* FROM (
    SELECT
      ROW_NUMBER() OVER (ORDER BY u.cached_points DESC, u.created_at ASC) AS rank,
      u.id          AS user_id,
      u.full_name,
      u.avatar_url,
      c.name        AS college_name,
      u.cached_points,
      u.level,
      COALESCE(b.cnt, 0) AS badge_count
    FROM (
      -- FIX #6: Pre-limit rows BEFORE joins to avoid ranking entire table
      SELECT * FROM users
      WHERE is_active = true AND role = 'STUDENT'
      ORDER BY cached_points DESC, created_at ASC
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


-- ════════════════════════════════════════════════════════════════════════════
-- 2. WEEKLY LEADERBOARD (FIX #3: LEFT JOIN includes 0-point users)
-- ════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.get_weekly_leaderboard(
  p_limit  INTEGER DEFAULT 50,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  rank          BIGINT,
  user_id       UUID,
  full_name     TEXT,
  avatar_url    TEXT,
  weekly_points BIGINT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ranked.* FROM (
    SELECT
      ROW_NUMBER() OVER (
        ORDER BY COALESCE(w.weekly_points, 0) DESC, u.created_at ASC
      ) AS rank,
      u.id          AS user_id,
      u.full_name,
      u.avatar_url,
      COALESCE(w.weekly_points, 0) AS weekly_points
    FROM users u
    LEFT JOIN LATERAL (
      SELECT SUM(pt.amount) FILTER (WHERE pt.amount > 0) AS weekly_points
      FROM points_transaction pt
      WHERE pt.user_id = u.id
        AND pt.created_at >= date_trunc('week', CURRENT_DATE)
    ) w ON true
    WHERE u.is_active = true
      AND u.role = 'STUDENT'
  ) ranked
  ORDER BY ranked.rank
  LIMIT p_limit
  OFFSET p_offset;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 3. MONTHLY LEADERBOARD (FIX #3: LEFT JOIN includes 0-point users)
-- ════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.get_monthly_leaderboard(
  p_limit  INTEGER DEFAULT 50,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  rank           BIGINT,
  user_id        UUID,
  full_name      TEXT,
  avatar_url     TEXT,
  monthly_points BIGINT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ranked.* FROM (
    SELECT
      ROW_NUMBER() OVER (
        ORDER BY COALESCE(m.monthly_points, 0) DESC, u.created_at ASC
      ) AS rank,
      u.id          AS user_id,
      u.full_name,
      u.avatar_url,
      COALESCE(m.monthly_points, 0) AS monthly_points
    FROM users u
    LEFT JOIN LATERAL (
      SELECT SUM(pt.amount) FILTER (WHERE pt.amount > 0) AS monthly_points
      FROM points_transaction pt
      WHERE pt.user_id = u.id
        AND pt.created_at >= date_trunc('month', CURRENT_DATE)
    ) m ON true
    WHERE u.is_active = true
      AND u.role = 'STUDENT'
  ) ranked
  ORDER BY ranked.rank
  LIMIT p_limit
  OFFSET p_offset;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 4. USER RANK (FIX #2: tie-break matches leaderboard order exactly)
-- ════════════════════════════════════════════════════════════════════════════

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
  _user_points     INTEGER;
  _user_created_at TIMESTAMPTZ;
  _rank            BIGINT;
  _total_users     BIGINT;
BEGIN
  -- Get user's points AND created_at (for tie-break)
  SELECT cached_points, created_at INTO _user_points, _user_created_at
  FROM users WHERE id = p_user_id AND is_active = true;

  IF _user_points IS NULL THEN
    RETURN jsonb_build_object('error', 'User not found');
  END IF;

  -- FIX #2: Rank with same tie-break as leaderboard:
  -- (cached_points DESC, created_at ASC)
  -- Users ranked above = more points OR same points but earlier signup
  SELECT COUNT(*) + 1 INTO _rank
  FROM users
  WHERE is_active = true
    AND role = 'STUDENT'
    AND (
      cached_points > _user_points
      OR (cached_points = _user_points AND created_at < _user_created_at)
    );

  -- Total active students
  SELECT COUNT(*) INTO _total_users
  FROM users
  WHERE is_active = true AND role = 'STUDENT';

  RETURN jsonb_build_object(
    'rank',          _rank,
    'total_users',   _total_users,
    'percentile',    ROUND(100.0 * (1.0 - (_rank::NUMERIC / GREATEST(_total_users, 1))), 1),
    'cached_points', _user_points
  );
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 5. LEVEL SYSTEM (unchanged — already correct)
-- ════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.calculate_level(p_points INTEGER)
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_points >= 50000 THEN 10
    WHEN p_points >= 25000 THEN 9
    WHEN p_points >= 12000 THEN 8
    WHEN p_points >= 6000  THEN 7
    WHEN p_points >= 3000  THEN 6
    WHEN p_points >= 1500  THEN 5
    WHEN p_points >= 700   THEN 4
    WHEN p_points >= 300   THEN 3
    WHEN p_points >= 100   THEN 2
    ELSE 1
  END;
$$;

CREATE OR REPLACE FUNCTION public.get_level_threshold(p_level INTEGER)
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_level
    WHEN 1  THEN 0
    WHEN 2  THEN 100
    WHEN 3  THEN 300
    WHEN 4  THEN 700
    WHEN 5  THEN 1500
    WHEN 6  THEN 3000
    WHEN 7  THEN 6000
    WHEN 8  THEN 12000
    WHEN 9  THEN 25000
    WHEN 10 THEN 50000
    ELSE 0
  END;
$$;

CREATE OR REPLACE FUNCTION public.get_user_level(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _points         INTEGER;
  _level          INTEGER;
  _current_min    INTEGER;
  _next_min       INTEGER;
  _progress       NUMERIC;
BEGIN
  SELECT cached_points INTO _points
  FROM users WHERE id = p_user_id;

  IF _points IS NULL THEN
    RETURN jsonb_build_object('error', 'User not found');
  END IF;

  _level := public.calculate_level(_points);
  _current_min := public.get_level_threshold(_level);

  IF _level >= 10 THEN
    RETURN jsonb_build_object(
      'level', _level,
      'current_points', _points,
      'level_min_points', _current_min,
      'next_level_points', NULL,
      'progress_pct', 100.0,
      'is_max_level', true
    );
  END IF;

  _next_min := public.get_level_threshold(_level + 1);
  _progress := ROUND(
    100.0 * (_points - _current_min)::NUMERIC / GREATEST(_next_min - _current_min, 1),
    1
  );

  RETURN jsonb_build_object(
    'level', _level,
    'current_points', _points,
    'level_min_points', _current_min,
    'next_level_points', _next_min,
    'points_to_next', _next_min - _points,
    'progress_pct', _progress,
    'is_max_level', false
  );
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 6. AUTO-UPDATE LEVEL ON POINTS CHANGE (unchanged)
-- ════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.sync_user_level()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.cached_points IS DISTINCT FROM OLD.cached_points THEN
    NEW.level := public.calculate_level(NEW.cached_points);
  END IF;
  RETURN NEW;
END;
$$;

-- Drop + recreate to avoid "trigger already exists" on re-run
DROP TRIGGER IF EXISTS trg_sync_user_level ON users;
CREATE TRIGGER trg_sync_user_level
  BEFORE UPDATE OF cached_points ON users
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_user_level();


-- ════════════════════════════════════════════════════════════════════════════
-- 7. ADVANCED BADGE TRIGGERS (FIX #4 + #5)
-- ════════════════════════════════════════════════════════════════════════════
-- FIX #4: Pre-compute stats, then only loop badges matching relevant types
-- FIX #5: criteria_value IS the percentile threshold directly

CREATE OR REPLACE FUNCTION public.check_and_award_badges(
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user               RECORD;
  _completed_tasks    INTEGER;
  _campaigns_completed INTEGER;
  _max_post_likes     INTEGER;
  _rank_data          JSONB;
  _percentile         NUMERIC;
  _badge              RECORD;
  _newly_earned       TEXT[] := '{}';
  _met                BOOLEAN;
  -- FIX #7: Track which criteria types have un-earned badges
  _needed_types       TEXT[];
BEGIN
  -- Get user stats in one query
  SELECT cached_points, streak_days INTO _user
  FROM users WHERE id = p_user_id;

  IF _user IS NULL THEN RETURN '{"badges_earned":[]}'::jsonb; END IF;

  -- FIX #7: First discover WHICH criteria_types have un-earned badges
  -- This avoids computing expensive stats (campaigns, post_likes, rank)
  -- when no badges of that type exist or all are already earned.
  SELECT array_agg(DISTINCT b.criteria_type) INTO _needed_types
  FROM badge b
  WHERE NOT EXISTS (
    SELECT 1 FROM user_badge ub
    WHERE ub.user_id = p_user_id AND ub.badge_id = b.id
  );

  -- Early exit: user has all existing badges
  IF _needed_types IS NULL THEN
    RETURN '{"badges_earned":[]}'::jsonb;
  END IF;

  -- Only compute stats for criteria types that have un-earned badges
  _completed_tasks := 0;
  _campaigns_completed := 0;
  _max_post_likes := 0;
  _percentile := 0;

  IF 'tasks_completed' = ANY(_needed_types) THEN
    SELECT COUNT(*) INTO _completed_tasks
    FROM enrollment WHERE user_id = p_user_id AND status = 'COMPLETED';
  END IF;

  IF 'campaigns_completed' = ANY(_needed_types) THEN
    SELECT COUNT(DISTINCT t.campaign_id) INTO _campaigns_completed
    FROM enrollment e
    JOIN task t ON t.id = e.task_id
    WHERE e.user_id = p_user_id AND e.status = 'COMPLETED';
  END IF;

  IF 'post_likes' = ANY(_needed_types) THEN
    SELECT COALESCE(MAX(p.likes_count), 0) INTO _max_post_likes
    FROM post p WHERE p.user_id = p_user_id;
  END IF;

  IF 'leaderboard_pct' = ANY(_needed_types) THEN
    _rank_data := public.get_user_rank(p_user_id);
    _percentile := COALESCE((_rank_data ->> 'percentile')::NUMERIC, 0);
  END IF;

  -- Loop only un-earned badges with needed criteria types
  FOR _badge IN
    SELECT b.*
    FROM badge b
    WHERE b.criteria_type = ANY(_needed_types)
      AND NOT EXISTS (
        SELECT 1 FROM user_badge ub
        WHERE ub.user_id = p_user_id AND ub.badge_id = b.id
      )
  LOOP
    _met := false;

    CASE _badge.criteria_type
      WHEN 'tasks_completed'     THEN _met := _completed_tasks >= _badge.criteria_value;
      WHEN 'streak_days'         THEN _met := _user.streak_days >= _badge.criteria_value;
      WHEN 'total_points'        THEN _met := _user.cached_points >= _badge.criteria_value;
      WHEN 'leaderboard_pct'     THEN _met := _percentile >= _badge.criteria_value;
      WHEN 'post_likes'          THEN _met := _max_post_likes >= _badge.criteria_value;
      WHEN 'campaigns_completed' THEN _met := _campaigns_completed >= _badge.criteria_value;
      ELSE _met := false;
    END CASE;

    IF _met THEN
      IF public.award_badge_atomic(p_user_id, _badge.id) THEN
        _newly_earned := array_append(_newly_earned, _badge.name);
      END IF;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('badges_earned', to_jsonb(_newly_earned));
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 8. USER STATS AGGREGATE (FIX #6: CTE-based, fewer queries)
-- ════════════════════════════════════════════════════════════════════════════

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
  -- FIX #6: Single CTE query for all enrollment/submission/badge counts
  WITH stats AS (
    SELECT
      u.id,
      u.full_name,
      u.avatar_url,
      u.cached_points,
      u.level,
      u.streak_days,
      (SELECT COUNT(*) FROM user_badge WHERE user_id = u.id)          AS badge_count,
      (SELECT COUNT(*) FROM enrollment WHERE user_id = u.id)          AS tasks_enrolled,
      (SELECT COUNT(*) FROM enrollment
       WHERE user_id = u.id AND status = 'COMPLETED')                 AS tasks_completed,
      (SELECT COUNT(*) FROM submission s
       JOIN enrollment e ON e.id = s.enrollment_id
       WHERE e.user_id = u.id AND s.status = 'PENDING')              AS pending_submissions
    FROM users u
    WHERE u.id = p_user_id
  )
  SELECT jsonb_build_object(
    'user_id',             s.id,
    'full_name',           s.full_name,
    'avatar_url',          s.avatar_url,
    'cached_points',       s.cached_points,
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


-- ════════════════════════════════════════════════════════════════════════════
-- 9. PERFORMANCE INDEXES
-- ════════════════════════════════════════════════════════════════════════════

CREATE INDEX IF NOT EXISTS idx_points_tx_created_user
  ON points_transaction (created_at, user_id)
  WHERE amount > 0;

CREATE INDEX IF NOT EXISTS idx_users_leaderboard
  ON users (cached_points DESC, created_at ASC)
  WHERE is_active = true AND role = 'STUDENT';

CREATE INDEX IF NOT EXISTS idx_enrollment_user_completed
  ON enrollment (user_id)
  WHERE status = 'COMPLETED';

CREATE INDEX IF NOT EXISTS idx_post_user_likes
  ON post (user_id, likes_count DESC);

-- Badge check optimization: quickly find un-earned badges
CREATE INDEX IF NOT EXISTS idx_user_badge_user
  ON user_badge (user_id, badge_id);


-- ════════════════════════════════════════════════════════════════════════════
-- 10. GRANTS
-- ════════════════════════════════════════════════════════════════════════════

GRANT EXECUTE ON FUNCTION public.get_leaderboard          TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_weekly_leaderboard    TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_monthly_leaderboard   TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_user_rank             TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_user_level            TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_user_stats            TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.calculate_level           TO authenticated, service_role;


-- ============================================================================
-- END OF STEP 6 — GAMIFICATION & LEADERBOARD (FIXED)
-- ============================================================================
--
-- FRONTEND USAGE:
--
--   const { data } = await supabase.rpc('get_leaderboard', { p_limit: 50, p_offset: 0 });
--   const { data } = await supabase.rpc('get_weekly_leaderboard', { p_limit: 20 });
--   const { data } = await supabase.rpc('get_monthly_leaderboard', { p_limit: 20 });
--   const { data } = await supabase.rpc('get_user_rank', { p_user_id: userId });
--   const { data } = await supabase.rpc('get_user_level', { p_user_id: userId });
--   const { data } = await supabase.rpc('get_user_stats', { p_user_id: userId });
--
-- ============================================================================
