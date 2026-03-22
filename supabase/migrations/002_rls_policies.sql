-- ============================================================================
-- GROVE GROWTH — Row Level Security Policies
-- Step 2: RLS for ALL tables
-- ============================================================================
-- Prerequisite: 001_schema.sql must be applied first.
--
-- HELPER FUNCTION: get current user's role from the public.users table.
-- This is used by every policy to distinguish ADMIN from STUDENT.
-- ============================================================================

-- ────────────────────────────────────────────────────────────────────────────
-- HELPER: Get current user's role
-- ────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.users WHERE id = auth.uid();
$$;

-- Helper: Is current user an admin?
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'ADMIN'
  );
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- ENABLE RLS ON ALL TABLES
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE college            ENABLE ROW LEVEL SECURITY;
ALTER TABLE users              ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign           ENABLE ROW LEVEL SECURITY;
ALTER TABLE task               ENABLE ROW LEVEL SECURITY;
ALTER TABLE enrollment         ENABLE ROW LEVEL SECURITY;
ALTER TABLE submission         ENABLE ROW LEVEL SECURITY;
ALTER TABLE points_transaction ENABLE ROW LEVEL SECURITY;
ALTER TABLE badge              ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_badge         ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_checkin      ENABLE ROW LEVEL SECURITY;
ALTER TABLE spin_wheel_record  ENABLE ROW LEVEL SECURITY;
ALTER TABLE reward             ENABLE ROW LEVEL SECURITY;
ALTER TABLE redemption         ENABLE ROW LEVEL SECURITY;
ALTER TABLE post               ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_like          ENABLE ROW LEVEL SECURITY;
ALTER TABLE comment            ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification       ENABLE ROW LEVEL SECURITY;


-- ════════════════════════════════════════════════════════════════════════════
-- 1. COLLEGE
-- ════════════════════════════════════════════════════════════════════════════
-- Everyone can read active colleges (for registration dropdown).
-- Only admins can create/update/delete.

CREATE POLICY college_select_all ON college
  FOR SELECT USING (true);

CREATE POLICY college_admin_insert ON college
  FOR INSERT WITH CHECK (public.is_admin());

CREATE POLICY college_admin_update ON college
  FOR UPDATE USING (public.is_admin());

CREATE POLICY college_admin_delete ON college
  FOR DELETE USING (public.is_admin());


-- ════════════════════════════════════════════════════════════════════════════
-- 2. USERS
-- ════════════════════════════════════════════════════════════════════════════
-- Students can read all users (for leaderboard, community).
-- Students can update only their own row (profile edits) — but CANNOT change role.
-- Admins get full access.
-- Insert is handled by auth trigger (Step 3), not direct insert.

CREATE POLICY users_select_all ON users
  FOR SELECT USING (true);

-- FIX: Prevent role escalation — students can update own row but role must stay the same.
-- Admins can change anything.
CREATE POLICY users_update_own ON users
  FOR UPDATE USING (
    auth.uid() = id
    OR public.is_admin()
  )
  WITH CHECK (
    CASE
      WHEN public.is_admin() THEN true
      -- Non-admin: role must remain unchanged (prevents escalation)
      ELSE role = (SELECT u.role FROM public.users u WHERE u.id = auth.uid())
    END
  );

-- Only admins can delete users
CREATE POLICY users_admin_delete ON users
  FOR DELETE USING (public.is_admin());

-- Insert: allowed for new sign-ups (their own row) or admin
CREATE POLICY users_insert ON users
  FOR INSERT WITH CHECK (
    auth.uid() = id
    OR public.is_admin()
  );


-- ════════════════════════════════════════════════════════════════════════════
-- 3. CAMPAIGN
-- ════════════════════════════════════════════════════════════════════════════
-- Everyone can read campaigns (students browse active ones).
-- Only admins can create/update/delete.

CREATE POLICY campaign_select_all ON campaign
  FOR SELECT USING (true);

CREATE POLICY campaign_admin_insert ON campaign
  FOR INSERT WITH CHECK (public.is_admin());

CREATE POLICY campaign_admin_update ON campaign
  FOR UPDATE USING (public.is_admin());

CREATE POLICY campaign_admin_delete ON campaign
  FOR DELETE USING (public.is_admin());


-- ════════════════════════════════════════════════════════════════════════════
-- 4. TASK
-- ════════════════════════════════════════════════════════════════════════════
-- Everyone can read tasks (students browse available tasks).
-- Only admins can create/update/delete.

CREATE POLICY task_select_all ON task
  FOR SELECT USING (true);

CREATE POLICY task_admin_insert ON task
  FOR INSERT WITH CHECK (public.is_admin());

CREATE POLICY task_admin_update ON task
  FOR UPDATE USING (public.is_admin());

CREATE POLICY task_admin_delete ON task
  FOR DELETE USING (public.is_admin());


