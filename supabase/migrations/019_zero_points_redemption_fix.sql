-- ============================================================================
-- GROVE GROWTH — Spin Wheel: Fix Redemption Zero Points Constraint
-- Step 19: Allow zero points_spent in the redemption table for auto-redeemed
--          spin wheel voucher wins.
-- ============================================================================
--
-- PROBLEM:
--   The original schema enforces `points_spent > 0` on the redemption table.
--   When the spin wheel tries to create an automatic redemption for a voucher
--   win (with `points_spent = 0`), it violates `redemption_points_spent_check`.
--
-- FIX:
--   Drop the strict > 0 constraint and add a >= 0 constraint to allow
--   free/awarded redemptions.
-- ============================================================================

-- Drop the existing > 0 constraint
ALTER TABLE public.redemption 
  DROP CONSTRAINT IF EXISTS redemption_points_spent_check;

-- Add the new >= 0 constraint
ALTER TABLE public.redemption 
  ADD CONSTRAINT redemption_points_spent_check 
  CHECK (points_spent >= 0);

-- ============================================================================
-- END OF STEP 19
-- ============================================================================
