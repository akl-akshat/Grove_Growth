-- ============================================================================
-- GROVE GROWTH — Gamification & Leaderboard System
-- Step 6: Leaderboard, Rank, Levels, Advanced Badges, Performance
-- ============================================================================
-- Builds on existing schema (001) and RPC functions (005).
-- All functions are read-only or extend existing patterns.
-- ============================================================================


-- ════════════════════════════════════════════════════════════════════════════
-- 1. LEADERBOARD — ALL-TIME
-- ════════════════════════════════════════════════════════════════════════════
-- Uses cached_points index (idx_users_cached_points) for zero-cost sorting.
-- Returns ranked users with ROW_NUMBER, supports pagination via limit/offset.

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
  SELECT
    ROW_NUMBER() OVER (ORDER BY u.cached_points DESC, u.created_at ASC) AS rank,
    u.id          AS user_id,
    u.full_name,
    u.avatar_url,
    c.name        AS college_name,
    u.cached_points,
    u.level,
    COALESCE(b.cnt, 0) AS badge_count
  FROM users u
  LEFT JOIN college c ON c.id = u.college_id
  LEFT JOIN LATERAL (
    SELECT COUNT(*) AS cnt FROM user_badge WHERE user_id = u.id
  ) b ON true
  WHERE u.is_active = true
    AND u.role = 'STUDENT'
  ORDER BY u.cached_points DESC, u.created_at ASC
  LIMIT p_limit
  OFFSET p_offset;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 2. WEEKLY LEADERBOARD
-- ════════════════════════════════════════════════════════════════════════════
-- Points earned in the current ISO week only.
-- Uses points_transaction.created_at index for efficient filtering.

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
  WITH weekly AS (
    SELECT
      pt.user_id,
      SUM(pt.amount) FILTER (WHERE pt.amount > 0) AS weekly_points
    FROM points_transaction pt
    WHERE pt.created_at >= date_trunc('week', CURRENT_DATE)
    GROUP BY pt.user_id
  )
  SELECT
    ROW_NUMBER() OVER (ORDER BY w.weekly_points DESC) AS rank,
    u.id          AS user_id,
    u.full_name,
    u.avatar_url,
    COALESCE(w.weekly_points, 0) AS weekly_points
  FROM weekly w
  JOIN users u ON u.id = w.user_id AND u.is_active = true AND u.role = 'STUDENT'
  ORDER BY w.weekly_points DESC
  LIMIT p_limit
  OFFSET p_offset;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 3. MONTHLY LEADERBOARD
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
  WITH monthly AS (
    SELECT
      pt.user_id,
      SUM(pt.amount) FILTER (WHERE pt.amount > 0) AS monthly_points
    FROM points_transaction pt
    WHERE pt.created_at >= date_trunc('month', CURRENT_DATE)
    GROUP BY pt.user_id
  )
  SELECT
    ROW_NUMBER() OVER (ORDER BY m.monthly_points DESC) AS rank,
    u.id          AS user_id,
    u.full_name,
    u.avatar_url,
    COALESCE(m.monthly_points, 0) AS monthly_points
  FROM monthly m
  JOIN users u ON u.id = m.user_id AND u.is_active = true AND u.role = 'STUDENT'
  ORDER BY m.monthly_points DESC
  LIMIT p_limit
  OFFSET p_offset;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 4. USER RANK
-- ════════════════════════════════════════════════════════════════════════════
-- Returns the user's rank and total student count.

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
  _user_points   INTEGER;
  _rank          BIGINT;
  _total_users   BIGINT;
BEGIN
  -- Get user's points
  SELECT cached_points INTO _user_points
  FROM users WHERE id = p_user_id AND is_active = true;

  IF _user_points IS NULL THEN
    RETURN jsonb_build_object('error', 'User not found');
  END IF;

  -- Rank = count of users with MORE points + 1
  -- This is O(index scan) on idx_users_cached_points
  SELECT COUNT(*) + 1 INTO _rank
  FROM users
  WHERE cached_points > _user_points
    AND is_active = true
    AND role = 'STUDENT';

  -- Total active students
  SELECT COUNT(*) INTO _total_users
  FROM users
  WHERE is_active = true AND role = 'STUDENT';

  RETURN jsonb_build_object(
    'rank',        _rank,
    'total_users', _total_users,
    'percentile',  ROUND(100.0 * (1.0 - (_rank::NUMERIC / GREATEST(_total_users, 1))), 1),
    'cached_points', _user_points
  );
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 5. LEVEL SYSTEM
-- ════════════════════════════════════════════════════════════════════════════
-- Levels are purely points-based thresholds.
-- Also returns progress % toward next level.

-- Level thresholds table (computed, not stored):
--   Level 1:   0 – 99
--   Level 2:   100 – 299
--   Level 3:   300 – 699
--   Level 4:   700 – 1499
--   Level 5:   1500 – 2999
--   Level 6:   3000 – 5999
--   Level 7:   6000 – 11999
--   Level 8:   12000 – 24999
--   Level 9:   25000 – 49999
--   Level 10:  50000+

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
    -- Max level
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
-- 6. AUTO-UPDATE LEVEL ON POINTS CHANGE
-- ════════════════════════════════════════════════════════════════════════════
-- Trigger: whenever cached_points changes, recalculate level.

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

CREATE TRIGGER trg_sync_user_level
  BEFORE UPDATE OF cached_points ON users
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_user_level();