-- ════════════════════════════════════════════════════════════════════════════
-- 5. ENROLLMENT
-- ════════════════════════════════════════════════════════════════════════════
-- Students can see their own enrollments.
-- Students can insert their own enrollments (enroll themselves).
-- Admins can see all enrollments.
-- Only admins or Edge Functions can update enrollment status.

CREATE POLICY enrollment_select ON enrollment
  FOR SELECT USING (
    auth.uid() = user_id
    OR public.is_admin()
  );

CREATE POLICY enrollment_insert_own ON enrollment
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
  );

CREATE POLICY enrollment_update ON enrollment
  FOR UPDATE USING (
    public.is_admin()
  );

CREATE POLICY enrollment_admin_delete ON enrollment
  FOR DELETE USING (public.is_admin());


-- ════════════════════════════════════════════════════════════════════════════
-- 6. SUBMISSION
-- ════════════════════════════════════════════════════════════════════════════
-- Students can see their own submissions (via enrollment ownership).
-- Students can insert submissions ONLY for enrollments they own.
-- Only admins can update (review) submissions.
-- Admins can see all submissions.

-- FIX: submission no longer has user_id — derive ownership via enrollment.user_id
CREATE POLICY submission_select ON submission
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM enrollment e
      WHERE e.id = submission.enrollment_id
        AND e.user_id = auth.uid()
    )
    OR public.is_admin()
  );

-- FIX: Ensure user can only insert if they own the enrollment
CREATE POLICY submission_insert_own ON submission
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM enrollment e
      WHERE e.id = enrollment_id
        AND e.user_id = auth.uid()
    )
  );

-- CRITICAL: Only admins can review (update status, reviewed_by, etc.)
CREATE POLICY submission_admin_update ON submission
  FOR UPDATE USING (public.is_admin());

CREATE POLICY submission_admin_delete ON submission
  FOR DELETE USING (public.is_admin());


-- ════════════════════════════════════════════════════════════════════════════
-- 7. POINTS TRANSACTION
-- ════════════════════════════════════════════════════════════════════════════
-- CRITICAL: Students can only READ their own transactions.
-- Only admins / Edge Functions can INSERT (no direct point manipulation).
-- Nobody can UPDATE or DELETE point records (immutable ledger).

CREATE POLICY points_tx_select ON points_transaction
  FOR SELECT USING (
    auth.uid() = user_id
    OR public.is_admin()
  );

-- Only admin or service_role (Edge Functions) can insert
-- service_role bypasses RLS entirely, but this policy
-- also lets admin insert directly from the client SDK.
CREATE POLICY points_tx_admin_insert ON points_transaction
  FOR INSERT WITH CHECK (public.is_admin());

-- No update or delete — points ledger is immutable
-- (No policies = denied by default with RLS enabled)


-- ════════════════════════════════════════════════════════════════════════════
-- 8. BADGE
-- ════════════════════════════════════════════════════════════════════════════
-- Everyone can read badges (badge catalog).
-- Only admins can manage badges.

CREATE POLICY badge_select_all ON badge
  FOR SELECT USING (true);

CREATE POLICY badge_admin_insert ON badge
  FOR INSERT WITH CHECK (public.is_admin());

CREATE POLICY badge_admin_update ON badge
  FOR UPDATE USING (public.is_admin());

CREATE POLICY badge_admin_delete ON badge
  FOR DELETE USING (public.is_admin());


-- ════════════════════════════════════════════════════════════════════════════
-- 9. USER BADGE
-- ════════════════════════════════════════════════════════════════════════════
-- Everyone can see who earned what (public achievement).
-- Only admin / service_role can insert (awarded by system).

CREATE POLICY user_badge_select_all ON user_badge
  FOR SELECT USING (true);

CREATE POLICY user_badge_admin_insert ON user_badge
  FOR INSERT WITH CHECK (public.is_admin());


-- ════════════════════════════════════════════════════════════════════════════
-- 10. DAILY CHECK-IN
-- ════════════════════════════════════════════════════════════════════════════
-- Students see own check-ins.
-- Students can insert their own check-in.
-- Admins can see all.

CREATE POLICY checkin_select ON daily_checkin
  FOR SELECT USING (
    auth.uid() = user_id
    OR public.is_admin()
  );

CREATE POLICY checkin_insert_own ON daily_checkin
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
  );


-- ════════════════════════════════════════════════════════════════════════════
-- 11. SPIN WHEEL RECORD
-- ════════════════════════════════════════════════════════════════════════════
-- Students see own spins.
-- Students can insert their own spin.
-- Admins see all.

CREATE POLICY spin_select ON spin_wheel_record
  FOR SELECT USING (
    auth.uid() = user_id
    OR public.is_admin()
  );

CREATE POLICY spin_insert_own ON spin_wheel_record
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
  );


-- ════════════════════════════════════════════════════════════════════════════
-- 12. REWARD
-- ════════════════════════════════════════════════════════════════════════════
-- Everyone can browse active rewards.
-- Only admins can manage rewards.

CREATE POLICY reward_select_all ON reward
  FOR SELECT USING (true);

