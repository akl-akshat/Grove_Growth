-- ============================================================
-- Migration 031: Selective Ambassador Program System
-- Extends campaign with OPEN/SELECTIVE mode and adds
-- campaign_application table for application tracking.
-- All changes are purely additive — zero impact on existing rows.
-- ============================================================

-- ── 1. Extend campaign table ─────────────────────────────────────

ALTER TABLE campaign
  ADD COLUMN IF NOT EXISTS campaign_type        TEXT NOT NULL DEFAULT 'OPEN'
    CHECK (campaign_type IN ('OPEN','SELECTIVE')),
  ADD COLUMN IF NOT EXISTS eligibility_criteria TEXT,
  ADD COLUMN IF NOT EXISTS max_participants     INTEGER,
  ADD COLUMN IF NOT EXISTS application_deadline TIMESTAMPTZ;

COMMENT ON COLUMN campaign.campaign_type        IS 'OPEN = anyone can enroll; SELECTIVE = must apply and be accepted';
COMMENT ON COLUMN campaign.eligibility_criteria IS 'Free-text description of who can apply';
COMMENT ON COLUMN campaign.max_participants     IS 'Maximum accepted participants for SELECTIVE campaigns';
COMMENT ON COLUMN campaign.application_deadline IS 'Last date to submit applications for SELECTIVE campaigns';

-- ── 2. Create campaign_application table ─────────────────────────

CREATE TABLE IF NOT EXISTS campaign_application (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id         UUID        NOT NULL REFERENCES campaign(id)  ON DELETE CASCADE,
  user_id             UUID        NOT NULL REFERENCES users(id)     ON DELETE CASCADE,

  -- Social / portfolio fields (all optional except motivation)
  instagram_profile   TEXT,
  instagram_followers INTEGER,
  linkedin_profile    TEXT,
  linkedin_followers  INTEGER,
  portfolio_url       TEXT,
  resume_url          TEXT,
  motivation          TEXT        NOT NULL,
  previous_experience TEXT,

  -- Review state
  status              TEXT        NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING','SELECTED','REJECTED')),
  applied_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at         TIMESTAMPTZ,
  reviewed_by         UUID        REFERENCES users(id),

  -- One application per user per campaign
  CONSTRAINT uq_campaign_application UNIQUE (campaign_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_campaign_app_campaign ON campaign_application (campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_app_user     ON campaign_application (user_id);
CREATE INDEX IF NOT EXISTS idx_campaign_app_status   ON campaign_application (status);

COMMENT ON TABLE campaign_application IS 'Student applications to SELECTIVE ambassador programs';

-- ── 3. Row Level Security ─────────────────────────────────────────

ALTER TABLE campaign_application ENABLE ROW LEVEL SECURITY;

-- Students can read only their own applications
CREATE POLICY "student_read_own_applications"
  ON campaign_application FOR SELECT
  USING (user_id = auth.uid());

-- Students can INSERT their own application
CREATE POLICY "student_insert_application"
  ON campaign_application FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- Admins can read all applications
CREATE POLICY "admin_read_all_applications"
  ON campaign_application FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'ADMIN')
  );

-- Admins can update application status
CREATE POLICY "admin_update_application"
  ON campaign_application FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'ADMIN')
  );

-- ── 4. Helper: is_campaign_accessible ────────────────────────────
-- Returns TRUE if the current user can access campaign internal content.
-- Used by student pages as a server-side guard.

