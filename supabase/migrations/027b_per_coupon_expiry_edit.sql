-- ============================================================================
-- GROVE GROWTH — Coupon Expiry: Per-Code Edit
-- Addendum to 027_coupon_expiry.sql
-- ============================================================================
-- Run in Supabase SQL Editor after 027_coupon_expiry.sql.
-- Adds: admin_update_coupon_expiry(p_coupon_id, p_expires_at)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.admin_update_coupon_expiry(
  p_coupon_id  UUID,
  p_expires_at DATE    -- pass NULL to clear expiry
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _admin_id UUID;
  _coupon   RECORD;
BEGIN
  _admin_id := auth.uid();

  IF NOT EXISTS (SELECT 1 FROM users WHERE id = _admin_id AND role = 'ADMIN') THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  SELECT id, reward_id, code, is_used, expires_at
  INTO _coupon
  FROM reward_coupon
  WHERE id = p_coupon_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Coupon not found';
  END IF;

  IF _coupon.is_used THEN
    RAISE EXCEPTION 'Cannot change expiry of an already-used coupon';
  END IF;

  -- Allow NULL (remove expiry) or any future date
  IF p_expires_at IS NOT NULL AND p_expires_at < CURRENT_DATE THEN
    RAISE EXCEPTION 'Expiry date cannot be in the past';
  END IF;

  UPDATE reward_coupon
  SET expires_at = p_expires_at
  WHERE id = p_coupon_id;

  -- Recalculate reward stock (available = non-used, non-expired)
  UPDATE reward
  SET stock = (
    SELECT COUNT(*)
    FROM reward_coupon rc
    WHERE rc.reward_id = _coupon.reward_id
      AND rc.is_used = false
      AND (rc.expires_at IS NULL OR rc.expires_at >= CURRENT_DATE)
  )
  WHERE id = _coupon.reward_id;

  RETURN jsonb_build_object(
    'coupon_id',   p_coupon_id,
    'code',        _coupon.code,
    'expires_at',  p_expires_at::TEXT
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_coupon_expiry(UUID, DATE) TO authenticated;

-- ============================================================================
-- END OF PATCH
-- ============================================================================