CREATE POLICY reward_admin_insert ON reward
  FOR INSERT WITH CHECK (public.is_admin());

CREATE POLICY reward_admin_update ON reward
  FOR UPDATE USING (public.is_admin());

CREATE POLICY reward_admin_delete ON reward
  FOR DELETE USING (public.is_admin());


-- ════════════════════════════════════════════════════════════════════════════
-- 13. REDEMPTION
-- ════════════════════════════════════════════════════════════════════════════
-- Students see own redemptions.
-- Insert handled via Edge Function (validates points).
-- Admins see all and can update status (fulfill).

CREATE POLICY redemption_select ON redemption
  FOR SELECT USING (
    auth.uid() = user_id
    OR public.is_admin()
  );

CREATE POLICY redemption_insert_own ON redemption
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
  );

CREATE POLICY redemption_admin_update ON redemption
  FOR UPDATE USING (public.is_admin());


-- ════════════════════════════════════════════════════════════════════════════
-- 14. POST (Community Feed)
-- ════════════════════════════════════════════════════════════════════════════
-- Everyone can read posts (public feed).
-- Users can create their own posts.
-- Users can update/delete their own posts. Admins can delete any.

CREATE POLICY post_select_all ON post
  FOR SELECT USING (true);

CREATE POLICY post_insert_own ON post
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY post_update_own ON post
  FOR UPDATE USING (
    auth.uid() = user_id
    OR public.is_admin()
  );

CREATE POLICY post_delete ON post
  FOR DELETE USING (
    auth.uid() = user_id
    OR public.is_admin()
  );


-- ════════════════════════════════════════════════════════════════════════════
-- 15. POST LIKE
-- ════════════════════════════════════════════════════════════════════════════
-- Everyone can see likes (for counts).
-- Users can insert/delete their own likes.

CREATE POLICY like_select_all ON post_like
  FOR SELECT USING (true);

CREATE POLICY like_insert_own ON post_like
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY like_delete_own ON post_like
  FOR DELETE USING (auth.uid() = user_id);


-- ════════════════════════════════════════════════════════════════════════════
-- 16. COMMENT
-- ════════════════════════════════════════════════════════════════════════════
-- Everyone can read comments.
-- Users can create their own comments.
-- Users can delete their own. Admins can delete any.

CREATE POLICY comment_select_all ON comment
  FOR SELECT USING (true);

CREATE POLICY comment_insert_own ON comment
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY comment_delete ON comment
  FOR DELETE USING (
    auth.uid() = user_id
    OR public.is_admin()
  );


-- ════════════════════════════════════════════════════════════════════════════
-- 17. NOTIFICATION
-- ════════════════════════════════════════════════════════════════════════════
-- Students see only their own notifications.
-- Students can update their own (mark as read).
-- Only admin / service_role can insert notifications.

CREATE POLICY notification_select_own ON notification
  FOR SELECT USING (
    auth.uid() = user_id
    OR public.is_admin()
  );

CREATE POLICY notification_update_own ON notification
  FOR UPDATE USING (
    auth.uid() = user_id
    OR public.is_admin()
  );

-- Admin or service_role (Edge Functions) can insert.
-- service_role bypasses RLS, but admin can also insert directly.
CREATE POLICY notification_admin_insert ON notification
  FOR INSERT WITH CHECK (public.is_admin());

-- ════════════════════════════════════════════════════════════════════════════
-- SAFE PUBLIC VIEW: users_public
-- ════════════════════════════════════════════════════════════════════════════
-- Exposes only non-sensitive columns for leaderboard, community, and profiles.
-- Frontend should query this view instead of the users table directly
-- for any public-facing data (leaderboard, community feed author info, etc.)
-- Full user row is still accessible for own profile via RLS on users table.

CREATE OR REPLACE VIEW users_public AS
SELECT
  id,
  full_name,
  avatar_url,
  role,
  college_id,
  cached_points,
  level,
  streak_days,
  created_at
FROM users
WHERE is_active = true;

-- Grant access to authenticated users
GRANT SELECT ON users_public TO authenticated;


-- ============================================================================
-- END OF STEP 2 — RLS POLICIES
-- ============================================================================
-- Summary of security model:
--
--  STUDENTS can:
--    READ:   colleges, campaigns, tasks, badges, rewards, posts, comments,
--            likes, user_badges, their own (enrollments, submissions,
--            points_txs, check-ins, spins, redemptions, notifications)
--    INSERT: enrollments (own), submissions (own), check-ins (own),
--            spins (own), redemptions (own), posts (own), comments (own),
--            likes (own)
--    UPDATE: own profile, own notifications (mark read), own posts
--    DELETE: own posts, own comments, own likes
--
--  ADMINS can:
--    Full CRUD on everything
--
--  NOBODY can:
--    UPDATE or DELETE points_transaction (immutable ledger)
--    INSERT points_transaction as a student (admin/service_role only)
--    UPDATE submission status as a student (admin only = review)
-- ============================================================================
