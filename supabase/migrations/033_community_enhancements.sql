-- ============================================================================
-- GROVE GROWTH — Community System Redesign
-- Migration 033: Community Enhancements
-- ============================================================================
-- Adds: community_category, community_channel, follow_request, user_connection,
--       post_view, posts_with_metrics view, RPCs, triggers, RLS policies, seeding
-- ============================================================================

-- ────────────────────────────────────────────────────────────────────────────
-- 1. EXPAND notification_type ENUM
-- ────────────────────────────────────────────────────────────────────────────

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum
    WHERE enumtypid = 'notification_type'::regtype
    AND   enumlabel = 'FOLLOW_REQUEST_RECEIVED'
  ) THEN
    ALTER TYPE notification_type ADD VALUE 'FOLLOW_REQUEST_RECEIVED';
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum
    WHERE enumtypid = 'notification_type'::regtype
    AND   enumlabel = 'FOLLOW_REQUEST_ACCEPTED'
  ) THEN
    ALTER TYPE notification_type ADD VALUE 'FOLLOW_REQUEST_ACCEPTED';
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum
    WHERE enumtypid = 'notification_type'::regtype
    AND   enumlabel = 'NEW_POST_IN_CHANNEL'
  ) THEN
    ALTER TYPE notification_type ADD VALUE 'NEW_POST_IN_CHANNEL';
  END IF;
