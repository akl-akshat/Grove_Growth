-- ============================================================================
-- GROVE GROWTH — Storage Design
-- Step 4: Supabase Storage Buckets + Access Policies
-- ============================================================================
-- Two buckets:
--   1. submissions     → task proof uploads (images, videos, PDFs)
--   2. verification-docs → KYC / college verification documents
--
-- PATH CONVENTIONS:
--   submissions:        {user_id}/{enrollment_id}/{filename}
--   verification-docs:  {user_id}/{filename}
--
-- Supabase Storage uses its OWN policy system (not table RLS).
-- Policies are SQL-based and reference `auth.uid()`, `bucket_id`,
-- and the `name` (full object path) of the file.
-- ============================================================================


-- ────────────────────────────────────────────────────────────────────────────
-- 1. CREATE BUCKETS
-- ────────────────────────────────────────────────────────────────────────────
-- Run via Supabase Dashboard > Storage > New Bucket, OR via SQL:

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'submissions',
    'submissions',
    false,                    -- private bucket (requires auth)
    52428800,                 -- 50 MB max per file
    ARRAY[
      'image/jpeg', 'image/png', 'image/webp', 'image/gif',
      'video/mp4', 'video/quicktime',
      'application/pdf',
      'application/zip'
    ]
  ),
  (
    'verification-docs',
    'verification-docs',
    false,                    -- private bucket
    10485760,                 -- 10 MB max per file
    ARRAY[
      'image/jpeg', 'image/png', 'image/webp',
      'application/pdf'
    ]
  )
ON CONFLICT (id) DO NOTHING;


-- ════════════════════════════════════════════════════════════════════════════
-- 2. STORAGE POLICIES — submissions BUCKET
-- ════════════════════════════════════════════════════════════════════════════

-- ── SELECT (Download / View) ──
-- Students can view their own submission files.
-- Admins can view all submission files (for review).

CREATE POLICY submissions_select ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'submissions'
    AND (
      -- Owner: path starts with their user_id
      (storage.foldername(name))[1] = auth.uid()::text
      -- Admin: can see everything
      OR public.is_admin()
    )
  );

-- ── INSERT (Upload) ──
-- Students upload into their own folder ONLY.
-- Path must be: {user_id}/...

CREATE POLICY submissions_insert ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'submissions'
    AND (
      -- Students can only upload into their own directory
      (storage.foldername(name))[1] = auth.uid()::text
      -- Admins can upload anywhere (rare, but supported)
      OR public.is_admin()
    )
  );

-- ── UPDATE (Replace / Rename) ──
-- Students can update their own files.
-- Admins can update any.

CREATE POLICY submissions_update ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'submissions'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

-- ── DELETE ──
-- Only admins can delete submission files (evidence preservation).

CREATE POLICY submissions_delete ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'submissions'
    AND public.is_admin()
  );


-- ════════════════════════════════════════════════════════════════════════════
-- 3. STORAGE POLICIES — verification-docs BUCKET
-- ════════════════════════════════════════════════════════════════════════════

-- ── SELECT (Download / View) ──
-- Students can view their OWN verification docs.
-- Admins can view all (for verification queue).

CREATE POLICY verification_docs_select ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'verification-docs'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

-- ── INSERT (Upload) ──
-- Students upload their own verification documents.

CREATE POLICY verification_docs_insert ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'verification-docs'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

-- ── UPDATE ──
-- Students can re-upload (replace) their own docs.
-- Admins can update any.

CREATE POLICY verification_docs_update ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'verification-docs'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

-- ── DELETE ──
-- Only admins can delete verification docs.

CREATE POLICY verification_docs_delete ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'verification-docs'
    AND public.is_admin()
  );


-- ============================================================================
-- END OF STEP 4 — STORAGE DESIGN
-- ============================================================================
--
-- FRONTEND USAGE:
--
--   // Upload a submission proof file
--   const { data, error } = await supabase.storage
--     .from('submissions')
--     .upload(`${userId}/${enrollmentId}/${file.name}`, file);
--
--   // Get a signed URL for viewing (private bucket)
--   const { data: urlData } = await supabase.storage
--     .from('submissions')
--     .createSignedUrl(`${userId}/${enrollmentId}/${fileName}`, 3600);
--
--   // Upload verification doc
--   const { data, error } = await supabase.storage
--     .from('verification-docs')
--     .upload(`${userId}/college_id.pdf`, file);
--
--   // Admin: list all docs for a user
--   const { data: files } = await supabase.storage
--     .from('verification-docs')
--     .list(targetUserId);
--
-- PATH STRUCTURE:
--
--   submissions/
--   ├── {user_id}/
--   │   ├── {enrollment_id}/
--   │   │   ├── photo_proof.jpg
--   │   │   ├── video_proof.mp4
--   │   │   └── receipt.pdf
--   │   └── {enrollment_id}/
--   │       └── screenshot.png
--
--   verification-docs/
--   ├── {user_id}/
--   │   ├── college_id.pdf
--   │   └── student_card.jpg
--
-- ACCESS MATRIX:
--
--   ┌─────────────────────┬────────────┬────────────┐
--   │ Action              │ Student    │ Admin      │
--   ├─────────────────────┼────────────┼────────────┤
--   │ Upload own files    │ ✅          │ ✅          │
--   │ View own files      │ ✅          │ ✅          │
--   │ View others' files  │ ❌          │ ✅          │
--   │ Replace own files   │ ✅          │ ✅          │
--   │ Delete files        │ ❌          │ ✅          │
--   └─────────────────────┴────────────┴────────────┘
--
-- ============================================================================