-- ════════════════════════════════════════════════════════════════════════════
-- 7. ADVANCED BADGE TRIGGERS — Extended Criteria
-- ════════════════════════════════════════════════════════════════════════════
-- Replaces the check_and_award_badges from 005 with extended criteria:
--   tasks_completed, streak_days, total_points (existing)
--   + leaderboard_pct, post_likes, campaigns_completed (NEW)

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
BEGIN
  -- Get user stats (single query)
  SELECT cached_points, streak_days INTO _user
  FROM users WHERE id = p_user_id;

  IF _user IS NULL THEN RETURN '{"badges_earned":[]}'::jsonb; END IF;

  -- Count completed tasks
  SELECT COUNT(*) INTO _completed_tasks
  FROM enrollment
  WHERE user_id = p_user_id AND status = 'COMPLETED';

  -- Count distinct completed campaigns
  SELECT COUNT(DISTINCT t.campaign_id) INTO _campaigns_completed
  FROM enrollment e
  JOIN task t ON t.id = e.task_id
  WHERE e.user_id = p_user_id AND e.status = 'COMPLETED';

  -- Max likes on any single post by this user
  SELECT COALESCE(MAX(p.likes_count), 0) INTO _max_post_likes
  FROM post p
  WHERE p.user_id = p_user_id;

  -- Get rank percentile
  _rank_data := public.get_user_rank(p_user_id);
  _percentile := COALESCE((_rank_data ->> 'percentile')::NUMERIC, 0);

  -- Check each badge
  FOR _badge IN SELECT * FROM badge LOOP
    _met := false;

    CASE _badge.criteria_type
      WHEN 'tasks_completed'     THEN _met := _completed_tasks >= _badge.criteria_value;
      WHEN 'streak_days'         THEN _met := _user.streak_days >= _badge.criteria_value;
      WHEN 'total_points'        THEN _met := _user.cached_points >= _badge.criteria_value;
      WHEN 'leaderboard_pct'     THEN _met := _percentile >= (100 - _badge.criteria_value);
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
-- 8. USER STATS AGGREGATE — Single call for dashboard
-- ════════════════════════════════════════════════════════════════════════════
-- Returns everything the student dashboard needs in one query.

CREATE OR REPLACE FUNCTION public.get_user_stats(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user     RECORD;
  _rank     JSONB;
  _level    JSONB;
  _badges   BIGINT;
  _tasks_completed BIGINT;
  _tasks_enrolled  BIGINT;
  _pending_subs    BIGINT;
BEGIN
  -- User basics
  SELECT id, full_name, avatar_url, cached_points, level, streak_days
  INTO _user FROM users WHERE id = p_user_id;

  IF _user IS NULL THEN
    RETURN jsonb_build_object('error', 'User not found');
  END IF;

  -- Rank
  _rank := public.get_user_rank(p_user_id);

  -- Level details
  _level := public.get_user_level(p_user_id);

  -- Badge count
  SELECT COUNT(*) INTO _badges FROM user_badge WHERE user_id = p_user_id;

  -- Task stats
  SELECT COUNT(*) INTO _tasks_enrolled FROM enrollment WHERE user_id = p_user_id;
  SELECT COUNT(*) INTO _tasks_completed FROM enrollment
    WHERE user_id = p_user_id AND status = 'COMPLETED';

  -- Pending submissions
  SELECT COUNT(*) INTO _pending_subs
  FROM submission s
  JOIN enrollment e ON e.id = s.enrollment_id
  WHERE e.user_id = p_user_id AND s.status = 'PENDING';

  RETURN jsonb_build_object(
    'user_id',           _user.id,
    'full_name',         _user.full_name,
    'avatar_url',        _user.avatar_url,
    'cached_points',     _user.cached_points,
    'streak_days',       _user.streak_days,
    'rank',              _rank,
    'level',             _level,
    'badge_count',       _badges,
    'tasks_enrolled',    _tasks_enrolled,
    'tasks_completed',   _tasks_completed,
    'pending_submissions', _pending_subs
  );
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 9. PERFORMANCE INDEXES
-- ════════════════════════════════════════════════════════════════════════════
-- Ensure leaderboard and time-based queries stay fast.

-- For weekly/monthly leaderboard (filter by created_at + group by user_id)
CREATE INDEX IF NOT EXISTS idx_points_tx_created_user
  ON points_transaction (created_at, user_id)
  WHERE amount > 0;

-- For leaderboard (active students sorted by points)
CREATE INDEX IF NOT EXISTS idx_users_leaderboard
  ON users (cached_points DESC, created_at ASC)
  WHERE is_active = true AND role = 'STUDENT';

-- For counting completed tasks per user
CREATE INDEX IF NOT EXISTS idx_enrollment_user_completed
  ON enrollment (user_id)
  WHERE status = 'COMPLETED';

-- For post likes badge check
CREATE INDEX IF NOT EXISTS idx_post_user_likes
  ON post (user_id, likes_count DESC);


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
-- END OF STEP 6 — GAMIFICATION & LEADERBOARD
-- ============================================================================
--
-- FRONTEND USAGE:
--
--   // All-time leaderboard
--   const { data } = await supabase.rpc('get_leaderboard', { p_limit: 50, p_offset: 0 });
--
--   // Weekly leaderboard
--   const { data } = await supabase.rpc('get_weekly_leaderboard', { p_limit: 20 });
--
--   // Monthly leaderboard
--   const { data } = await supabase.rpc('get_monthly_leaderboard', { p_limit: 20 });
--
--   // Get user's rank
--   const { data } = await supabase.rpc('get_user_rank', { p_user_id: userId });
--   // → { rank: 5, total_users: 200, percentile: 97.5, cached_points: 1200 }
--
--   // Get user's level info
--   const { data } = await supabase.rpc('get_user_level', { p_user_id: userId });
--   // → { level: 4, current_points: 850, next_level_points: 1500,
--   //     points_to_next: 650, progress_pct: 18.8 }
--
--   // Dashboard stats (one call replaces 5+ queries)
--   const { data } = await supabase.rpc('get_user_stats', { p_user_id: userId });
--
-- ============================================================================
