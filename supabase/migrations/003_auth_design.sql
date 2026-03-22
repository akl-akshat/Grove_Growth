-- ============================================================================
-- GROVE GROWTH — Auth Design
-- Step 3: Supabase Auth Integration
-- ============================================================================
-- How auth works in this system:
--
-- 1. User signs up via Supabase Auth (auth.users row created automatically).
-- 2. A trigger fires and creates a matching public.users row.
-- 3. Role is stored in BOTH:
--    a) public.users.role  → used by RLS policies (via is_admin())
--    b) auth.users.raw_app_meta_data.role  → available in the JWT token,
--       so the frontend can check role without an extra DB call.
-- 4. When an admin changes a user's role, a function syncs it to JWT metadata.
--
-- SEEDED USERS (for development):
--    admin@grovegrowth.com   / admin123    → ADMIN
--    student@grovegrowth.com / student123  → STUDENT
-- ============================================================================


-- ────────────────────────────────────────────────────────────────────────────
-- TRIGGER: Auto-create public.users row on Supabase Auth sign-up
-- ────────────────────────────────────────────────────────────────────────────
-- Fires AFTER INSERT on auth.users.
-- Extracts metadata from the sign-up payload and creates the public profile.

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

-- Attach trigger to auth.users
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();


-- ────────────────────────────────────────────────────────────────────────────
-- FUNCTION: Sync role changes to JWT metadata
-- ────────────────────────────────────────────────────────────────────────────
-- When an admin updates a user's role in public.users, this trigger
-- syncs the new role into auth.users.raw_app_meta_data so the JWT
-- reflects the change on next token refresh.

CREATE OR REPLACE FUNCTION public.sync_role_to_jwt()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.role IS DISTINCT FROM NEW.role THEN
    UPDATE auth.users
    SET raw_app_meta_data = 
      COALESCE(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', NEW.role::text)
    WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_user_role_changed
  AFTER UPDATE OF role ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_role_to_jwt();


-- ────────────────────────────────────────────────────────────────────────────
-- FUNCTION: Auto-update `updated_at` timestamp
-- ────────────────────────────────────────────────────────────────────────────
-- Reusable trigger function for all tables with updated_at column.

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Apply to all tables that have updated_at
CREATE TRIGGER set_updated_at_college   BEFORE UPDATE ON college   FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER set_updated_at_users     BEFORE UPDATE ON users     FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER set_updated_at_campaign  BEFORE UPDATE ON campaign  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER set_updated_at_task      BEFORE UPDATE ON task      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER set_updated_at_reward    BEFORE UPDATE ON reward    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER set_updated_at_post      BEFORE UPDATE ON post      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


-- ────────────────────────────────────────────────────────────────────────────
-- CUSTOM JWT CLAIMS HOOK (optional — Supabase Dashboard config)
-- ────────────────────────────────────────────────────────────────────────────
-- If you want the role available as a top-level JWT claim (not nested in
-- app_metadata), configure this function as a custom access token hook
-- in Supabase Dashboard → Authentication → Hooks.
--
-- This adds `user_role` to the JWT payload directly.

CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  claims jsonb;
  _role  user_role;
BEGIN
  -- Get the role from public.users
  SELECT role INTO _role FROM public.users WHERE id = (event ->> 'user_id')::UUID;

  -- Get existing claims
  claims := event -> 'claims';

  -- Add role as a custom claim
  IF _role IS NOT NULL THEN
    claims := jsonb_set(claims, '{user_role}', to_jsonb(_role::text));
    -- Also set in app_metadata for consistency
    claims := jsonb_set(
      claims,
      '{app_metadata, role}',
      to_jsonb(_role::text)
    );
  END IF;

  -- Return updated event
  event := jsonb_set(event, '{claims}', claims);
  RETURN event;
END;
$$;

-- Grant execute to the supabase_auth_admin role (required for hooks)
GRANT EXECUTE ON FUNCTION public.custom_access_token_hook TO supabase_auth_admin;
GRANT USAGE ON SCHEMA public TO supabase_auth_admin;
REVOKE EXECUTE ON FUNCTION public.custom_access_token_hook FROM authenticated, anon, public;


-- ────────────────────────────────────────────────────────────────────────────
-- SEED DATA: Default badges
-- ────────────────────────────────────────────────────────────────────────────

INSERT INTO badge (name, description, icon, criteria_type, criteria_value, bonus_points) VALUES
  ('Early Bird',     'Complete your first task',           'workspace_premium',      'tasks_completed', 1,  50),
  ('Go-Getter',      'Complete 5 tasks',                   'trending_up',            'tasks_completed', 5,  100),
  ('Overachiever',   'Complete 20 tasks',                  'star',                   'tasks_completed', 20, 250),
  ('7 Day Streak',   'Check in for 7 consecutive days',    'local_fire_department',  'streak_days',     7,  100),
  ('30 Day Streak',  'Check in for 30 consecutive days',   'whatshot',               'streak_days',     30, 500),
  ('Top 1%',         'Reach the top 1% of the leaderboard','military_tech',          'leaderboard_pct', 1,  300),
  ('Point Master',   'Earn 5000 total points',             'diamond',                'total_points',    5000, 200),
  ('Social Star',    'Get 50 likes on a single post',      'thumb_up',               'post_likes',      50, 150);

-- Seed: Default rewards
INSERT INTO reward (name, description, icon, category, cost_points, stock, is_active) VALUES
  ('Amazon ₹500 Voucher',  'Redeemable on Amazon.in',           'redeem',    'Vouchers',    500,  50, true),
  ('Swiggy ₹200 Voucher',  'Flat ₹200 off on Swiggy',          'fastfood',  'Vouchers',    200,  100, true),
  ('Grove Growth T-Shirt',  'Limited edition brand merch',       'checkroom', 'Merch',       750,  30, true),
  ('LinkedIn Premium 1mo',  '1 month of LinkedIn Premium',       'work',      'Experience',  1000, 20, true),
  ('Coffee Voucher',        '₹150 at any partnered café',        'coffee',    'Vouchers',    150,  200, true);

-- Seed: Default colleges
INSERT INTO college (name, city, state) VALUES
  ('IIT Bombay',        'Mumbai',    'Maharashtra'),
  ('IIT Delhi',         'New Delhi', 'Delhi'),
  ('BITS Pilani',       'Pilani',    'Rajasthan'),
  ('NIT Trichy',        'Trichy',    'Tamil Nadu'),
  ('VIT Vellore',       'Vellore',   'Tamil Nadu'),
  ('IIIT Hyderabad',    'Hyderabad', 'Telangana'),
  ('DTU',               'New Delhi', 'Delhi'),
  ('NSUT',              'New Delhi', 'Delhi');


-- ============================================================================
-- END OF STEP 3 — AUTH DESIGN
-- ============================================================================
-- Summary:
--
--  1. handle_new_user()      → auto-creates public.users row on sign-up
--  2. sync_role_to_jwt()     → syncs role changes to JWT app_metadata
--  3. set_updated_at()       → auto-updates timestamp on all editable tables
--  4. custom_access_token_hook() → optional JWT claims hook for direct role claim
--  5. Seed data              → 8 badges, 5 rewards, 8 colleges
--
--  FRONTEND reads role from:
--    session.user.app_metadata.role   (fast, no DB call)
--  
--  RLS checks role via:
--    public.is_admin()  (queries public.users, defined in 002_rls_policies.sql)
-- ============================================================================
