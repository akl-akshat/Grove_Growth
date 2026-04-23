-- ============================================================================
-- REVERT: 021_dual_mode_rewards.sql
-- ============================================================================
-- Purpose: Undo everything applied by 021_dual_mode_rewards.sql so that
--          026_dual_mode_rewards.sql can be applied cleanly.
--
-- Run this ENTIRE script in the Supabase SQL Editor, then immediately run
-- 026_dual_mode_rewards.sql.
--
-- NOTE: PostgreSQL does not allow removing enum values once added.
--       'REWARD_REDEEMED' added to notification_type is harmless — 026 uses
--       'REWARD_APPROVED' and 'REWARD_REJECTED' instead, so no conflict.
-- ============================================================================


-- ── 1. Drop RPCs created by 021 ──────────────────────────────────────────────

DROP FUNCTION IF EXISTS public.redeem_coupon_reward(UUID);
DROP FUNCTION IF EXISTS public.process_manual_redemption(UUID, TEXT, TEXT, DATE, TEXT);


-- ── 2. Drop RLS policies on reward_coupon ────────────────────────────────────

DROP POLICY IF EXISTS "Admin full access to reward_coupon" ON public.reward_coupon;


-- ── 3. Drop indexes on reward_coupon ─────────────────────────────────────────

DROP INDEX IF EXISTS public.idx_coupon_reward;
DROP INDEX IF EXISTS public.idx_coupon_unused;
DROP INDEX IF EXISTS public.idx_coupon_redemption;


-- ── 4. Drop reward_coupon table ───────────────────────────────────────────────
-- CASCADE also drops any FK references pointing into this table.

DROP TABLE IF EXISTS public.reward_coupon CASCADE;


-- ── 5. Remove columns added to redemption table by 021 ───────────────────────

ALTER TABLE public.redemption
  DROP COLUMN IF EXISTS coupon_code,
  DROP COLUMN IF EXISTS rejection_reason,
  DROP COLUMN IF EXISTS delivery_date,
  DROP COLUMN IF EXISTS delivery_notes,
  DROP COLUMN IF EXISTS processed_by,
  DROP COLUMN IF EXISTS processed_at;


-- ── 6. Remove fulfillment_type column from reward table ──────────────────────

ALTER TABLE public.reward
  DROP COLUMN IF EXISTS fulfillment_type;


-- ── 7. Drop the fulfillment_type enum (021 used a plain name, 026 uses a 
--       prefixed name so there is no collision — but drop it anyway) ──────────

DROP TYPE IF EXISTS public.fulfillment_type;


-- ============================================================================
-- VERIFICATION — run these to confirm clean state before applying 026:
-- ============================================================================
--
--   SELECT column_name FROM information_schema.columns
--   WHERE table_name = 'reward' AND column_name = 'fulfillment_type';
--   → should return 0 rows
--
--   SELECT column_name FROM information_schema.columns
--   WHERE table_name = 'redemption'
--     AND column_name IN ('coupon_code','rejection_reason','delivery_date','delivery_notes','processed_by','processed_at');
--   → should return 0 rows
--
--   SELECT to_regclass('public.reward_coupon');
--   → should return NULL
--
--   SELECT typname FROM pg_type WHERE typname = 'fulfillment_type';
--   → should return 0 rows
--
-- If all 4 checks pass → run 026_dual_mode_rewards.sql
-- ============================================================================
