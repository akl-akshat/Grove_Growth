-- ============================================================================
-- GROVE GROWTH — Full PostgreSQL Schema
-- Step 1: Database Schema (Tables, Constraints, Indexes)
-- ============================================================================
-- Target: Supabase (PostgreSQL 15+)
-- No RLS, triggers, or functions in this file — Step 2+ handles those.
-- ============================================================================

-- ────────────────────────────────────────────────────────────────────────────
-- ENUM TYPES
-- ────────────────────────────────────────────────────────────────────────────

CREATE TYPE user_role            AS ENUM ('ADMIN', 'STUDENT');
CREATE TYPE verification_status  AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');
CREATE TYPE campaign_status      AS ENUM ('DRAFT', 'ACTIVE', 'ENDED');
CREATE TYPE task_status          AS ENUM ('DRAFT', 'ACTIVE', 'CLOSED');
CREATE TYPE submission_type      AS ENUM ('FILE', 'URL', 'FORM');
CREATE TYPE review_status        AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE enrollment_status    AS ENUM ('ENROLLED', 'COMPLETED', 'DROPPED');
CREATE TYPE points_tx_type       AS ENUM (
  'TASK_REWARD',         -- points earned from approved submission
  'DAILY_CHECKIN',       -- daily check-in bonus
  'SPIN_WHEEL',          -- spin wheel reward
  'REWARD_REDEMPTION',   -- deduction when redeeming a reward
  'ADMIN_ADJUSTMENT',    -- manual admin adjustment
  'BADGE_BONUS'          -- bonus points from earning a badge
);
CREATE TYPE notification_type    AS ENUM (
  'SUBMISSION_APPROVED',
  'SUBMISSION_REJECTED',
  'POINTS_AWARDED',
  'BADGE_EARNED',
  'CAMPAIGN_LAUNCHED',
  'TASK_DEADLINE',
  'VERIFICATION_UPDATE',
  'REWARD_REDEEMED',
  'SYSTEM'
);

