-- ============================================================================
-- GROVE GROWTH — Final Integration & Consistency Checks
-- Step 8: End-to-end validation, test helpers, frontend-ready views
-- ============================================================================
-- This migration:
--   1. Creates test helper functions (dev only)
--   2. Validates referential integrity across all tables
--   3. Creates frontend-ready materialized views / helpers
--   4. Adds final consistency safeguards
-- ============================================================================


-- ════════════════════════════════════════════════════════════════════════════
-- 1. SYSTEM HEALTH CHECK — validates entire schema integrity
-- ════════════════════════════════════════════════════════════════════════════
-- Returns a JSON report of all system health checks.
-- Call periodically from admin dashboard or pg_cron.

CREATE OR REPLACE FUNCTION public.system_health_check()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _result         JSONB := '{}';
  _orphan_subs    BIGINT;
  _orphan_enroll  BIGINT;
  _pts_desync     BIGINT;
  _level_desync   BIGINT;
  _dup_badges     BIGINT;
  _stale_pending  BIGINT;
BEGIN
  -- Check 1: Orphaned submissions (enrollment deleted but submission remains)
  SELECT COUNT(*) INTO _orphan_subs
  FROM submission s
  WHERE NOT EXISTS (SELECT 1 FROM enrollment e WHERE e.id = s.enrollment_id);

  -- Check 2: Orphaned enrollments (task or user deleted)
  SELECT COUNT(*) INTO _orphan_enroll
  FROM enrollment e
  WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = e.user_id)
     OR NOT EXISTS (SELECT 1 FROM task t WHERE t.id = e.task_id);

  -- Check 3: Points desync (cached_points != sum of transactions)
  SELECT COUNT(*) INTO _pts_desync
  FROM users u
  WHERE u.cached_points != COALESCE(
    (SELECT SUM(pt.amount) FROM points_transaction pt WHERE pt.user_id = u.id),
    0
  );

  -- Check 4: Level desync (level != calculated from points)
  SELECT COUNT(*) INTO _level_desync
  FROM users u
  WHERE u.level != public.calculate_level(u.cached_points);

  -- Check 5: Duplicate badges (should not happen with ON CONFLICT)
  SELECT COUNT(*) - COUNT(DISTINCT (user_id, badge_id)) INTO _dup_badges
  FROM user_badge;

  -- Check 6: Stale pending submissions (older than 30 days)
  SELECT COUNT(*) INTO _stale_pending
  FROM submission s
  WHERE s.status = 'PENDING'
    AND s.submitted_at < now() - INTERVAL '30 days';

  _result := jsonb_build_object(
    'timestamp',           now(),
    'orphaned_submissions', _orphan_subs,
    'orphaned_enrollments', _orphan_enroll,
    'points_desync_users',  _pts_desync,
    'level_desync_users',   _level_desync,
    'duplicate_badges',     _dup_badges,
    'stale_pending_submissions', _stale_pending,
    'all_healthy', (
      _orphan_subs = 0
      AND _orphan_enroll = 0
      AND _pts_desync = 0
      AND _level_desync = 0
      AND _dup_badges = 0
    )
  );

  RETURN _result;
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 2. POINTS RECONCILIATION — fix any desync
-- ════════════════════════════════════════════════════════════════════════════
-- Recalculates cached_points and level from points_transaction source of truth.
-- Safe to run at any time — idempotent.

CREATE OR REPLACE FUNCTION public.reconcile_user_points(
  p_user_id UUID DEFAULT NULL  -- NULL = reconcile ALL users
)
RETURNS INTEGER  -- number of users fixed
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _fixed INTEGER;
BEGIN
  UPDATE users u
  SET
    cached_points = COALESCE(actual.total, 0),
    level = public.calculate_level(COALESCE(actual.total, 0))
  FROM (
    SELECT
      u2.id AS user_id,
      COALESCE(SUM(pt.amount), 0)::INTEGER AS total
    FROM users u2
    LEFT JOIN points_transaction pt ON pt.user_id = u2.id
    WHERE (p_user_id IS NULL OR u2.id = p_user_id)
    GROUP BY u2.id
  ) actual
  WHERE u.id = actual.user_id
    AND (
      u.cached_points != actual.total
      OR u.level != public.calculate_level(actual.total)
    );

  GET DIAGNOSTICS _fixed = ROW_COUNT;
  RETURN _fixed;
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 3. FULL WORKFLOW TEST SCENARIO FUNCTION
-- ════════════════════════════════════════════════════════════════════════════
-- Validates the complete flow:
--   task → enroll → submit → review → points → badge → notification
-- Returns step-by-step results. Use for integration testing.
-- NOTE: This creates real data — use only in dev/staging environments.

