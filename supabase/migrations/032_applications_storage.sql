-- ============================================================
-- Migration 032: Applications Storage Bucket
-- Creates the 'applications' bucket for storing resume files.
-- Configures storage policies so students can upload/view their
-- own files and admins can view/review them.
-- ============================================================

-- ── 1. Create applications storage bucket ─────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'applications',
  'applications',
  false,                  -- private: files accessed via signed URLs for security
  10485760,               -- 10 MB max per file
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- ── 2. Storage policies for applications ──────────────────────

-- SELECT: Students can view/download their own applications resumes, admins can view all
CREATE POLICY "applications_select" ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'applications'
    AND (
      -- Owner: path starts with their user_id
      (storage.foldername(name))[1] = auth.uid()::text
      -- Admin: can see all resumes
      OR public.is_admin()
    )
  );

-- INSERT: Students can upload to their own folder, admins can upload anywhere
CREATE POLICY "applications_insert" ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'applications'
    AND (
      -- Students can only upload into their own directory
      (storage.foldername(name))[1] = auth.uid()::text
      -- Admins can upload anywhere
      OR public.is_admin()
    )
  );

-- UPDATE: Students can replace their own resume files
CREATE POLICY "applications_update" ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'applications'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

-- DELETE: Only admins can delete resume files
CREATE POLICY "applications_delete" ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'applications'
    AND public.is_admin()
  );
