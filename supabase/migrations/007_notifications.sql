-- ============================================================================
-- GROVE GROWTH — Notification System (PRODUCTION-HARDENED)
-- Step 7: Atomic notifications, read/unread, fetch, realtime, security
-- ============================================================================
-- FIXES APPLIED:
--   1. All user-facing functions use auth.uid() — no client-passed user_id
--   2. Missing unread index added
--   3. Broadcast uses batching with LIMIT
--   4. Realtime publication wrapped in safe DO block
--   5. Cleanup uses batched delete (LIMIT 1000)
--   8. reference_type validated against strict enum-like CHECK
-- ============================================================================


-- ════════════════════════════════════════════════════════════════════════════
-- FIX #8: STRICT REFERENCE TYPE VALIDATION
-- ════════════════════════════════════════════════════════════════════════════
-- Add a CHECK constraint to the notification table for reference_type.
-- This enforces valid values at the DB level, not just in function logic.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_notification_ref_type'
  ) THEN
    ALTER TABLE notification ADD CONSTRAINT chk_notification_ref_type
      CHECK (
        reference_type IS NULL
        OR reference_type IN (
          'submission', 'badge', 'campaign', 'task', 'reward',
          'redemption', 'checkin', 'spin', 'post', 'user'
        )
      );
  END IF;
END $$;


