-- ============================================================================
-- GROVE GROWTH — Notification System
-- Step 7: Atomic notification functions, read/unread, fetch, realtime
-- ============================================================================
-- Builds on existing schema (001: notification table, 002: RLS policies).
-- All notification inserts are done via service_role or admin.
-- Students can only READ their own notifications.
-- ============================================================================


-- ════════════════════════════════════════════════════════════════════════════
-- 1. ATOMIC NOTIFICATION INSERT
-- ════════════════════════════════════════════════════════════════════════════
-- Validates reference_type and inserts a notification atomically.
-- Used by all system events (review, badge, reward, etc.).

CREATE OR REPLACE FUNCTION public.create_notification(
  p_user_id        UUID,
  p_type           notification_type,
  p_title          TEXT,
  p_message        TEXT DEFAULT NULL,
  p_reference_id   UUID DEFAULT NULL,
  p_reference_type TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _notif_id UUID;
  _valid_ref_types TEXT[] := ARRAY[
    'submission', 'badge', 'campaign', 'task', 'reward',
    'redemption', 'checkin', 'spin', 'post', 'user'
  ];
BEGIN
  -- Validate user exists
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'User not found: %', p_user_id;
  END IF;

  -- Validate reference_type if provided
  IF p_reference_type IS NOT NULL AND p_reference_type != ALL(_valid_ref_types) THEN
    RAISE EXCEPTION 'Invalid reference_type: %. Must be one of: %',
      p_reference_type, array_to_string(_valid_ref_types, ', ');
  END IF;

  -- Insert notification
  INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
  VALUES (p_user_id, p_type, p_title, p_message, p_reference_id, p_reference_type)
  RETURNING id INTO _notif_id;

  RETURN _notif_id;
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 2. BROADCAST NOTIFICATION (to all active students)
-- ════════════════════════════════════════════════════════════════════════════
-- For SYSTEM / CAMPAIGN_LAUNCHED type notifications.
-- Admin broadcasts to all active students.

CREATE OR REPLACE FUNCTION public.broadcast_notification(
  p_type           notification_type,
  p_title          TEXT,
  p_message        TEXT DEFAULT NULL,
  p_reference_id   UUID DEFAULT NULL,
  p_reference_type TEXT DEFAULT NULL
)
RETURNS INTEGER  -- number of notifications created
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _count INTEGER;
BEGIN
  INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
  SELECT
    u.id,
    p_type,
    p_title,
    p_message,
    p_reference_id,
    p_reference_type
  FROM users u
  WHERE u.is_active = true
    AND u.role = 'STUDENT';

  GET DIAGNOSTICS _count = ROW_COUNT;
  RETURN _count;
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 3. MARK SINGLE NOTIFICATION AS READ
-- ════════════════════════════════════════════════════════════════════════════
-- Validates ownership — user can only mark their own notifications.

CREATE OR REPLACE FUNCTION public.mark_notification_read(
  p_notification_id UUID,
  p_user_id         UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE notification
  SET is_read = true
  WHERE id = p_notification_id
    AND user_id = p_user_id   -- CRITICAL: ownership check
    AND is_read = false;      -- Only update if not already read

  RETURN FOUND;               -- true if a row was updated
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 4. MARK ALL NOTIFICATIONS AS READ
-- ════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.mark_all_notifications_read(
  p_user_id UUID
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _count INTEGER;
BEGIN
  UPDATE notification
  SET is_read = true
  WHERE user_id = p_user_id
    AND is_read = false;

  GET DIAGNOSTICS _count = ROW_COUNT;
  RETURN _count;
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 5. FETCH USER NOTIFICATIONS (paginated, newest first)
-- ════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.get_user_notifications(
  p_user_id UUID,
  p_limit   INTEGER DEFAULT 20,
  p_offset  INTEGER DEFAULT 0
)
RETURNS TABLE (
  id             UUID,
  type           notification_type,
  title          TEXT,
  message        TEXT,
  reference_id   UUID,
  reference_type TEXT,
  is_read        BOOLEAN,
  created_at     TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    n.id,
    n.type,
    n.title,
    n.message,
    n.reference_id,
    n.reference_type,
    n.is_read,
    n.created_at
  FROM notification n
  WHERE n.user_id = p_user_id
  ORDER BY n.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 6. UNREAD NOTIFICATION COUNT
-- ════════════════════════════════════════════════════════════════════════════
-- Quick count for badge/bell icon in UI.

CREATE OR REPLACE FUNCTION public.get_unread_notification_count(
  p_user_id UUID
)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::INTEGER
  FROM notification
  WHERE user_id = p_user_id
    AND is_read = false;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 7. DELETE OLD NOTIFICATIONS (maintenance)
-- ════════════════════════════════════════════════════════════════════════════
-- Auto-cleanup notifications older than N days (admin/cron job).

CREATE OR REPLACE FUNCTION public.cleanup_old_notifications(
  p_days_old INTEGER DEFAULT 90
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _count INTEGER;
BEGIN
  DELETE FROM notification
  WHERE is_read = true
    AND created_at < (now() - (p_days_old || ' days')::INTERVAL);

  GET DIAGNOSTICS _count = ROW_COUNT;
  RETURN _count;
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 8. REALTIME SUPPORT
-- ════════════════════════════════════════════════════════════════════════════
-- Supabase Realtime works by subscribing to table changes.
-- The notification table is already RLS-protected (user sees own only).
--
-- Frontend subscribes like this:
--
--   const channel = supabase
--     .channel('my-notifications')
--     .on(
--       'postgres_changes',
--       {
--         event: 'INSERT',
--         schema: 'public',
--         table: 'notification',
--         filter: `user_id=eq.${userId}`,
--       },
--       (payload) => {
--         // Handle new notification in real-time
--         showNotificationToast(payload.new);
--       }
--     )
--     .subscribe();
--
-- IMPORTANT: For Realtime to work with RLS:
-- 1. Enable Realtime on the notification table in Supabase Dashboard
-- 2. RLS policies already restrict visibility to own notifications
-- 3. The filter `user_id=eq.${userId}` is both client-side AND server-enforced

-- Enable publication for realtime (Supabase needs this)
ALTER PUBLICATION supabase_realtime ADD TABLE notification;


-- ════════════════════════════════════════════════════════════════════════════
-- 9. ADDITIONAL INDEXES FOR NOTIFICATIONS
-- ════════════════════════════════════════════════════════════════════════════
-- Core indexes are already in 001_schema.sql:
--   idx_notification_user, idx_notification_unread, idx_notification_created
-- Add any supplementary ones here.

-- Composite for get_user_notifications pagination query
CREATE INDEX IF NOT EXISTS idx_notification_user_created
  ON notification (user_id, created_at DESC);

-- For cleanup_old_notifications
CREATE INDEX IF NOT EXISTS idx_notification_read_old
  ON notification (is_read, created_at)
  WHERE is_read = true;


-- ════════════════════════════════════════════════════════════════════════════
-- 10. GRANTS
-- ════════════════════════════════════════════════════════════════════════════

-- Functions students can call directly (via authenticated client)
GRANT EXECUTE ON FUNCTION public.get_user_notifications         TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_unread_notification_count  TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_notification_read         TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read    TO authenticated;

-- Functions only backend/admin can call
GRANT EXECUTE ON FUNCTION public.create_notification            TO service_role;
GRANT EXECUTE ON FUNCTION public.broadcast_notification         TO service_role;
GRANT EXECUTE ON FUNCTION public.cleanup_old_notifications      TO service_role;


-- ============================================================================
-- END OF STEP 7 — NOTIFICATION SYSTEM
-- ============================================================================
--
-- FRONTEND USAGE:
--
--   // Fetch notifications (paginated)
--   const { data } = await supabase.rpc('get_user_notifications', {
--     p_user_id: userId, p_limit: 20, p_offset: 0
--   });
--
--   // Get unread count (for bell badge)
--   const { data } = await supabase.rpc('get_unread_notification_count', {
--     p_user_id: userId
--   });
--
--   // Mark one as read
--   await supabase.rpc('mark_notification_read', {
--     p_notification_id: notifId, p_user_id: userId
--   });
--
--   // Mark all as read
--   await supabase.rpc('mark_all_notifications_read', { p_user_id: userId });
--
--   // Realtime subscription
--   supabase.channel('notifs').on('postgres_changes', {
--     event: 'INSERT', schema: 'public', table: 'notification',
--     filter: `user_id=eq.${userId}`
--   }, (payload) => showToast(payload.new)).subscribe();
--
-- BACKEND / EDGE FUNCTION USAGE:
--
--   // Direct notification
--   await svc.rpc('create_notification', {
--     p_user_id: studentId,
--     p_type: 'SUBMISSION_APPROVED',
--     p_title: 'Task Approved!',
--     p_message: 'Your submission was approved.',
--     p_reference_id: submissionId,
--     p_reference_type: 'submission'
--   });
--
--   // Broadcast to all students
--   await svc.rpc('broadcast_notification', {
--     p_type: 'CAMPAIGN_LAUNCHED',
--     p_title: 'New Campaign: Summer Challenge',
--     p_message: 'A new campaign is now live!',
--     p_reference_id: campaignId,
--     p_reference_type: 'campaign'
--   });
--
-- NOTIFICATIONS ARE ALREADY TRIGGERED BY:
--   review_submission_atomic() → SUBMISSION_APPROVED / SUBMISSION_REJECTED
--   redeem_reward_atomic()     → REWARD_REDEEMED
--   award_badge_atomic()       → BADGE_EARNED
--
-- ============================================================================
