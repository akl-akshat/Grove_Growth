-- ============================================================================
-- GROVE GROWTH — Task Multi-Image Slideshow
-- Migration 025: Add image_urls TEXT[] to task
-- ============================================================================
-- Adds an array column for multiple task images (slideshow support).
-- campaign.image_url (single banner) is unaffected — tasks get image_urls[].
-- Safe to run multiple times — IF NOT EXISTS guard.
-- ============================================================================

ALTER TABLE public.task
  ADD COLUMN IF NOT EXISTS image_urls TEXT[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN public.task.image_urls IS
  'Array of public URLs for task slideshow images, stored in campaign-images bucket.
   Empty array = no images. First element is shown as thumbnail on task cards.';

-- ============================================================================
-- END OF MIGRATION 025
-- ============================================================================