-- ────────────────────────────────────────────────────────────────────────────
-- 1. COLLEGE
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE college (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  city        TEXT,
  state       TEXT,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_college_active ON college (is_active) WHERE is_active = true;

-- ────────────────────────────────────────────────────────────────────────────
-- 2. USER  (public.users — mirrors Supabase auth.users)
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE users (
  id                   UUID PRIMARY KEY,                   -- same as auth.users.id
  email                TEXT NOT NULL UNIQUE,
  full_name            TEXT NOT NULL,
  phone                TEXT,
  avatar_url           TEXT,
  role                 user_role NOT NULL DEFAULT 'STUDENT',
  verification_status  verification_status NOT NULL DEFAULT 'PENDING',
  verification_doc_url TEXT,                                -- uploaded ID / college doc
  college_id           UUID REFERENCES college(id) ON DELETE SET NULL,
  cached_points        INTEGER NOT NULL DEFAULT 0,          -- denormalized; updated via trigger
  level                INTEGER NOT NULL DEFAULT 1,
  streak_days          INTEGER NOT NULL DEFAULT 0,
  last_checkin_date    DATE,                                -- tracks streak continuity
  is_active            BOOLEAN NOT NULL DEFAULT true,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_users_role           ON users (role);
CREATE INDEX idx_users_college        ON users (college_id);
CREATE INDEX idx_users_verification   ON users (verification_status);
CREATE INDEX idx_users_cached_points  ON users (cached_points DESC);  -- leaderboard
CREATE INDEX idx_users_email          ON users (email);

-- ────────────────────────────────────────────────────────────────────────────
-- 3. CAMPAIGN
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE campaign (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title        TEXT NOT NULL,
  description  TEXT,
  brand_name   TEXT,
  status       campaign_status NOT NULL DEFAULT 'DRAFT',
  start_date   DATE NOT NULL,
  end_date     DATE NOT NULL,
  created_by   UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_campaign_dates CHECK (end_date >= start_date)
);

CREATE INDEX idx_campaign_status    ON campaign (status);
CREATE INDEX idx_campaign_dates     ON campaign (start_date, end_date);
CREATE INDEX idx_campaign_created_by ON campaign (created_by);

-- ────────────────────────────────────────────────────────────────────────────
-- 4. TASK
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE task (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id      UUID NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
  title            TEXT NOT NULL,
  description      TEXT,
  points_reward    INTEGER NOT NULL DEFAULT 0 CHECK (points_reward >= 0),
  submission_type  submission_type NOT NULL DEFAULT 'FILE',
  max_capacity     INTEGER CHECK (max_capacity > 0),       -- NULL = unlimited
  deadline         TIMESTAMPTZ,
  status           task_status NOT NULL DEFAULT 'DRAFT',
  created_by       UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_task_campaign    ON task (campaign_id);
CREATE INDEX idx_task_status      ON task (status);
CREATE INDEX idx_task_deadline    ON task (deadline);
CREATE INDEX idx_task_created_by  ON task (created_by);

-- ────────────────────────────────────────────────────────────────────────────
-- 5. ENROLLMENT  (CRITICAL JOIN TABLE)
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE enrollment (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_id     UUID NOT NULL REFERENCES task(id) ON DELETE CASCADE,
  status      enrollment_status NOT NULL DEFAULT 'ENROLLED',
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,

  -- CRITICAL: No duplicate enrollment
  CONSTRAINT uq_enrollment_user_task UNIQUE (user_id, task_id)
);

CREATE INDEX idx_enrollment_user ON enrollment (user_id);
CREATE INDEX idx_enrollment_task ON enrollment (task_id);
CREATE INDEX idx_enrollment_status ON enrollment (status);

-- ────────────────────────────────────────────────────────────────────────────
-- 6. SUBMISSION
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE submission (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id  UUID NOT NULL REFERENCES enrollment(id) ON DELETE CASCADE,
  -- NO user_id / task_id here — derive via enrollment to prevent inconsistency
  file_url       TEXT,                        -- for FILE submissions
  link_url       TEXT,                        -- for URL submissions
  form_data      JSONB,                       -- for FORM submissions
  notes          TEXT,
  status         review_status NOT NULL DEFAULT 'PENDING',
  reviewed_by    UUID REFERENCES users(id),
  reviewed_at    TIMESTAMPTZ,
  review_notes   TEXT,
  submitted_at   TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Enforce only ONE submission type field is populated per row.
  -- Prevents mixed data (e.g. file_url + link_url both set).
  CONSTRAINT chk_submission_single_type CHECK (
    (CASE WHEN file_url  IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN link_url  IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN form_data IS NOT NULL THEN 1 ELSE 0 END)
    <= 1
  )
);

CREATE INDEX idx_submission_enrollment ON submission (enrollment_id);
CREATE INDEX idx_submission_status     ON submission (status);
CREATE INDEX idx_submission_reviewed   ON submission (reviewed_by);

-- ────────────────────────────────────────────────────────────────────────────
-- 7. POINTS TRANSACTION  (SINGLE SOURCE OF TRUTH FOR POINTS)
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE points_transaction (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount         INTEGER NOT NULL CHECK (amount <> 0),  -- positive = earn, negative = spend; zero disallowed
  type           points_tx_type NOT NULL,
  description    TEXT,
  reference_id   UUID,                        -- e.g. submission_id, redemption_id, etc.
  reference_type TEXT,                        -- e.g. 'submission', 'redemption', 'checkin'
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_points_tx_user     ON points_transaction (user_id);
CREATE INDEX idx_points_tx_type     ON points_transaction (type);
CREATE INDEX idx_points_tx_created  ON points_transaction (created_at DESC);
CREATE INDEX idx_points_tx_ref      ON points_transaction (reference_id);

-- ────────────────────────────────────────────────────────────────────────────
-- 8. BADGE
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE badge (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL UNIQUE,
  description   TEXT,
  icon          TEXT,                          -- Material Symbols icon name
  criteria_type TEXT NOT NULL,                 -- e.g. 'tasks_completed', 'streak_days', 'total_points'
  criteria_value INTEGER NOT NULL DEFAULT 1,  -- threshold to earn
  bonus_points  INTEGER NOT NULL DEFAULT 0,   -- points awarded on earning
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ────────────────────────────────────────────────────────────────────────────
-- 9. USER BADGE
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE user_badge (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge_id   UUID NOT NULL REFERENCES badge(id) ON DELETE CASCADE,
  earned_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Each badge earned only once per user
  CONSTRAINT uq_user_badge UNIQUE (user_id, badge_id)
);

CREATE INDEX idx_user_badge_user ON user_badge (user_id);

-- ────────────────────────────────────────────────────────────────────────────
-- 10. DAILY CHECK-IN
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE daily_checkin (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  checkin_date DATE NOT NULL DEFAULT CURRENT_DATE,
  points_earned INTEGER NOT NULL DEFAULT 10,
  streak_count INTEGER NOT NULL DEFAULT 1,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- CRITICAL: Only ONE check-in per user per day
  CONSTRAINT uq_daily_checkin UNIQUE (user_id, checkin_date)
);

CREATE INDEX idx_checkin_user ON daily_checkin (user_id);
CREATE INDEX idx_checkin_date ON daily_checkin (checkin_date DESC);

-- ────────────────────────────────────────────────────────────────────────────
-- 11. SPIN WHEEL RECORD
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE spin_wheel_record (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  points_won     INTEGER NOT NULL DEFAULT 0 CHECK (points_won >= 0),
  prize_label    TEXT,                        -- e.g. "50 Coins", "Try Again", "100 Coins"
  spun_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  spin_date      DATE NOT NULL DEFAULT CURRENT_DATE,

  -- Max 1 spin per user per day
  CONSTRAINT uq_spin_per_day UNIQUE (user_id, spin_date)
);

CREATE INDEX idx_spin_user ON spin_wheel_record (user_id);

-- ────────────────────────────────────────────────────────────────────────────
-- 12. REWARD
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE reward (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name         TEXT NOT NULL,
  description  TEXT,
  icon         TEXT,
  category     TEXT,                          -- e.g. 'Vouchers', 'Merch', 'Experience'
  cost_points  INTEGER NOT NULL CHECK (cost_points > 0),
  stock        INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  is_active    BOOLEAN NOT NULL DEFAULT true,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_reward_active ON reward (is_active) WHERE is_active = true;

-- ────────────────────────────────────────────────────────────────────────────
-- 13. REDEMPTION
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE redemption (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reward_id   UUID NOT NULL REFERENCES reward(id) ON DELETE RESTRICT,
  points_spent INTEGER NOT NULL CHECK (points_spent > 0),
  status       TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'FULFILLED', 'CANCELLED')),
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  fulfilled_at TIMESTAMPTZ
);

CREATE INDEX idx_redemption_user   ON redemption (user_id);
CREATE INDEX idx_redemption_reward ON redemption (reward_id);

-- ────────────────────────────────────────────────────────────────────────────
-- 14. POST  (Community Feed)
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE post (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content     TEXT NOT NULL,
  media_url   TEXT,
  tag         TEXT,                            -- e.g. '#RedBullRush'
  likes_count INTEGER NOT NULL DEFAULT 0,      -- denormalized counter
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_post_user     ON post (user_id);
CREATE INDEX idx_post_created  ON post (created_at DESC);

-- ────────────────────────────────────────────────────────────────────────────
-- 15. POST LIKE
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE post_like (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id    UUID NOT NULL REFERENCES post(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- CRITICAL: One like per user per post
  CONSTRAINT uq_post_like UNIQUE (user_id, post_id)
);

CREATE INDEX idx_like_post ON post_like (post_id);
CREATE INDEX idx_like_user ON post_like (user_id);

-- ────────────────────────────────────────────────────────────────────────────
-- 16. COMMENT
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE comment (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id    UUID NOT NULL REFERENCES post(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_comment_post ON comment (post_id);
CREATE INDEX idx_comment_user ON comment (user_id);

-- ────────────────────────────────────────────────────────────────────────────
-- 17. NOTIFICATION
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE notification (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type            notification_type NOT NULL,
  title           TEXT NOT NULL,
  message         TEXT,
  reference_id    UUID,                       -- links to related entity (submission, badge, etc.)
  reference_type  TEXT,                       -- e.g. 'submission', 'badge', 'campaign', 'redemption'
  is_read         BOOLEAN NOT NULL DEFAULT false,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notification_user    ON notification (user_id);
CREATE INDEX idx_notification_unread  ON notification (user_id, is_read) WHERE is_read = false;
CREATE INDEX idx_notification_created ON notification (created_at DESC);
CREATE INDEX idx_notification_ref     ON notification (reference_type, reference_id);

-- ============================================================================
-- END OF STEP 1 — SCHEMA ONLY
-- No RLS, no triggers, no functions. Those come in Steps 2-7.
-- ============================================================================
