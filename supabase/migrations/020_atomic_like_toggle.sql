-- ============================================================================
-- GROVE GROWTH — Atomic Like Toggle RPC
-- Step 20: Replace manual like counter with an atomic toggle function
-- ============================================================================
--
-- PROBLEM:
--   The frontend was manually inserting/deleting from post_like and then
--   running a separate UPDATE on post.likes_count. This caused two bugs:
--   1. The unique constraint (uq_post_like) silently rejects duplicate
--      inserts so the UI counter drifts (posts appear to have 1 like stuck).
--   2. Race conditions between the SELECT and UPDATE produce wrong counts
--      under concurrent usage.
--
-- FIX:
--   Single atomic function:
--   - Tries to delete the like row first (unlike path)
--   - If no row was deleted, inserts a new one (like path)
--   - Uses FOUND to determine which path was taken
--   - Recalculates likes_count from real row count to prevent drift
--   - Returns { liked, likes_count } JSON
--
-- ============================================================================

CREATE OR REPLACE FUNCTION public.toggle_post_like(
  p_post_id UUID,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _liked      BOOLEAN;
  _new_count  INTEGER;
BEGIN
  -- Attempt to delete (unlike path)
  DELETE FROM post_like
  WHERE post_id = p_post_id AND user_id = p_user_id;

  IF FOUND THEN
    -- Was liked → now unliked
    _liked := false;
  ELSE
    -- Was not liked → insert (like path); ignore if constraint fires
    INSERT INTO post_like (post_id, user_id)
    VALUES (p_post_id, p_user_id)
    ON CONFLICT (post_id, user_id) DO NOTHING;
    _liked := true;
  END IF;

  -- Recount from actual rows to keep counter accurate
  SELECT COUNT(*)::INTEGER INTO _new_count
  FROM post_like WHERE post_id = p_post_id;

  -- Sync the cached counter column
  UPDATE post SET likes_count = _new_count WHERE id = p_post_id;

  RETURN jsonb_build_object(
    'liked',       _liked,
    'likes_count', _new_count
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.toggle_post_like TO authenticated;

-- ============================================================================
-- END OF STEP 20
-- ============================================================================