CREATE OR REPLACE FUNCTION public.test_full_workflow(
  p_student_id  UUID,  -- existing verified student
  p_admin_id    UUID,  -- existing admin
  p_task_id     UUID   -- existing active task
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _enrollment_id  UUID;
  _submission_id  UUID;
  _review_result  JSONB;
  _badge_result   JSONB;
  _report         JSONB := '{}'::jsonb;
  _pts_before     INTEGER;
  _pts_after      INTEGER;
  _level_before   INTEGER;
  _level_after    INTEGER;
  _notif_count_before BIGINT;
  _notif_count_after  BIGINT;
BEGIN
  -- Snapshot before
  SELECT cached_points, level INTO _pts_before, _level_before
  FROM users WHERE id = p_student_id;

  SELECT COUNT(*) INTO _notif_count_before
  FROM notification WHERE user_id = p_student_id;

  -- Step 1: Enroll
  INSERT INTO enrollment (user_id, task_id, status)
  VALUES (p_student_id, p_task_id, 'ENROLLED')
  RETURNING id INTO _enrollment_id;

  _report := _report || jsonb_build_object(
    'step_1_enroll', jsonb_build_object('enrollment_id', _enrollment_id, 'status', 'OK')
  );

  -- Step 2: Submit (URL type as test)
  INSERT INTO submission (enrollment_id, link_url, status)
  VALUES (_enrollment_id, 'https://example.com/proof', 'PENDING')
  RETURNING id INTO _submission_id;

  _report := _report || jsonb_build_object(
    'step_2_submit', jsonb_build_object('submission_id', _submission_id, 'status', 'OK')
  );

  -- Step 3: Review (approve)
  _review_result := public.review_submission_atomic(
    _submission_id, p_admin_id, 'APPROVED', 'Test approval'
  );

  _report := _report || jsonb_build_object(
    'step_3_review', _review_result
  );

  -- Step 4: Check points updated
  SELECT cached_points, level INTO _pts_after, _level_after
  FROM users WHERE id = p_student_id;

  _report := _report || jsonb_build_object(
    'step_4_points', jsonb_build_object(
      'before', _pts_before,
      'after', _pts_after,
      'delta', _pts_after - _pts_before,
      'level_before', _level_before,
      'level_after', _level_after
    )
  );

  -- Step 5: Check badge awards
  _badge_result := public.check_and_award_badges(p_student_id);

  _report := _report || jsonb_build_object(
    'step_5_badges', _badge_result
  );

  -- Step 6: Check notifications created
  SELECT COUNT(*) INTO _notif_count_after
  FROM notification WHERE user_id = p_student_id;

  _report := _report || jsonb_build_object(
    'step_6_notifications', jsonb_build_object(
      'before', _notif_count_before,
      'after', _notif_count_after,
      'new_notifications', _notif_count_after - _notif_count_before
    )
  );

  -- Final: run health check
  _report := _report || jsonb_build_object(
    'step_7_health_check', public.system_health_check()
  );

  RETURN _report;
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 4. ADMIN DASHBOARD STATS
-- ════════════════════════════════════════════════════════════════════════════
-- Single RPC for the admin dashboard overview.

CREATE OR REPLACE FUNCTION public.get_admin_dashboard_stats()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _result JSONB;
BEGIN
  -- Verify caller is admin
  IF NOT EXISTS (
    SELECT 1 FROM users WHERE id = auth.uid() AND role = 'ADMIN'
  ) THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  SELECT jsonb_build_object(
    'total_students',       (SELECT COUNT(*) FROM users WHERE role = 'STUDENT' AND is_active = true),
    'pending_verifications',(SELECT COUNT(*) FROM users WHERE verification_status = 'PENDING'),
    'active_campaigns',     (SELECT COUNT(*) FROM campaign WHERE status = 'ACTIVE'),
    'active_tasks',         (SELECT COUNT(*) FROM task WHERE status = 'ACTIVE'),
    'pending_submissions',  (SELECT COUNT(*) FROM submission WHERE status = 'PENDING'),
    'total_enrollments',    (SELECT COUNT(*) FROM enrollment),
    'total_points_awarded', (SELECT COALESCE(SUM(amount), 0) FROM points_transaction WHERE amount > 0),
    'total_rewards_redeemed',(SELECT COUNT(*) FROM redemption),
    'total_badges_awarded', (SELECT COUNT(*) FROM user_badge),
    'avg_points_per_student',(SELECT ROUND(AVG(cached_points)) FROM users WHERE role = 'STUDENT' AND is_active = true)
  ) INTO _result;

  RETURN _result;
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 5. TASK DETAIL WITH STATS — for campaign/task management
-- ════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.get_task_detail(p_task_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'task', row_to_json(t),
    'enrollment_count',     (SELECT COUNT(*) FROM enrollment WHERE task_id = p_task_id),
    'completed_count',      (SELECT COUNT(*) FROM enrollment WHERE task_id = p_task_id AND status = 'COMPLETED'),
    'pending_submissions',  (
      SELECT COUNT(*) FROM submission s
      JOIN enrollment e ON e.id = s.enrollment_id
      WHERE e.task_id = p_task_id AND s.status = 'PENDING'
    ),
    'approved_submissions', (
      SELECT COUNT(*) FROM submission s
      JOIN enrollment e ON e.id = s.enrollment_id
      WHERE e.task_id = p_task_id AND s.status = 'APPROVED'
    ),
    'capacity_remaining', CASE
      WHEN t.max_capacity IS NOT NULL
      THEN t.max_capacity - (SELECT COUNT(*) FROM enrollment WHERE task_id = p_task_id)
      ELSE NULL
    END
  ) INTO _result
  FROM task t
  WHERE t.id = p_task_id;

  IF _result IS NULL THEN
    RETURN jsonb_build_object('error', 'Task not found');
  END IF;

  RETURN _result;
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 6. FRONTEND-READY RPC RESPONSE TYPES
-- ════════════════════════════════════════════════════════════════════════════
-- Document expected response shapes for frontend integration.

COMMENT ON FUNCTION public.get_leaderboard IS
  'Returns: [{rank, user_id, full_name, avatar_url, college_name, cached_points, level, badge_count}]';

COMMENT ON FUNCTION public.get_user_stats IS
  'Returns: {user_id, full_name, avatar_url, cached_points, streak_days, rank:{rank,total_users,percentile}, level:{level,progress_pct,...}, badge_count, tasks_enrolled, tasks_completed, pending_submissions}';

COMMENT ON FUNCTION public.get_user_notifications IS
  'Returns: [{id, type, title, message, reference_id, reference_type, is_read, created_at}]';

COMMENT ON FUNCTION public.get_admin_dashboard_stats IS
  'Returns: {total_students, pending_verifications, active_campaigns, active_tasks, pending_submissions, ...}';


-- ════════════════════════════════════════════════════════════════════════════
-- 7. GRANTS
-- ════════════════════════════════════════════════════════════════════════════

GRANT EXECUTE ON FUNCTION public.system_health_check      TO service_role;
GRANT EXECUTE ON FUNCTION public.reconcile_user_points    TO service_role;
GRANT EXECUTE ON FUNCTION public.test_full_workflow       TO service_role;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_stats TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_task_detail          TO authenticated, service_role;


-- ============================================================================
-- END OF STEP 8 — FINAL INTEGRATION
-- ============================================================================
--
-- COMPLETE BACKEND ARCHITECTURE:
--
--   ┌─────────────────────────────────────────────────────────────────┐
--   │                     SUPABASE BACKEND                           │
--   ├─────────────────────────────────────────────────────────────────┤
--   │  001_schema.sql          → Tables, indexes, constraints        │
--   │  002_rls_policies.sql    → Row-Level Security + users_public   │
--   │  003_auth_design.sql     → Auth trigger, signup hardening      │
--   │  004_storage.sql         → File buckets + access policies      │
--   │  005_atomic_operations.sql → Transactional RPCs (FOR UPDATE)   │
--   │  006_gamification.sql    → Leaderboard, rank, levels, badges   │
--   │  007_notifications.sql   → Notification CRUD + realtime        │
--   │  008_integration.sql     → Health checks, admin stats, tests   │
--   ├─────────────────────────────────────────────────────────────────┤
--   │  Edge Functions:                                               │
--   │    enroll-in-task → submit-task → review-submission             │
--   │    redeem-reward → daily-checkin → spin-wheel                   │
--   └─────────────────────────────────────────────────────────────────┘
--
-- FRONTEND INTEGRATION CHECKLIST:
--
--   ✅ Student dashboard: supabase.rpc('get_user_stats')
--   ✅ Leaderboard page:  supabase.rpc('get_leaderboard')
--   ✅ Notifications:     supabase.rpc('get_user_notifications')
--   ✅ Unread badge:      supabase.rpc('get_unread_notification_count')
--   ✅ Task enrollment:   supabase.functions.invoke('enroll-in-task')
--   ✅ Task submission:   supabase.functions.invoke('submit-task')
--   ✅ Daily check-in:    supabase.functions.invoke('daily-checkin')
--   ✅ Spin wheel:        supabase.functions.invoke('spin-wheel')
--   ✅ Reward redeem:     supabase.functions.invoke('redeem-reward')
--   ✅ Admin dashboard:   supabase.rpc('get_admin_dashboard_stats')
--   ✅ Admin review:      supabase.functions.invoke('review-submission')
--   ✅ Task detail:       supabase.rpc('get_task_detail')
--   ✅ Realtime notifs:   supabase.channel().on('postgres_changes')
--
-- ============================================================================
