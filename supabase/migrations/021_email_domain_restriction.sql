-- ============================================================================
-- GROVE GROWTH — Email Domain Restriction
-- Restrict user sign-up to @iiitd.ac.in emails only.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _role user_role;
  _full_name TEXT;
  _college_id UUID;
BEGIN
  -- Domain restriction check: block any non-iiitd domains
  IF LOWER(NEW.email) NOT LIKE '%@iiitd.ac.in' THEN
    RAISE EXCEPTION 'Registration is restricted to @iiitd.ac.in domain only.';
  END IF;

  -- FIX: ALWAYS force role to STUDENT on self-signup.
  -- Admins are only created by existing admins updating the role later.
  -- This prevents role escalation via signup metadata.
  _role := 'STUDENT';

  -- Extract name from metadata or email
  _full_name := COALESCE(
    NEW.raw_user_meta_data ->> 'full_name',
    NEW.raw_user_meta_data ->> 'name',
    split_part(NEW.email, '@', 1)
  );

  -- FIX: Safe college_id cast — invalid UUID won't crash the trigger
  BEGIN
    _college_id := (NEW.raw_user_meta_data ->> 'college_id')::UUID;
  EXCEPTION WHEN OTHERS THEN
    _college_id := NULL;
  END;

  -- Insert public profile
  INSERT INTO public.users (
    id,
    email,
    full_name,
    role,
    college_id,
    avatar_url,
    verification_status
  ) VALUES (
    NEW.id,
    LOWER(NEW.email),  -- FIX: normalize email to prevent case-duplicate issues
    _full_name,
    _role,
    _college_id,
    NEW.raw_user_meta_data ->> 'avatar_url',
    'PENDING'  -- all signups start PENDING; admin verifies later
  );

  -- Sync role into JWT app_metadata so frontend can read it from the token
  UPDATE auth.users
  SET raw_app_meta_data = 
    COALESCE(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', _role::text)
  WHERE id = NEW.id;

  RETURN NEW;
END;
$$;
