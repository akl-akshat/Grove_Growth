-- ============================================================================
-- GROVE GROWTH — User Account Deletion
-- Step 11: Secure Account Self-Deletion
-- ============================================================================
--
-- Exposes a secure RPC allowing authenticated students/admins to permanently 
-- delete their own `auth.users` identity. 
--
-- Thanks to Supabase's extensive ON DELETE CASCADE structure, destroying the 
-- auth row automatically wipes `public.users` and their submissions, tasks, 
-- etc. keeping the database free of orphaned references.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.delete_own_account()
RETURNS void 
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Strict validation: Only logged in users can trigger this function.
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Bypasses schema privileges to directly wipe the core Supabase auth record.
  DELETE FROM auth.users WHERE id = auth.uid();
END;
$$;

-- Grant execution to authenticated users mapping so it can be called seamlessly through the JS Client.
GRANT EXECUTE ON FUNCTION public.delete_own_account() TO authenticated;
