-- ============================================================================
-- GROVE GROWTH — Image Upload Support
-- Migration 024: image_url columns + campaign-images storage bucket
-- ============================================================================
-- Additive only — no existing data or constraints are modified.
--
-- Adds:
--   campaign.image_url   TEXT  → banner image for campaigns
--   task.image_url       TEXT  → optional thumbnail for tasks
--   Storage bucket: campaign-images (public read, admin write)
-- ============================================================================


-- ── 1. Add image_url to campaign ────────────────────────────────────────────

ALTER TABLE public.campaign
  ADD COLUMN IF NOT EXISTS image_url TEXT;

COMMENT ON COLUMN public.campaign.image_url IS
  'Public URL of the campaign banner image stored in campaign-images bucket.';


-- ── 2. Add image_url to task ─────────────────────────────────────────────────

ALTER TABLE public.task
  ADD COLUMN IF NOT EXISTS image_url TEXT;

COMMENT ON COLUMN public.task.image_url IS
  'Optional public URL of the task thumbnail stored in campaign-images bucket.';


-- ── 3. Create campaign-images storage bucket ─────────────────────────────────
-- Public bucket: images are served directly via the Supabase CDN URL.
-- No signed URLs needed — simplifies frontend display.
-- Max file size: 5 MB per image.
-- Allowed types: common web image formats only.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'campaign-images',
  'campaign-images',
  true,                   -- public: images served via CDN without auth
  5242880,                -- 5 MB max per image
  ARRAY[
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp'
  ]
)
ON CONFLICT (id) DO NOTHING;


-- ── 4. Storage policies for campaign-images ──────────────────────────────────

-- SELECT: public readable (bucket is public, but explicit policy is best practice)
CREATE POLICY "campaign_images_public_read" ON storage.objects
  FOR SELECT
  USING (bucket_id = 'campaign-images');

-- INSERT: admins only
CREATE POLICY "campaign_images_admin_insert" ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'campaign-images'
    AND public.is_admin()
  );

-- UPDATE: admins only (replace an image)
CREATE POLICY "campaign_images_admin_update" ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'campaign-images'
    AND public.is_admin()
  );

-- DELETE: admins only
CREATE POLICY "campaign_images_admin_delete" ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'campaign-images'
    AND public.is_admin()
  );


-- ============================================================================
-- END OF MIGRATION 024
-- ============================================================================
-- Run in Supabase SQL Editor.
-- After applying, the frontend ImageUpload component will be able to:
--   1. Upload to campaign-images/{campaign_id | task_id}/{filename}
--   2. Store the resulting public URL in campaign.image_url / task.image_url
--   3. Frontend reads image_url from API and displays it
-- ============================================================================