-- ════════════════════════════════════════════════════════════════════════════
-- 1. ATOMIC NOTIFICATION INSERT (service_role only)
-- ════════════════════════════════════════════════════════════════════════════
-- Validates reference_type and inserts atomically.
-- reference_type is now also enforced by DB CHECK constraint.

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
BEGIN
  -- Validate user exists
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'User not found: %', p_user_id;
  END IF;

  -- Insert (reference_type CHECK constraint handles validation)
  INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
  VALUES (p_user_id, p_type, p_title, p_message, p_reference_id, p_reference_type)
  RETURNING id INTO _notif_id;

  RETURN _notif_id;
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 2. BROADCAST NOTIFICATION (FIX #3: batched for scaling)
-- ════════════════════════════════════════════════════════════════════════════
-- Inserts in batches of 1000 to avoid memory pressure on large user bases.
-- For >10k users, use a background job / queue (pg_cron / Edge Function).

CREATE OR REPLACE FUNCTION public.broadcast_notification(
  p_type           notification_type,
  p_title          TEXT,
  p_message        TEXT DEFAULT NULL,
  p_reference_id   UUID DEFAULT NULL,
  p_reference_type TEXT DEFAULT NULL,
  p_batch_size     INTEGER DEFAULT 1000
)
RETURNS INTEGER  -- total notifications created
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _total_inserted INTEGER := 0;
  _batch_count    INTEGER;
BEGIN
  -- FIX #3: Insert in batches to avoid memory pressure on large user bases.
  -- For production systems with >10k users, consider using pg_cron or a
  -- background Edge Function to process broadcasts asynchronously.
  LOOP
    INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
    SELECT
      u.id, p_type, p_title, p_message, p_reference_id, p_reference_type
    FROM users u
    WHERE u.is_active = true
      AND u.role = 'STUDENT'
      AND NOT EXISTS (
        -- Skip users who already received this exact broadcast
        SELECT 1 FROM notification n
        WHERE n.user_id = u.id
          AND n.type = p_type
          AND n.title = p_title
          AND n.reference_id IS NOT DISTINCT FROM p_reference_id
      )
    LIMIT p_batch_size;

    GET DIAGNOSTICS _batch_count = ROW_COUNT;
    _total_inserted := _total_inserted + _batch_count;

    -- Exit when no more users to notify
    EXIT WHEN _batch_count < p_batch_size;
  END LOOP;

  RETURN _total_inserted;
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- FIX #1: USER-FACING FUNCTIONS USE auth.uid() — NO CLIENT user_id
-- ════════════════════════════════════════════════════════════════════════════

-- 3. MARK SINGLE NOTIFICATION AS READ
CREATE OR REPLACE FUNCTION public.mark_notification_read(
  p_notification_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- FIX #1: Use auth.uid() instead of client-passed user_id
  UPDATE notification
  SET is_read = true
  WHERE id = p_notification_id
    AND user_id = auth.uid()    -- CRITICAL: server-derived identity
    AND is_read = false;

  RETURN FOUND;
END;
$$;

-- 4. MARK ALL NOTIFICATIONS AS READ
CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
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
  WHERE user_id = auth.uid()
    AND is_read = false;

  GET DIAGNOSTICS _count = ROW_COUNT;
  RETURN _count;
END;
$$;

-- 5. FETCH USER NOTIFICATIONS (paginated, newest first)
CREATE OR REPLACE FUNCTION public.get_user_notifications(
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
    n.id, n.type, n.title, n.message,
    n.reference_id, n.reference_type,
    n.is_read, n.created_at
  FROM notification n
  WHERE n.user_id = auth.uid()   -- FIX #1: server-derived identity
  ORDER BY n.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
$$;

-- 6. UNREAD NOTIFICATION COUNT
CREATE OR REPLACE FUNCTION public.get_unread_notification_count()
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::INTEGER
  FROM notification
  WHERE user_id = auth.uid()
    AND is_read = false;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 7. BATCHED CLEANUP (FIX #5)
-- ════════════════════════════════════════════════════════════════════════════
-- Deletes in batches of 1000 to avoid long locks and WAL pressure.
-- Returns total rows deleted across all batches.

CREATE OR REPLACE FUNCTION public.cleanup_old_notifications(
  p_days_old   INTEGER DEFAULT 90,
  p_batch_size INTEGER DEFAULT 1000
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _cutoff        TIMESTAMPTZ := now() - (p_days_old || ' days')::INTERVAL;
  _batch_deleted INTEGER;
  _total_deleted INTEGER := 0;
BEGIN
  -- FIX #5: Delete in batches to avoid long table locks
  LOOP
    DELETE FROM notification
    WHERE id IN (
      SELECT id FROM notification
      WHERE is_read = true
        AND created_at < _cutoff
      LIMIT p_batch_size
    );

    GET DIAGNOSTICS _batch_deleted = ROW_COUNT;
    _total_deleted := _total_deleted + _batch_deleted;

    EXIT WHEN _batch_deleted < p_batch_size;
  END LOOP;

  RETURN _total_deleted;
END;
$$;


-- ════════════════════════════════════════════════════════════════════════════
-- 8. REALTIME SUPPORT (FIX #4: Safe publication)
-- ════════════════════════════════════════════════════════════════════════════

-- FIX #4: Wrap in DO block to avoid error if already added
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND tablename = 'notification'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE notification;
  END IF;
END $$;


-- ════════════════════════════════════════════════════════════════════════════
-- 9. INDEXES (FIX #2: missing unread index)
-- ════════════════════════════════════════════════════════════════════════════

-- Composite for get_user_notifications pagination
CREATE INDEX IF NOT EXISTS idx_notification_user_created
  ON notification (user_id, created_at DESC);

-- FIX #2: Partial index for fast unread count
CREATE INDEX IF NOT EXISTS idx_notification_user_unread
  ON notification (user_id, is_read)
  WHERE is_read = false;

-- For batched cleanup
CREATE INDEX IF NOT EXISTS idx_notification_read_old
  ON notification (is_read, created_at)
  WHERE is_read = true;


-- ════════════════════════════════════════════════════════════════════════════
-- 10. GRANTS
-- ════════════════════════════════════════════════════════════════════════════

-- FIX #1: Updated function signatures (no user_id params)
GRANT EXECUTE ON FUNCTION public.get_user_notifications(INTEGER, INTEGER)  TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_unread_notification_count()           TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_notification_read(UUID)              TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read()             TO authenticated;

-- Backend-only functions
GRANT EXECUTE ON FUNCTION public.create_notification     TO service_role;
GRANT EXECUTE ON FUNCTION public.broadcast_notification  TO service_role;
GRANT EXECUTE ON FUNCTION public.cleanup_old_notifications TO service_role;


-- ============================================================================
-- END OF STEP 7 — NOTIFICATION SYSTEM (PRODUCTION-HARDENED)
-- ============================================================================
--
-- FRONTEND USAGE (no user_id needed — derived from auth token):
--
--   // Fetch notifications
--   const { data } = await supabase.rpc('get_user_notifications', {
--     p_limit: 20, p_offset: 0
--   });
--
--   // Unread count
--   const { data } = await supabase.rpc('get_unread_notification_count');
--
--   // Mark one as read
--   await supabase.rpc('mark_notification_read', { p_notification_id: id });
--
--   // Mark all as read
--   await supabase.rpc('mark_all_notifications_read');
--
--   // Realtime
--   supabase.channel('notifs').on('postgres_changes', {
--     event: 'INSERT', schema: 'public', table: 'notification',
--     filter: `user_id=eq.${userId}`
--   }, (payload) => showToast(payload.new)).subscribe();
--
-- ============================================================================