END$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 2. COMMUNITY CATEGORY
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS community_category (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  description TEXT,
  icon        TEXT NOT NULL DEFAULT 'category',     -- material symbol name
  color       TEXT NOT NULL DEFAULT '#ccff00',      -- accent hex
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_community_category_active ON community_category (is_active) WHERE is_active = true;

-- ────────────────────────────────────────────────────────────────────────────
-- 3. COMMUNITY CHANNEL
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS community_channel (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id   UUID NOT NULL REFERENCES community_category(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  description   TEXT,
  slug          TEXT NOT NULL UNIQUE,
  icon          TEXT NOT NULL DEFAULT 'tag',
  -- 'active' | 'archived'
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  -- Who can POST: 'all' | 'admin_only' | 'enrolled_only'
  post_permission TEXT NOT NULL DEFAULT 'all' CHECK (post_permission IN ('all', 'admin_only', 'enrolled_only')),
  -- Optional: restrict to a specific campaign (enrolled students only)
  campaign_id   UUID REFERENCES campaign(id) ON DELETE SET NULL,
  is_pinned     BOOLEAN NOT NULL DEFAULT false,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  created_by    UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_community_channel_category ON community_channel (category_id);
CREATE INDEX IF NOT EXISTS idx_community_channel_status   ON community_channel (status);
CREATE INDEX IF NOT EXISTS idx_community_channel_pinned   ON community_channel (is_pinned) WHERE is_pinned = true;

-- ────────────────────────────────────────────────────────────────────────────
-- 4. ADD channel_id TO post TABLE (nullable for backward-compat)
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE post
  ADD COLUMN IF NOT EXISTS channel_id UUID REFERENCES community_channel(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_post_channel ON post (channel_id);

-- ────────────────────────────────────────────────────────────────────────────
-- 5. ADD parent_comment_id + updated_at TO comment TABLE
-- ────────────────────────────────────────────────────────────────────────────

ALTER TABLE comment
  ADD COLUMN IF NOT EXISTS parent_comment_id UUID REFERENCES comment(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_comment_parent ON comment (parent_comment_id);

-- ────────────────────────────────────────────────────────────────────────────
-- 6. FOLLOW REQUEST
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS follow_request (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- 'pending' | 'accepted' | 'rejected'
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- One pending/accepted request per pair (prevents duplicate sends)
  CONSTRAINT uq_follow_request UNIQUE (sender_id, receiver_id),
  -- Can't follow yourself
  CONSTRAINT chk_no_self_follow CHECK (sender_id <> receiver_id)
);

CREATE INDEX IF NOT EXISTS idx_follow_request_sender   ON follow_request (sender_id);
CREATE INDEX IF NOT EXISTS idx_follow_request_receiver ON follow_request (receiver_id);
CREATE INDEX IF NOT EXISTS idx_follow_request_status   ON follow_request (status);

-- ────────────────────────────────────────────────────────────────────────────
-- 7. USER CONNECTION (bidirectional rows on acceptance)
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS user_connection (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  connected_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT uq_user_connection UNIQUE (user_id, connected_user_id),
  CONSTRAINT chk_no_self_connection CHECK (user_id <> connected_user_id)
);

CREATE INDEX IF NOT EXISTS idx_user_connection_user      ON user_connection (user_id);
CREATE INDEX IF NOT EXISTS idx_user_connection_connected ON user_connection (connected_user_id);

-- ────────────────────────────────────────────────────────────────────────────
-- 8. POST VIEW (unique per user per post)
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS post_view (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id    UUID NOT NULL REFERENCES post(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  viewed_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT uq_post_view UNIQUE (post_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_post_view_post ON post_view (post_id);
CREATE INDEX IF NOT EXISTS idx_post_view_user ON post_view (user_id);

-- ────────────────────────────────────────────────────────────────────────────
-- 9. POSTS WITH METRICS VIEW (trending score formula)
-- ────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE VIEW posts_with_metrics AS
SELECT
  p.*,
  COUNT(DISTINCT pv.id)  AS views_count,
  COUNT(DISTINCT c.id)   AS comments_count,
  -- Trending score: weighted engagement / time decay
  -- Score = (likes*2 + comments*3 + views*0.5) / (hours_since_creation + 2)^1.5
  ROUND(
    (
      (p.likes_count * 2.0)
      + (COUNT(DISTINCT c.id) * 3.0)
      + (COUNT(DISTINCT pv.id) * 0.5)
    )
    / POWER(
        GREATEST(
          EXTRACT(EPOCH FROM (now() - p.created_at)) / 3600.0 + 2.0,
          2.0
        ),
        1.5
      ),
    4
  ) AS trending_score
FROM post p
LEFT JOIN post_view pv ON pv.post_id = p.id
LEFT JOIN comment   c  ON c.post_id  = p.id
GROUP BY p.id;

-- ────────────────────────────────────────────────────────────────────────────
-- 10. FUNCTION: increment_post_view (atomic upsert, idempotent)
-- ────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION increment_post_view(p_post_id UUID, p_user_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO post_view (post_id, user_id)
  VALUES (p_post_id, p_user_id)
  ON CONFLICT (post_id, user_id) DO NOTHING;
END;
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 11. FUNCTION: send_follow_request
-- ────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION send_follow_request(p_receiver_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_sender_id UUID;
  v_req_id    UUID;
  v_status    TEXT;
BEGIN
  v_sender_id := auth.uid();
  IF v_sender_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF v_sender_id = p_receiver_id THEN
    RAISE EXCEPTION 'Cannot follow yourself';
  END IF;

  -- Upsert follow request (allow re-sending if previously rejected)
  INSERT INTO follow_request (sender_id, receiver_id, status)
  VALUES (v_sender_id, p_receiver_id, 'pending')
  ON CONFLICT (sender_id, receiver_id)
  DO UPDATE SET status = 'pending', updated_at = now()
  WHERE follow_request.status = 'rejected'
  RETURNING id, status INTO v_req_id, v_status;

  IF v_req_id IS NULL THEN
    -- Already pending or accepted — fetch existing
    SELECT id, status INTO v_req_id, v_status
    FROM follow_request
    WHERE sender_id = v_sender_id AND receiver_id = p_receiver_id;
  END IF;

  -- Notify receiver (fire and forget, non-fatal)
  BEGIN
    INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
    SELECT
      p_receiver_id,
      'FOLLOW_REQUEST_RECEIVED',
      u.full_name || ' wants to connect with you',
      'You have a new connection request.',
      v_req_id,
      'follow_request'
    FROM users u WHERE u.id = v_sender_id;
  EXCEPTION WHEN OTHERS THEN NULL;
  END;

  RETURN jsonb_build_object('request_id', v_req_id, 'status', v_status);
END;
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 12. FUNCTION: respond_to_follow_request
-- ────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION respond_to_follow_request(
  p_request_id UUID,
  p_action     TEXT   -- 'accept' | 'reject'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_receiver_id UUID;
  v_sender_id   UUID;
  v_new_status  TEXT;
BEGIN
  v_receiver_id := auth.uid();
  IF v_receiver_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF p_action NOT IN ('accept', 'reject') THEN
    RAISE EXCEPTION 'Invalid action. Use ''accept'' or ''reject''';
  END IF;

  -- Only the receiver can respond
  SELECT sender_id INTO v_sender_id
  FROM follow_request
  WHERE id = p_request_id AND receiver_id = v_receiver_id AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Follow request not found or already processed';
  END IF;

  v_new_status := CASE p_action WHEN 'accept' THEN 'accepted' ELSE 'rejected' END;

  -- Update request status
  UPDATE follow_request
  SET status = v_new_status, updated_at = now()
  WHERE id = p_request_id;

  IF p_action = 'accept' THEN
    -- Insert bidirectional connection rows (idempotent)
    INSERT INTO user_connection (user_id, connected_user_id)
    VALUES
      (v_receiver_id, v_sender_id),
      (v_sender_id,   v_receiver_id)
    ON CONFLICT (user_id, connected_user_id) DO NOTHING;

    -- Notify sender of acceptance
    BEGIN
      INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
      SELECT
        v_sender_id,
        'FOLLOW_REQUEST_ACCEPTED',
        u.full_name || ' accepted your connection request',
        'You are now connected!',
        p_request_id,
        'follow_request'
      FROM users u WHERE u.id = v_receiver_id;
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
  END IF;

  RETURN jsonb_build_object('request_id', p_request_id, 'status', v_new_status);
END;
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 13. FUNCTION: get_follow_stats (counts for a user)
-- ────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION get_follow_stats(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_followers  BIGINT;
  v_following  BIGINT;
BEGIN
  -- Followers: users who have p_user_id as connected_user_id
  SELECT COUNT(*) INTO v_followers
  FROM user_connection
  WHERE connected_user_id = p_user_id;

  -- Following: users that p_user_id follows (has a connection to)
  SELECT COUNT(*) INTO v_following
  FROM user_connection
  WHERE user_id = p_user_id;

  RETURN jsonb_build_object(
    'user_id',   p_user_id,
    'followers', v_followers,
    'following', v_following
  );
END;
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 14. TRIGGER: auto-update updated_at on community_channel
-- ────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_community_channel_updated ON community_channel;
CREATE TRIGGER trg_community_channel_updated
  BEFORE UPDATE ON community_channel
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_follow_request_updated ON follow_request;
CREATE TRIGGER trg_follow_request_updated
  BEFORE UPDATE ON follow_request
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_comment_updated ON comment;
CREATE TRIGGER trg_comment_updated
  BEFORE UPDATE ON comment
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ────────────────────────────────────────────────────────────────────────────
-- 15. ROW LEVEL SECURITY
-- ────────────────────────────────────────────────────────────────────────────

-- community_category: everyone reads, only admin writes
ALTER TABLE community_category ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "community_category_read"  ON community_category;
DROP POLICY IF EXISTS "community_category_admin" ON community_category;

CREATE POLICY "community_category_read"  ON community_category FOR SELECT USING (true);
CREATE POLICY "community_category_admin" ON community_category FOR ALL    USING (public.is_admin());

-- community_channel: everyone reads active, only admin writes
ALTER TABLE community_channel ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "community_channel_read"  ON community_channel;
DROP POLICY IF EXISTS "community_channel_admin" ON community_channel;

CREATE POLICY "community_channel_read"  ON community_channel FOR SELECT USING (true);
CREATE POLICY "community_channel_admin" ON community_channel FOR ALL    USING (public.is_admin());

-- follow_request: sender/receiver can read their own; send via RPC
ALTER TABLE follow_request ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "follow_request_read" ON follow_request;
CREATE POLICY "follow_request_read" ON follow_request
  FOR SELECT USING (
    auth.uid() = sender_id OR auth.uid() = receiver_id
  );

-- user_connection: users can read their own connections
ALTER TABLE user_connection ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_connection_read" ON user_connection;
CREATE POLICY "user_connection_read" ON user_connection
  FOR SELECT USING (
    auth.uid() = user_id OR auth.uid() = connected_user_id
  );

-- post_view: users can insert their own, read all
ALTER TABLE post_view ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "post_view_read"   ON post_view;
DROP POLICY IF EXISTS "post_view_insert" ON post_view;

CREATE POLICY "post_view_read"   ON post_view FOR SELECT USING (true);
CREATE POLICY "post_view_insert" ON post_view FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ────────────────────────────────────────────────────────────────────────────
-- 16. GRANT RPC EXECUTE PERMISSIONS
-- ────────────────────────────────────────────────────────────────────────────

GRANT EXECUTE ON FUNCTION increment_post_view(UUID, UUID)         TO authenticated;
GRANT EXECUTE ON FUNCTION send_follow_request(UUID)               TO authenticated;
GRANT EXECUTE ON FUNCTION respond_to_follow_request(UUID, TEXT)   TO authenticated;
GRANT EXECUTE ON FUNCTION get_follow_stats(UUID)                  TO authenticated, anon;

-- ────────────────────────────────────────────────────────────────────────────
-- 17. SEED: CATEGORIES & DEFAULT CHANNELS
-- ────────────────────────────────────────────────────────────────────────────

DO $$
DECLARE
  v_admin_id UUID;
  v_cat_official UUID;
  v_cat_discuss  UUID;
  v_cat_learn    UUID;
BEGIN
  -- Pick first admin user for created_by
  SELECT id INTO v_admin_id FROM users WHERE role = 'ADMIN' LIMIT 1;
  IF v_admin_id IS NULL THEN
    RAISE NOTICE 'No admin user found — skipping channel seeding.';
    RETURN;
  END IF;

  -- Insert categories (skip if already seeded)
  INSERT INTO community_category (name, slug, description, icon, color, sort_order)
  VALUES
    ('Official',     'official',     'Grove Growth announcements & updates',  'campaign',  '#ccff00', 1),
    ('Discussions',  'discussions',  'Open community conversations',           'forum',     '#6366f1', 2),
    ('Learning Hub', 'learning-hub', 'Resources, workshops & program content', 'school',    '#06b6d4', 3)
  ON CONFLICT (slug) DO NOTHING
  RETURNING id INTO v_cat_official;

  -- Re-select category IDs robustly
  SELECT id INTO v_cat_official FROM community_category WHERE slug = 'official';
  SELECT id INTO v_cat_discuss  FROM community_category WHERE slug = 'discussions';
  SELECT id INTO v_cat_learn    FROM community_category WHERE slug = 'learning-hub';

  -- Insert channels (skip if slug already exists)
  INSERT INTO community_channel (category_id, title, description, slug, icon, post_permission, is_pinned, sort_order, created_by)
  VALUES
    (v_cat_official, 'Announcements',      'Official announcements from Grove Growth HQ', 'announcements',      'campaign',  'admin_only', true,  1, v_admin_id),
    (v_cat_official, 'Program Updates',    'News about ambassador programs',               'program-updates',    'update',    'admin_only', false, 2, v_admin_id),
    (v_cat_discuss,  'General',            'Anything goes — say hello!',                   'general',            'chat',      'all',        true,  1, v_admin_id),
    (v_cat_discuss,  'Success Stories',    'Share your wins & achievements',               'success-stories',    'emoji_events', 'all',     false, 2, v_admin_id),
    (v_cat_discuss,  'Introductions',      'New here? Introduce yourself',                 'introductions',      'waving_hand', 'all',      false, 3, v_admin_id),
    (v_cat_learn,    'Workshops',          'Upcoming workshop links & recaps',             'workshops',          'school',    'all',        false, 1, v_admin_id),
    (v_cat_learn,    'Tips & Resources',   'Study tips, templates, and tools',             'tips-resources',     'lightbulb', 'all',        false, 2, v_admin_id)
  ON CONFLICT (slug) DO NOTHING;

END;
$$;

-- ============================================================================
-- END OF MIGRATION 033
-- ============================================================================
