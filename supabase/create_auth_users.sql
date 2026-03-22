-- ============================================================================
-- create_auth_users_v2.sql — CLEAN SLATE VERSION
-- Run this in Supabase SQL Editor:
-- https://supabase.com/dashboard/project/xvkcdegltedxpbhflawj/sql/new
-- ============================================================================

-- PART 1: Remove any broken auth rows from previous attempts
DELETE FROM auth.identities WHERE user_id IN (
  'b0000001-0000-0000-0000-000000000001',
  'a0000001-0000-0000-0000-000000000001'
);
DELETE FROM auth.sessions WHERE user_id IN (
  'b0000001-0000-0000-0000-000000000001',
  'a0000001-0000-0000-0000-000000000001'
);
DELETE FROM auth.users WHERE id IN (
  'b0000001-0000-0000-0000-000000000001',
  'a0000001-0000-0000-0000-000000000001'
);

-- PART 2: Patch trigger to handle existing public.users rows
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _full_name TEXT;
  _college_id UUID;
BEGIN
  _full_name := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    split_part(NEW.email, '@', 1)
  );
  BEGIN
    _college_id := (NEW.raw_user_meta_data->>'college_id')::UUID;
  EXCEPTION WHEN OTHERS THEN
    _college_id := NULL;
  END;
  INSERT INTO public.users (
    id, email, full_name, role, college_id, avatar_url, verification_status
  ) VALUES (
    NEW.id, LOWER(NEW.email), _full_name, 'STUDENT',
    _college_id, NEW.raw_user_meta_data->>'avatar_url', 'PENDING'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- PART 3: Insert Ishaan Sharma (Student — leaderboard #1, 1650 pts)
INSERT INTO auth.users (
  instance_id, id, aud, role,
  email, encrypted_password,
  email_confirmed_at, invited_at,
  confirmation_token, confirmation_sent_at,
  recovery_token, recovery_sent_at,
  email_change_token_new, email_change, email_change_sent_at,
  last_sign_in_at,
  raw_app_meta_data, raw_user_meta_data,
  is_super_admin, created_at, updated_at,
  phone, phone_confirmed_at, phone_change, phone_change_token, phone_change_sent_at,
  email_change_token_current, email_change_confirm_status,
  banned_until, reauthentication_token, reauthentication_sent_at,
  is_sso_user, deleted_at
) VALUES (
  '00000000-0000-0000-0000-000000000000',
  'b0000001-0000-0000-0000-000000000001',
  'authenticated', 'authenticated',
  'ishaan.sharma@test.com',
  crypt('password123', gen_salt('bf')),
  now(), null,
  '', null,
  '', null,
  '', '', null,
  now(),
  '{"provider":"email","providers":["email"]}',
  '{"full_name":"Ishaan Sharma"}',
  false, now(), now(),
  null, null, '', '', null,
  '', 0,
  null, '', null,
  false, null
);

INSERT INTO auth.identities (
  id, user_id, provider_id, provider,
  identity_data, created_at, updated_at, last_sign_in_at
) VALUES (
  'b0000001-0000-0000-0000-000000000001',
  'b0000001-0000-0000-0000-000000000001',
  'ishaan.sharma@test.com',
  'email',
  '{"sub":"b0000001-0000-0000-0000-000000000001","email":"ishaan.sharma@test.com","email_verified":true,"provider":"email"}',
  now(), now(), now()
);

-- PART 4: Insert Admin User
INSERT INTO auth.users (
  instance_id, id, aud, role,
  email, encrypted_password,
  email_confirmed_at, invited_at,
  confirmation_token, confirmation_sent_at,
  recovery_token, recovery_sent_at,
  email_change_token_new, email_change, email_change_sent_at,
  last_sign_in_at,
  raw_app_meta_data, raw_user_meta_data,
  is_super_admin, created_at, updated_at,
  phone, phone_confirmed_at, phone_change, phone_change_token, phone_change_sent_at,
  email_change_token_current, email_change_confirm_status,
  banned_until, reauthentication_token, reauthentication_sent_at,
  is_sso_user, deleted_at
) VALUES (
  '00000000-0000-0000-0000-000000000000',
  'a0000001-0000-0000-0000-000000000001',
  'authenticated', 'authenticated',
  'admin@grovegrowth.com',
  crypt('password123', gen_salt('bf')),
  now(), null,
  '', null,
  '', null,
  '', '', null,
  now(),
  '{"provider":"email","providers":["email"]}',
  '{"full_name":"Admin User"}',
  false, now(), now(),
  null, null, '', '', null,
  '', 0,
  null, '', null,
  false, null
);

INSERT INTO auth.identities (
  id, user_id, provider_id, provider,
  identity_data, created_at, updated_at, last_sign_in_at
) VALUES (
  'a0000001-0000-0000-0000-000000000001',
  'a0000001-0000-0000-0000-000000000001',
  'admin@grovegrowth.com',
  'email',
  '{"sub":"a0000001-0000-0000-0000-000000000001","email":"admin@grovegrowth.com","email_verified":true,"provider":"email"}',
  now(), now(), now()
);

-- PART 5: Verify — must return 2 rows
SELECT
  au.id,
  au.email,
  au.email_confirmed_at IS NOT NULL AS confirmed,
  ai.provider
FROM auth.users au
JOIN auth.identities ai ON ai.user_id = au.id
WHERE au.id IN (
  'b0000001-0000-0000-0000-000000000001',
  'a0000001-0000-0000-0000-000000000001'
);
