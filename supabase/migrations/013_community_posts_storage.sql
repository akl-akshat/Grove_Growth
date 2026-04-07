-- ============================================================================
-- GROVE GROWTH — Community Posts Storage Bucket
-- Step 13: Public bucket for community post media (images and videos)
-- ============================================================================
--
-- WHY A PUBLIC BUCKET:
--   Community posts are visible to all authenticated users (post_select_all
--   RLS policy). Using a public bucket means we can store a permanent public
--   URL directly in post.media_url without needing signed URLs.
--   This is safe because the content is intentionally shared by the student.
--
-- PATH CONVENTION:
--   community-posts: {user_id}/{timestamp}_{filename}
--
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'community-posts',
  'community-posts',
  true,                     -- PUBLIC bucket (URLs work without a token)
  5242880,                  -- 5 MB max per file
  ARRAY[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'video/mp4', 'video/quicktime', 'video/webm'
  ]
)
ON CONFLICT (id) DO NOTHING;


-- ── SELECT: Anyone can read (public bucket, but add policy for explicitness)
CREATE POLICY community_posts_select ON storage.objects
  FOR SELECT USING (bucket_id = 'community-posts');

-- ── INSERT: Authenticated users upload into their own folder
CREATE POLICY community_posts_insert ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'community-posts'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- ── DELETE: User can delete their own, admin can delete any
CREATE POLICY community_posts_delete ON storage.objects
  FOR DELETE USING (
    bucket_id = 'community-posts'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

-- ============================================================================
-- END OF STEP 13
-- ============================================================================
--
-- Run BEFORE using the community post feature.
-- The public URL format for uploaded files will be:
--   {SUPABASE_URL}/storage/v1/object/public/community-posts/{user_id}/{filename}
--
-- ============================================================================
