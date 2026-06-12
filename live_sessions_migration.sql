-- =============================================================
-- LIVE SESSIONS MODULE — ADDITIVE MIGRATION
-- Grove Growth Ambassador Platform
-- 
-- Creates:
--   1. session           — sessions belonging to campaigns
--   2. session_registration — student registration per session
--   3. session_attendance   — attendance tracking (join/leave/duration)
--
-- DOES NOT MODIFY any existing table.
-- =============================================================

-- ── 1. ENUMS ──────────────────────────────────────────────────

DO $$ BEGIN
  CREATE TYPE session_status AS ENUM ('UPCOMING', 'LIVE', 'COMPLETED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE session_visibility AS ENUM ('PUBLIC', 'CAMPAIGN_ONLY', 'PROGRAM_ONLY');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE attendance_status AS ENUM ('ATTENDED', 'PARTIAL', 'ABSENT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ── 2. TABLE: session ─────────────────────────────────────────

CREATE TABLE IF NOT EXISTS session (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id     UUID NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
  title           TEXT NOT NULL,
  description     TEXT,
  category        TEXT,                        -- e.g. "Orientation", "Workshop", "Q&A"
  banner_url      TEXT,
  meeting_link    TEXT,
  start_time      TIMESTAMPTZ NOT NULL,
  end_time        TIMESTAMPTZ NOT NULL,
  status          session_status NOT NULL DEFAULT 'UPCOMING',
  visibility      session_visibility NOT NULL DEFAULT 'CAMPAIGN_ONLY',
  created_by      UUID NOT NULL REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_session_campaign_id ON session(campaign_id);
CREATE INDEX IF NOT EXISTS idx_session_status ON session(status);
CREATE INDEX IF NOT EXISTS idx_session_start_time ON session(start_time);

-- ── 3. TABLE: session_registration ───────────────────────────

CREATE TABLE IF NOT EXISTS session_registration (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id      UUID NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  registered_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status          TEXT NOT NULL DEFAULT 'REGISTERED',  -- REGISTERED | CANCELLED

  UNIQUE(session_id, user_id)   -- one registration per user per session
);

CREATE INDEX IF NOT EXISTS idx_session_reg_session_id ON session_registration(session_id);
CREATE INDEX IF NOT EXISTS idx_session_reg_user_id ON session_registration(user_id);

-- ── 4. TABLE: session_attendance ──────────────────────────────

CREATE TABLE IF NOT EXISTS session_attendance (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id         UUID NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  user_id            UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at          TIMESTAMPTZ,
  left_at            TIMESTAMPTZ,
  duration_minutes   INTEGER,
  attendance_status  attendance_status,

  UNIQUE(session_id, user_id)   -- one record per user per session
);

CREATE INDEX IF NOT EXISTS idx_session_att_session_id ON session_attendance(session_id);
CREATE INDEX IF NOT EXISTS idx_session_att_user_id ON session_attendance(user_id);

-- ── 5. RLS POLICIES ───────────────────────────────────────────

ALTER TABLE session ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_registration ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_attendance ENABLE ROW LEVEL SECURITY;

-- session: Admin full access
CREATE POLICY "admin_all_sessions" ON session
  FOR ALL
  USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'ADMIN')
  );

-- session: Students can view PUBLIC sessions and CAMPAIGN_ONLY sessions
--          if they are enrolled in any task of that campaign
CREATE POLICY "student_view_sessions" ON session
  FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'STUDENT')
    AND (
      visibility = 'PUBLIC'
      OR (
        visibility = 'CAMPAIGN_ONLY'
        AND EXISTS (
          SELECT 1 FROM enrollment e
          JOIN task t ON t.id = e.task_id
          WHERE e.user_id = auth.uid()
            AND t.campaign_id = session.campaign_id
        )
      )
    )
  );

-- session_registration: Admin full access
CREATE POLICY "admin_all_registrations" ON session_registration
  FOR ALL
  USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'ADMIN')
  );

-- session_registration: Students can view/insert/delete their own
CREATE POLICY "student_own_registrations" ON session_registration
  FOR ALL
  USING (user_id = auth.uid());

-- session_attendance: Admin full access
CREATE POLICY "admin_all_attendance" ON session_attendance
  FOR ALL
  USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'ADMIN')
  );

-- session_attendance: Students can manage their own attendance
CREATE POLICY "student_own_attendance" ON session_attendance
  FOR ALL
  USING (user_id = auth.uid());

-- ── 6. HELPER: notify enrolled students when session is created ─

CREATE OR REPLACE FUNCTION notify_session_registrants(
  p_session_id UUID,
  p_title TEXT,
  p_message TEXT,
  p_type TEXT DEFAULT 'SESSION'
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  _campaign_id UUID;
BEGIN
  SELECT campaign_id INTO _campaign_id FROM session WHERE id = p_session_id;

  INSERT INTO notification (user_id, type, title, message, reference_id, reference_type)
  SELECT DISTINCT e.user_id,
         p_type,
         p_title,
         p_message,
         p_session_id,
         'session'
  FROM enrollment e
  JOIN task t ON t.id = e.task_id
  WHERE t.campaign_id = _campaign_id;
END;
$$;

-- ── 7. GRANT EXECUTE on helper to authenticated ────────────────
GRANT EXECUTE ON FUNCTION notify_session_registrants TO authenticated;

-- =============================================================
-- END OF MIGRATION
-- Run this in Supabase SQL Editor (Dashboard → SQL Editor → New Query)
-- =============================================================