CREATE OR REPLACE FUNCTION is_campaign_accessible(p_campaign_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_type       TEXT;
  v_app_status TEXT;
BEGIN
  SELECT campaign_type INTO v_type
    FROM campaign
   WHERE id = p_campaign_id;

  -- Unknown campaign or OPEN → accessible
  IF v_type IS NULL OR v_type = 'OPEN' THEN
    RETURN TRUE;
  END IF;

  -- SELECTIVE: current user must have SELECTED status
  SELECT status INTO v_app_status
    FROM campaign_application
   WHERE campaign_id = p_campaign_id
     AND user_id = auth.uid();

  RETURN COALESCE(v_app_status = 'SELECTED', FALSE);
END;
$$;

GRANT EXECUTE ON FUNCTION is_campaign_accessible(UUID) TO authenticated;

-- ── 5. RPC: admin_review_applications (bulk accept/reject) ────────

CREATE OR REPLACE FUNCTION admin_review_applications(
  p_application_ids UUID[],
  p_action          TEXT,    -- 'SELECTED' or 'REJECTED'
  p_admin_id        UUID
)
RETURNS TABLE(updated_count INT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count              INT;
  v_app                RECORD;
  v_campaign_title     TEXT;
  v_notification_type  notification_type;
  v_notification_title TEXT;
  v_notification_msg   TEXT;
BEGIN
  -- Auth check
  IF NOT EXISTS (SELECT 1 FROM users WHERE users.id = p_admin_id AND users.role = 'ADMIN') THEN
    RAISE EXCEPTION 'Forbidden: caller is not an admin';
  END IF;

  -- Validate action
  IF p_action NOT IN ('SELECTED', 'REJECTED') THEN
    RAISE EXCEPTION 'Invalid action: must be SELECTED or REJECTED';
  END IF;

  -- Update applications
  UPDATE campaign_application
     SET status      = p_action,
         reviewed_at = now(),
         reviewed_by = p_admin_id
   WHERE id = ANY(p_application_ids)
     AND status = 'PENDING';

  GET DIAGNOSTICS v_count = ROW_COUNT;

  -- Set notification content
  IF p_action = 'SELECTED' THEN
    v_notification_type  := 'SUBMISSION_APPROVED';
    v_notification_title := 'Application Accepted 🎉';
    v_notification_msg   := 'Congratulations! You have been selected for the program. You now have full access to campaign tasks and sessions.';
  ELSE
    v_notification_type  := 'SUBMISSION_REJECTED';
    v_notification_title := 'Application Update';
    v_notification_msg   := 'Thank you for applying. Unfortunately you were not selected for this program. Keep an eye out for future opportunities!';
  END IF;

  -- Fire per-user notifications
  FOR v_app IN
    SELECT ca.user_id, ca.campaign_id, c.title AS campaign_title
      FROM campaign_application ca
      JOIN campaign c ON c.id = ca.campaign_id
     WHERE ca.id = ANY(p_application_ids)
  LOOP
    INSERT INTO notification(user_id, type, title, message, reference_id, reference_type)
    VALUES (
      v_app.user_id,
      v_notification_type,
      v_notification_title,
      v_notification_msg || ' Program: ' || v_app.campaign_title,
      v_app.campaign_id,
      'campaign'
    );
  END LOOP;

  RETURN QUERY SELECT v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION admin_review_applications(UUID[], TEXT, UUID) TO authenticated;

-- ── 6. RPC: get_my_applications ───────────────────────────────────
-- Returns all applications for the current authenticated student.

CREATE OR REPLACE FUNCTION get_my_applications()
RETURNS TABLE(
  id                  UUID,
  campaign_id         UUID,
  campaign_title      TEXT,
  campaign_type       TEXT,
  campaign_image_url  TEXT,
  campaign_status     TEXT,
  status              TEXT,
  applied_at          TIMESTAMPTZ,
  reviewed_at         TIMESTAMPTZ,
  motivation          TEXT,
  instagram_profile   TEXT,
  instagram_followers INTEGER,
  linkedin_profile    TEXT,
  linkedin_followers  INTEGER,
  portfolio_url       TEXT,
  resume_url          TEXT,
  previous_experience TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
    SELECT
      ca.id,
      ca.campaign_id,
      c.title           AS campaign_title,
      c.campaign_type,
      c.image_url       AS campaign_image_url,
      c.status          AS campaign_status,
      ca.status,
      ca.applied_at,
      ca.reviewed_at,
      ca.motivation,
      ca.instagram_profile,
      ca.instagram_followers,
      ca.linkedin_profile,
      ca.linkedin_followers,
      ca.portfolio_url,
      ca.resume_url,
      ca.previous_experience
    FROM campaign_application ca
    JOIN campaign c ON c.id = ca.campaign_id
   WHERE ca.user_id = auth.uid()
   ORDER BY ca.applied_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION get_my_applications() TO authenticated;

-- ── 7. RPC: get_campaign_applications (admin) ─────────────────────

CREATE OR REPLACE FUNCTION get_campaign_applications(p_campaign_id UUID)
RETURNS TABLE(
  id                  UUID,
  campaign_id         UUID,
  user_id             UUID,
  full_name           TEXT,
  email               TEXT,
  avatar_url          TEXT,
  instagram_profile   TEXT,
  instagram_followers INTEGER,
  linkedin_profile    TEXT,
  linkedin_followers  INTEGER,
  portfolio_url       TEXT,
  resume_url          TEXT,
  motivation          TEXT,
  previous_experience TEXT,
  status              TEXT,
  applied_at          TIMESTAMPTZ,
  reviewed_at         TIMESTAMPTZ,
  reviewed_by         UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Admin check
  IF NOT EXISTS (SELECT 1 FROM users WHERE users.id = auth.uid() AND users.role = 'ADMIN') THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  RETURN QUERY
    SELECT
      ca.id,
      ca.campaign_id,
      ca.user_id,
      u.full_name,
      u.email,
      u.avatar_url,
      ca.instagram_profile,
      ca.instagram_followers,
      ca.linkedin_profile,
      ca.linkedin_followers,
      ca.portfolio_url,
      ca.resume_url,
      ca.motivation,
      ca.previous_experience,
      ca.status,
      ca.applied_at,
      ca.reviewed_at,
      ca.reviewed_by
    FROM campaign_application ca
    JOIN users u ON u.id = ca.user_id
   WHERE ca.campaign_id = p_campaign_id
   ORDER BY
     CASE ca.status WHEN 'PENDING' THEN 0 WHEN 'SELECTED' THEN 1 ELSE 2 END,
     ca.applied_at ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION get_campaign_applications(UUID) TO authenticated;
