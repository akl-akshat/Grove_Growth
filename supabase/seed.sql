-- ============================================================================
-- GROVE GROWTH — Database Seed Script
-- Phase 5.5: Realistic demo data for QA & Testing
-- ============================================================================
-- Run this in Supabase SQL Editor AFTER all migrations (001–008) are applied.
-- This script is idempotent — it uses fixed UUIDs and ON CONFLICT handling.
-- ============================================================================

BEGIN;

-- ────────────────────────────────────────────────────────────────────────────
-- 0. COLLEGES (5)
-- ────────────────────────────────────────────────────────────────────────────

INSERT INTO college (id, name, city, state) VALUES
  ('c0000001-0000-0000-0000-000000000001', 'IIT Delhi', 'New Delhi', 'Delhi'),
  ('c0000001-0000-0000-0000-000000000002', 'BITS Pilani', 'Pilani', 'Rajasthan'),
  ('c0000001-0000-0000-0000-000000000003', 'IIIT Hyderabad', 'Hyderabad', 'Telangana'),
  ('c0000001-0000-0000-0000-000000000004', 'NIT Trichy', 'Trichy', 'Tamil Nadu'),
  ('c0000001-0000-0000-0000-000000000005', 'DTU', 'New Delhi', 'Delhi')
ON CONFLICT (id) DO NOTHING;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. ADMIN USER (1) — will be used as created_by for campaigns/tasks
-- ────────────────────────────────────────────────────────────────────────────

INSERT INTO users (id, email, full_name, role, verification_status, college_id)
VALUES ('a0000001-0000-0000-0000-000000000001', 'admin@grovegrowth.com', 'Admin User', 'ADMIN', 'VERIFIED', NULL)
ON CONFLICT (id) DO NOTHING;

-- ────────────────────────────────────────────────────────────────────────────
-- 2. STUDENT USERS (16) — includes 1 POWER USER
-- ────────────────────────────────────────────────────────────────────────────

INSERT INTO users (id, email, full_name, role, verification_status, college_id) VALUES
  -- ★ POWER USER — will be #1 on leaderboard with 2500+ pts
  ('b0000001-0000-0000-0000-000000000016', 'arjun.patel@test.com',    'Arjun Patel',     'STUDENT', 'VERIFIED', 'c0000001-0000-0000-0000-000000000001'),
  ('b0000001-0000-0000-0000-000000000001', 'ishaan.sharma@test.com',  'Ishaan Sharma',   'STUDENT', 'VERIFIED', 'c0000001-0000-0000-0000-000000000001'),
  ('b0000001-0000-0000-0000-000000000002', 'priya.verma@test.com',    'Priya Verma',     'STUDENT', 'VERIFIED', 'c0000001-0000-0000-0000-000000000002'),
  ('b0000001-0000-0000-0000-000000000003', 'rohan.das@test.com',      'Rohan Das',       'STUDENT', 'VERIFIED', 'c0000001-0000-0000-0000-000000000003'),
  ('b0000001-0000-0000-0000-000000000004', 'ananya.kapoor@test.com',  'Ananya Kapoor',   'STUDENT', 'VERIFIED', 'c0000001-0000-0000-0000-000000000001'),
  ('b0000001-0000-0000-0000-000000000005', 'vikram.singh@test.com',   'Vikram Singh',    'STUDENT', 'VERIFIED', 'c0000001-0000-0000-0000-000000000002'),
  ('b0000001-0000-0000-0000-000000000006', 'meera.nair@test.com',     'Meera Nair',      'STUDENT', 'VERIFIED', 'c0000001-0000-0000-0000-000000000003'),
  ('b0000001-0000-0000-0000-000000000007', 'aditya.varma@test.com',   'Aditya Varma',    'STUDENT', 'VERIFIED', 'c0000001-0000-0000-0000-000000000004'),
  ('b0000001-0000-0000-0000-000000000008', 'sneha.rao@test.com',      'Sneha Rao',       'STUDENT', 'VERIFIED', 'c0000001-0000-0000-0000-000000000005'),
  ('b0000001-0000-0000-0000-000000000009', 'kabir.malhotra@test.com', 'Kabir Malhotra',  'STUDENT', 'VERIFIED', 'c0000001-0000-0000-0000-000000000001'),
  ('b0000001-0000-0000-0000-000000000010', 'sana.mirza@test.com',     'Sana Mirza',      'STUDENT', 'VERIFIED', 'c0000001-0000-0000-0000-000000000004'),
  ('b0000001-0000-0000-0000-000000000011', 'diya.khanna@test.com',    'Diya Khanna',     'STUDENT', 'VERIFIED', 'c0000001-0000-0000-0000-000000000002'),
  ('b0000001-0000-0000-0000-000000000012', 'arnav.gupta@test.com',    'Arnav Gupta',     'STUDENT', 'VERIFIED', 'c0000001-0000-0000-0000-000000000005'),
  ('b0000001-0000-0000-0000-000000000013', 'riya.chawla@test.com',    'Riya Chawla',     'STUDENT', 'VERIFIED', 'c0000001-0000-0000-0000-000000000003'),
  ('b0000001-0000-0000-0000-000000000014', 'kartik.mehta@test.com',   'Kartik Mehta',    'STUDENT', 'PENDING',  'c0000001-0000-0000-0000-000000000001'),
  ('b0000001-0000-0000-0000-000000000015', 'neha.joshi@test.com',     'Neha Joshi',      'STUDENT', 'VERIFIED', 'c0000001-0000-0000-0000-000000000005')
ON CONFLICT (id) DO NOTHING;

-- ────────────────────────────────────────────────────────────────────────────
-- 3. CAMPAIGNS (4)
-- ────────────────────────────────────────────────────────────────────────────

INSERT INTO campaign (id, title, description, brand_name, status, start_date, end_date, created_by) VALUES
  ('d0000001-0000-0000-0000-000000000001',
   'Winter Campus Ambassador Program',
   'Promote our brand across campus during the winter semester through social media posts, events, and campus activities.',
   'TechNova',
   'ACTIVE',
   '2026-01-15', '2026-04-15',
   'a0000001-0000-0000-0000-000000000001'),

  ('d0000001-0000-0000-0000-000000000002',
   'Spring Product Launch Viral Campaign',
   'Create viral content around our new product launch. Share unboxing videos, reviews, and campus buzz.',
   'UrbanBite',
   'ACTIVE',
   '2026-03-01', '2026-05-01',
   'a0000001-0000-0000-0000-000000000001'),

  ('d0000001-0000-0000-0000-000000000003',
   'Eco-Friendly Challenge',
   'Promote sustainability on campus. Document eco-friendly activities and share on social media.',
   'GreenLeaf Co.',
   'DRAFT',
   '2026-04-01', '2026-06-01',
   'a0000001-0000-0000-0000-000000000001'),

  ('d0000001-0000-0000-0000-000000000004',
   'Fall Coding Bootcamp Outreach',
   'Spread awareness about our coding bootcamp through campus posters, blog posts, and referrals.',
   'CodeNest Academy',
   'ENDED',
   '2025-09-01', '2025-12-31',
   'a0000001-0000-0000-0000-000000000001')
ON CONFLICT (id) DO NOTHING;

-- ────────────────────────────────────────────────────────────────────────────
-- 4. TASKS (15) — linked to campaigns
-- ────────────────────────────────────────────────────────────────────────────

INSERT INTO task (id, campaign_id, title, description, points_reward, submission_type, max_capacity, deadline, status, created_by) VALUES
  -- Campaign 1: Winter Ambassador (ACTIVE) — 5 tasks
  ('e0000001-0000-0000-0000-000000000001', 'd0000001-0000-0000-0000-000000000001',
   'Instagram Story Promotion', 'Post 3 Instagram stories featuring our brand with provided hashtags and tag our account.',
   150, 'FILE', 50, '2026-04-01 23:59:59+05:30', 'ACTIVE', 'a0000001-0000-0000-0000-000000000001'),

  ('e0000001-0000-0000-0000-000000000002', 'd0000001-0000-0000-0000-000000000001',
   'Campus Poster Display', 'Print and display 5 posters in high-traffic campus areas. Submit photos of each location.',
   200, 'FILE', 30, '2026-03-30 23:59:59+05:30', 'ACTIVE', 'a0000001-0000-0000-0000-000000000001'),

  ('e0000001-0000-0000-0000-000000000003', 'd0000001-0000-0000-0000-000000000001',
   'Trustpilot Review', 'Write an honest review on Trustpilot about your experience with our product.',
   100, 'URL', NULL, '2026-04-15 23:59:59+05:30', 'ACTIVE', 'a0000001-0000-0000-0000-000000000001'),

  ('e0000001-0000-0000-0000-000000000004', 'd0000001-0000-0000-0000-000000000001',
   'Feedback Survey', 'Complete our detailed product feedback survey with your honest impressions.',
   75, 'FORM', NULL, '2026-04-10 23:59:59+05:30', 'ACTIVE', 'a0000001-0000-0000-0000-000000000001'),

  ('e0000001-0000-0000-0000-000000000005', 'd0000001-0000-0000-0000-000000000001',
   'Referral Sign-ups', 'Get 3 friends to sign up using your referral link. Submit screenshot of confirmation emails.',
   300, 'FILE', 20, '2026-04-15 23:59:59+05:30', 'ACTIVE', 'a0000001-0000-0000-0000-000000000001'),

  -- Campaign 2: Spring Product Launch (ACTIVE) — 5 tasks
  ('e0000001-0000-0000-0000-000000000006', 'd0000001-0000-0000-0000-000000000002',
   'Unboxing Video', 'Record a 60-second unboxing video of the product and upload it.',
   250, 'FILE', 25, '2026-04-20 23:59:59+05:30', 'ACTIVE', 'a0000001-0000-0000-0000-000000000001'),

  ('e0000001-0000-0000-0000-000000000007', 'd0000001-0000-0000-0000-000000000002',
   'Blog Post Review', 'Write a 500+ word blog post reviewing the product. Submit the published URL.',
   300, 'URL', 15, '2026-04-25 23:59:59+05:30', 'ACTIVE', 'a0000001-0000-0000-0000-000000000001'),

  ('e0000001-0000-0000-0000-000000000008', 'd0000001-0000-0000-0000-000000000002',
   'Twitter/X Thread', 'Create a Twitter/X thread (5+ tweets) about the product. Submit the thread URL.',
   175, 'URL', NULL, '2026-04-15 23:59:59+05:30', 'ACTIVE', 'a0000001-0000-0000-0000-000000000001'),

  ('e0000001-0000-0000-0000-000000000009', 'd0000001-0000-0000-0000-000000000002',
   'Product Feedback Form', 'Fill out our detailed product feedback form after using the product for 1 week.',
   100, 'FORM', NULL, '2026-05-01 23:59:59+05:30', 'ACTIVE', 'a0000001-0000-0000-0000-000000000001'),

  ('e0000001-0000-0000-0000-000000000010', 'd0000001-0000-0000-0000-000000000002',
   'Campus Event Photo', 'Attend the campus launch event and submit photos with the product display.',
   150, 'FILE', 40, '2026-04-10 23:59:59+05:30', 'ACTIVE', 'a0000001-0000-0000-0000-000000000001'),

  -- Campaign 3: Eco Challenge (DRAFT) — 3 tasks
  ('e0000001-0000-0000-0000-000000000011', 'd0000001-0000-0000-0000-000000000003',
   'Eco-Selfie Challenge', 'Take a photo doing something eco-friendly on campus and upload with description.',
   125, 'FILE', NULL, '2026-05-15 23:59:59+05:30', 'DRAFT', 'a0000001-0000-0000-0000-000000000001'),

  ('e0000001-0000-0000-0000-000000000012', 'd0000001-0000-0000-0000-000000000003',
   'Green Pledge Blog', 'Write a blog post about your sustainability pledge. Submit the URL.',
   200, 'URL', 20, '2026-05-30 23:59:59+05:30', 'DRAFT', 'a0000001-0000-0000-0000-000000000001'),

  ('e0000001-0000-0000-0000-000000000013', 'd0000001-0000-0000-0000-000000000003',
   'Carbon Footprint Survey', 'Calculate your carbon footprint and submit through our form.',
   80, 'FORM', NULL, '2026-06-01 23:59:59+05:30', 'DRAFT', 'a0000001-0000-0000-0000-000000000001'),

  -- Campaign 4: Fall Bootcamp (ENDED) — 2 tasks (CLOSED)
  ('e0000001-0000-0000-0000-000000000014', 'd0000001-0000-0000-0000-000000000004',
   'Bootcamp Poster Distribution', 'Distribute 10 bootcamp flyers across campus buildings.',
   100, 'FILE', 50, '2025-12-15 23:59:59+05:30', 'CLOSED', 'a0000001-0000-0000-0000-000000000001'),

  ('e0000001-0000-0000-0000-000000000015', 'd0000001-0000-0000-0000-000000000004',
   'Bootcamp Referral Blog', 'Write a blog post about the bootcamp and share your referral code.',
   150, 'URL', 30, '2025-12-31 23:59:59+05:30', 'CLOSED', 'a0000001-0000-0000-0000-000000000001'),

  -- ★ FULL CAPACITY TASK — max_capacity=2, will have exactly 2 enrollments
  -- UI should show "Task Full" and block further enrollment
  ('e0000001-0000-0000-0000-000000000016', 'd0000001-0000-0000-0000-000000000002',
   'Exclusive VIP Product Review', 'Limited spots: write an in-depth premium review for our VIP launch.',
   500, 'URL', 2, '2026-04-30 23:59:59+05:30', 'ACTIVE', 'a0000001-0000-0000-0000-000000000001'),

  -- ★ TASK WITH PAST DEADLINE — for testing late submission scenario
  ('e0000001-0000-0000-0000-000000000017', 'd0000001-0000-0000-0000-000000000001',
   'Early Bird Instagram Reel', 'Post an Instagram reel within the first week. Deadline already passed.',
   125, 'FILE', NULL, '2026-03-01 23:59:59+05:30', 'ACTIVE', 'a0000001-0000-0000-0000-000000000001')
ON CONFLICT (id) DO NOTHING;

-- ────────────────────────────────────────────────────────────────────────────
-- 5. ENROLLMENTS (multiple users × active tasks)
-- ────────────────────────────────────────────────────────────────────────────

INSERT INTO enrollment (id, user_id, task_id, status, enrolled_at) VALUES
  -- Task 1: Instagram Story — 8 students enrolled
  ('f0000001-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000001', 'e0000001-0000-0000-0000-000000000001', 'COMPLETED', now() - interval '10 days'),
  ('f0000001-0000-0000-0000-000000000002', 'b0000001-0000-0000-0000-000000000002', 'e0000001-0000-0000-0000-000000000001', 'COMPLETED', now() - interval '9 days'),
  ('f0000001-0000-0000-0000-000000000003', 'b0000001-0000-0000-0000-000000000003', 'e0000001-0000-0000-0000-000000000001', 'COMPLETED', now() - interval '8 days'),
  ('f0000001-0000-0000-0000-000000000004', 'b0000001-0000-0000-0000-000000000004', 'e0000001-0000-0000-0000-000000000001', 'ENROLLED',  now() - interval '7 days'),
  ('f0000001-0000-0000-0000-000000000005', 'b0000001-0000-0000-0000-000000000005', 'e0000001-0000-0000-0000-000000000001', 'ENROLLED',  now() - interval '5 days'),

  -- Task 2: Campus Poster — 5 enrolled
  ('f0000001-0000-0000-0000-000000000006', 'b0000001-0000-0000-0000-000000000001', 'e0000001-0000-0000-0000-000000000002', 'COMPLETED', now() - interval '12 days'),
  ('f0000001-0000-0000-0000-000000000007', 'b0000001-0000-0000-0000-000000000002', 'e0000001-0000-0000-0000-000000000002', 'COMPLETED', now() - interval '10 days'),
  ('f0000001-0000-0000-0000-000000000008', 'b0000001-0000-0000-0000-000000000006', 'e0000001-0000-0000-0000-000000000002', 'ENROLLED',  now() - interval '6 days'),
  ('f0000001-0000-0000-0000-000000000009', 'b0000001-0000-0000-0000-000000000007', 'e0000001-0000-0000-0000-000000000002', 'ENROLLED',  now() - interval '4 days'),

  -- Task 3: Trustpilot Review — 6 enrolled
  ('f0000001-0000-0000-0000-000000000010', 'b0000001-0000-0000-0000-000000000001', 'e0000001-0000-0000-0000-000000000003', 'COMPLETED', now() - interval '14 days'),
  ('f0000001-0000-0000-0000-000000000011', 'b0000001-0000-0000-0000-000000000003', 'e0000001-0000-0000-0000-000000000003', 'COMPLETED', now() - interval '11 days'),
  ('f0000001-0000-0000-0000-000000000012', 'b0000001-0000-0000-0000-000000000005', 'e0000001-0000-0000-0000-000000000003', 'ENROLLED',  now() - interval '3 days'),
  ('f0000001-0000-0000-0000-000000000013', 'b0000001-0000-0000-0000-000000000008', 'e0000001-0000-0000-0000-000000000003', 'ENROLLED',  now() - interval '2 days'),

  -- Task 4: Feedback Survey — 4 enrolled
  ('f0000001-0000-0000-0000-000000000014', 'b0000001-0000-0000-0000-000000000002', 'e0000001-0000-0000-0000-000000000004', 'COMPLETED', now() - interval '8 days'),
  ('f0000001-0000-0000-0000-000000000015', 'b0000001-0000-0000-0000-000000000004', 'e0000001-0000-0000-0000-000000000004', 'ENROLLED',  now() - interval '5 days'),
  ('f0000001-0000-0000-0000-000000000016', 'b0000001-0000-0000-0000-000000000009', 'e0000001-0000-0000-0000-000000000004', 'ENROLLED',  now() - interval '3 days'),

  -- Task 5: Referral Sign-ups — 4 enrolled
  ('f0000001-0000-0000-0000-000000000017', 'b0000001-0000-0000-0000-000000000001', 'e0000001-0000-0000-0000-000000000005', 'COMPLETED', now() - interval '7 days'),
  ('f0000001-0000-0000-0000-000000000018', 'b0000001-0000-0000-0000-000000000003', 'e0000001-0000-0000-0000-000000000005', 'ENROLLED',  now() - interval '4 days'),
  ('f0000001-0000-0000-0000-000000000019', 'b0000001-0000-0000-0000-000000000010', 'e0000001-0000-0000-0000-000000000005', 'ENROLLED',  now() - interval '2 days'),

  -- Task 6: Unboxing Video — 6 enrolled
  ('f0000001-0000-0000-0000-000000000020', 'b0000001-0000-0000-0000-000000000002', 'e0000001-0000-0000-0000-000000000006', 'COMPLETED', now() - interval '6 days'),
  ('f0000001-0000-0000-0000-000000000021', 'b0000001-0000-0000-0000-000000000005', 'e0000001-0000-0000-0000-000000000006', 'ENROLLED',  now() - interval '4 days'),
  ('f0000001-0000-0000-0000-000000000022', 'b0000001-0000-0000-0000-000000000006', 'e0000001-0000-0000-0000-000000000006', 'ENROLLED',  now() - interval '3 days'),
  ('f0000001-0000-0000-0000-000000000023', 'b0000001-0000-0000-0000-000000000011', 'e0000001-0000-0000-0000-000000000006', 'ENROLLED',  now() - interval '2 days'),

  -- Task 7: Blog Post Review — 3 enrolled
  ('f0000001-0000-0000-0000-000000000024', 'b0000001-0000-0000-0000-000000000001', 'e0000001-0000-0000-0000-000000000007', 'COMPLETED', now() - interval '5 days'),
  ('f0000001-0000-0000-0000-000000000025', 'b0000001-0000-0000-0000-000000000006', 'e0000001-0000-0000-0000-000000000007', 'ENROLLED',  now() - interval '3 days'),

  -- Task 8: Twitter Thread — 4 enrolled
  ('f0000001-0000-0000-0000-000000000026', 'b0000001-0000-0000-0000-000000000003', 'e0000001-0000-0000-0000-000000000008', 'COMPLETED', now() - interval '6 days'),
  ('f0000001-0000-0000-0000-000000000027', 'b0000001-0000-0000-0000-000000000007', 'e0000001-0000-0000-0000-000000000008', 'ENROLLED',  now() - interval '4 days'),
  ('f0000001-0000-0000-0000-000000000028', 'b0000001-0000-0000-0000-000000000012', 'e0000001-0000-0000-0000-000000000008', 'ENROLLED',  now() - interval '2 days'),

  -- Task 9: Product Feedback Form — 3 enrolled
  ('f0000001-0000-0000-0000-000000000029', 'b0000001-0000-0000-0000-000000000004', 'e0000001-0000-0000-0000-000000000009', 'COMPLETED', now() - interval '4 days'),
  ('f0000001-0000-0000-0000-000000000030', 'b0000001-0000-0000-0000-000000000013', 'e0000001-0000-0000-0000-000000000009', 'ENROLLED',  now() - interval '2 days'),

  -- Task 10: Campus Event Photo — 3 enrolled
  ('f0000001-0000-0000-0000-000000000031', 'b0000001-0000-0000-0000-000000000005', 'e0000001-0000-0000-0000-000000000010', 'ENROLLED',  now() - interval '3 days'),
  ('f0000001-0000-0000-0000-000000000032', 'b0000001-0000-0000-0000-000000000015', 'e0000001-0000-0000-0000-000000000010', 'ENROLLED',  now() - interval '1 day'),

  -- Tasks 14 & 15 (CLOSED — ended campaign): some completed
  ('f0000001-0000-0000-0000-000000000033', 'b0000001-0000-0000-0000-000000000001', 'e0000001-0000-0000-0000-000000000014', 'COMPLETED', now() - interval '90 days'),
  ('f0000001-0000-0000-0000-000000000034', 'b0000001-0000-0000-0000-000000000002', 'e0000001-0000-0000-0000-000000000014', 'COMPLETED', now() - interval '88 days'),
  ('f0000001-0000-0000-0000-000000000035', 'b0000001-0000-0000-0000-000000000003', 'e0000001-0000-0000-0000-000000000015', 'COMPLETED', now() - interval '85 days'),

  -- ★ FULL CAPACITY TASK (e...016) — exactly 2 enrollments to fill max_capacity=2
  ('f0000001-0000-0000-0000-000000000036', 'b0000001-0000-0000-0000-000000000001', 'e0000001-0000-0000-0000-000000000016', 'COMPLETED', now() - interval '5 days'),
  ('f0000001-0000-0000-0000-000000000037', 'b0000001-0000-0000-0000-000000000002', 'e0000001-0000-0000-0000-000000000016', 'ENROLLED',  now() - interval '3 days'),

  -- ★ POWER USER (Arjun Patel) — enrolled in 8 tasks, all COMPLETED
  ('f0000001-0000-0000-0000-000000000038', 'b0000001-0000-0000-0000-000000000016', 'e0000001-0000-0000-0000-000000000001', 'COMPLETED', now() - interval '14 days'),
  ('f0000001-0000-0000-0000-000000000039', 'b0000001-0000-0000-0000-000000000016', 'e0000001-0000-0000-0000-000000000002', 'COMPLETED', now() - interval '13 days'),
  ('f0000001-0000-0000-0000-000000000040', 'b0000001-0000-0000-0000-000000000016', 'e0000001-0000-0000-0000-000000000003', 'COMPLETED', now() - interval '12 days'),
  ('f0000001-0000-0000-0000-000000000041', 'b0000001-0000-0000-0000-000000000016', 'e0000001-0000-0000-0000-000000000005', 'COMPLETED', now() - interval '11 days'),
  ('f0000001-0000-0000-0000-000000000042', 'b0000001-0000-0000-0000-000000000016', 'e0000001-0000-0000-0000-000000000006', 'COMPLETED', now() - interval '10 days'),
  ('f0000001-0000-0000-0000-000000000043', 'b0000001-0000-0000-0000-000000000016', 'e0000001-0000-0000-0000-000000000007', 'COMPLETED', now() - interval '9 days'),
  ('f0000001-0000-0000-0000-000000000044', 'b0000001-0000-0000-0000-000000000016', 'e0000001-0000-0000-0000-000000000008', 'COMPLETED', now() - interval '8 days'),
  ('f0000001-0000-0000-0000-000000000045', 'b0000001-0000-0000-0000-000000000016', 'e0000001-0000-0000-0000-000000000009', 'COMPLETED', now() - interval '7 days'),

  -- ★ LATE SUBMISSION TEST — enrollment for task 17 (past deadline)
  ('f0000001-0000-0000-0000-000000000046', 'b0000001-0000-0000-0000-000000000009', 'e0000001-0000-0000-0000-000000000017', 'ENROLLED',  now() - interval '25 days')
ON CONFLICT (id) DO NOTHING;

-- ────────────────────────────────────────────────────────────────────────────
-- 6. SUBMISSIONS (mix of APPROVED / REJECTED / PENDING)
-- ────────────────────────────────────────────────────────────────────────────
-- Only for COMPLETED enrollments + some PENDING ones from ENROLLED users.

INSERT INTO submission (id, enrollment_id, file_url, link_url, form_data, notes, status, reviewed_by, reviewed_at, submitted_at) VALUES
  -- APPROVED submissions (completed enrollments)
  -- Ishaan → Instagram Story (FILE, 150 pts)
  ('aa000001-0000-0000-0000-000000000001', 'f0000001-0000-0000-0000-000000000001',
   'https://storage.grovegrowth.com/submissions/ishaan_story.jpg', NULL, NULL,
   'Posted 3 stories with all required hashtags',
   'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '9 days', now() - interval '10 days'),

  -- Priya → Instagram Story (FILE, 150 pts)
  ('aa000001-0000-0000-0000-000000000002', 'f0000001-0000-0000-0000-000000000002',
   'https://storage.grovegrowth.com/submissions/priya_story.png', NULL, NULL,
   'Great engagement on stories!',
   'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '8 days', now() - interval '9 days'),

  -- Rohan → Instagram Story (FILE, 150 pts)
  ('aa000001-0000-0000-0000-000000000003', 'f0000001-0000-0000-0000-000000000003',
   'https://storage.grovegrowth.com/submissions/rohan_story.jpg', NULL, NULL,
   'All hashtags included',
   'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '7 days', now() - interval '8 days'),

  -- Ishaan → Campus Poster (FILE, 200 pts)
  ('aa000001-0000-0000-0000-000000000004', 'f0000001-0000-0000-0000-000000000006',
   'https://storage.grovegrowth.com/submissions/ishaan_poster.jpg', NULL, NULL,
   'All 5 locations documented',
   'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '11 days', now() - interval '12 days'),

  -- Priya → Campus Poster (FILE, 200 pts)
  ('aa000001-0000-0000-0000-000000000005', 'f0000001-0000-0000-0000-000000000007',
   'https://storage.grovegrowth.com/submissions/priya_poster.jpg', NULL, NULL,
   'Excellent poster placements',
   'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '9 days', now() - interval '10 days'),

  -- Ishaan → Trustpilot Review (URL, 100 pts)
  ('aa000001-0000-0000-0000-000000000006', 'f0000001-0000-0000-0000-000000000010',
   NULL, 'https://trustpilot.com/review/ishaan123', NULL,
   'Detailed and honest review',
   'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '13 days', now() - interval '14 days'),

  -- Rohan → Trustpilot Review (URL, 100 pts)
  ('aa000001-0000-0000-0000-000000000007', 'f0000001-0000-0000-0000-000000000011',
   NULL, 'https://trustpilot.com/review/rohan456', NULL,
   'Good review',
   'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '10 days', now() - interval '11 days'),

  -- Priya → Feedback Survey (FORM, 75 pts)
  ('aa000001-0000-0000-0000-000000000008', 'f0000001-0000-0000-0000-000000000014',
   NULL, NULL, '{"rating": 4, "feedback": "Great product, could improve packaging", "recommend": true}'::jsonb,
   'Thoughtful feedback',
   'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '7 days', now() - interval '8 days'),

  -- Ishaan → Referral Sign-ups (FILE, 300 pts)
  ('aa000001-0000-0000-0000-000000000009', 'f0000001-0000-0000-0000-000000000017',
   'https://storage.grovegrowth.com/submissions/ishaan_referrals.pdf', NULL, NULL,
   'All 3 referrals verified',
   'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '6 days', now() - interval '7 days'),

  -- Priya → Unboxing Video (FILE, 250 pts)
  ('aa000001-0000-0000-0000-000000000010', 'f0000001-0000-0000-0000-000000000020',
   'https://storage.grovegrowth.com/submissions/priya_unboxing.mp4', NULL, NULL,
   'High quality video, great production',
   'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '5 days', now() - interval '6 days'),

  -- Ishaan → Blog Post (URL, 300 pts)
  ('aa000001-0000-0000-0000-000000000011', 'f0000001-0000-0000-0000-000000000024',
   NULL, 'https://medium.com/@ishaan/review-of-urbanbite', NULL,
   'Well-written blog post',
   'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '4 days', now() - interval '5 days'),

  -- Rohan → Twitter Thread (URL, 175 pts)
  ('aa000001-0000-0000-0000-000000000012', 'f0000001-0000-0000-0000-000000000026',
   NULL, 'https://x.com/rohan/thread/123456', NULL,
   'Great thread, good engagement',
   'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '5 days', now() - interval '6 days'),

  -- Ananya → Product Feedback (FORM, 100 pts)
  ('aa000001-0000-0000-0000-000000000013', 'f0000001-0000-0000-0000-000000000029',
   NULL, NULL, '{"rating": 5, "feedback": "Absolutely love it!", "recommend": true}'::jsonb,
   'Enthusiastic feedback',
   'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '3 days', now() - interval '4 days'),

  -- Old campaign submissions (CLOSED tasks)
  -- Ishaan → Bootcamp Poster (FILE, 100 pts)
  ('aa000001-0000-0000-0000-000000000014', 'f0000001-0000-0000-0000-000000000033',
   'https://storage.grovegrowth.com/submissions/ishaan_bootcamp.jpg', NULL, NULL,
   'All posters verified',
   'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '89 days', now() - interval '90 days'),

  -- Priya → Bootcamp Poster (FILE, 100 pts)
  ('aa000001-0000-0000-0000-000000000015', 'f0000001-0000-0000-0000-000000000034',
   'https://storage.grovegrowth.com/submissions/priya_bootcamp.jpg', NULL, NULL,
   'Good distribution',
   'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '87 days', now() - interval '88 days'),

  -- Rohan → Bootcamp Blog (URL, 150 pts)
  ('aa000001-0000-0000-0000-000000000016', 'f0000001-0000-0000-0000-000000000035',
   NULL, 'https://rohan-blog.com/coding-bootcamp-review', NULL,
   'Excellent article',
   'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '84 days', now() - interval '85 days'),

  -- REJECTED submissions
  -- Meera → Campus Poster (rejected — blurry photos)
  ('aa000001-0000-0000-0000-000000000017', 'f0000001-0000-0000-0000-000000000008',
   'https://storage.grovegrowth.com/submissions/meera_poster_bad.jpg', NULL, NULL,
   'Submitted blurry photos',
   'REJECTED', 'a0000001-0000-0000-0000-000000000001', now() - interval '5 days', now() - interval '6 days'),

  -- PENDING submissions (awaiting admin review)
  -- Ananya → Instagram Story
  ('aa000001-0000-0000-0000-000000000018', 'f0000001-0000-0000-0000-000000000004',
   'https://storage.grovegrowth.com/submissions/ananya_story.jpg', NULL, NULL,
   'Posted on all 3 stories',
   'PENDING', NULL, NULL, now() - interval '2 days'),

  -- Vikram → Trustpilot
  ('aa000001-0000-0000-0000-000000000019', 'f0000001-0000-0000-0000-000000000012',
   NULL, 'https://trustpilot.com/review/vikram789', NULL,
   'Honest review',
   'PENDING', NULL, NULL, now() - interval '1 day'),

  -- Diya → Unboxing Video
  ('aa000001-0000-0000-0000-000000000020', 'f0000001-0000-0000-0000-000000000023',
   'https://storage.grovegrowth.com/submissions/diya_unboxing.mp4', NULL, NULL,
   '60-second video as requested',
   'PENDING', NULL, NULL, now() - interval '1 day'),

  -- Kabir → Feedback Survey
  ('aa000001-0000-0000-0000-000000000021', 'f0000001-0000-0000-0000-000000000016',
   NULL, NULL, '{"rating": 3, "feedback": "Good but expensive", "recommend": false}'::jsonb,
   'Completed survey',
   'PENDING', NULL, NULL, now() - interval '12 hours'),

  -- ★ POWER USER (Arjun Patel) — 8 APPROVED submissions
  -- Task 1: Instagram Story (150 pts)
  ('aa000001-0000-0000-0000-000000000022', 'f0000001-0000-0000-0000-000000000038',
   'https://storage.grovegrowth.com/submissions/arjun_story.jpg', NULL, NULL,
   'Excellent quality stories', 'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '13 days', now() - interval '14 days'),
  -- Task 2: Campus Poster (200 pts)
  ('aa000001-0000-0000-0000-000000000023', 'f0000001-0000-0000-0000-000000000039',
   'https://storage.grovegrowth.com/submissions/arjun_poster.jpg', NULL, NULL,
   'Outstanding coverage', 'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '12 days', now() - interval '13 days'),
  -- Task 3: Trustpilot Review (100 pts)
  ('aa000001-0000-0000-0000-000000000024', 'f0000001-0000-0000-0000-000000000040',
   NULL, 'https://trustpilot.com/review/arjun-patel', NULL,
   'Detailed review', 'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '11 days', now() - interval '12 days'),
  -- Task 5: Referral Sign-ups (300 pts)
  ('aa000001-0000-0000-0000-000000000025', 'f0000001-0000-0000-0000-000000000041',
   'https://storage.grovegrowth.com/submissions/arjun_referrals.pdf', NULL, NULL,
   '5 referrals verified', 'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '10 days', now() - interval '11 days'),
  -- Task 6: Unboxing Video (250 pts)
  ('aa000001-0000-0000-0000-000000000026', 'f0000001-0000-0000-0000-000000000042',
   'https://storage.grovegrowth.com/submissions/arjun_unboxing.mp4', NULL, NULL,
   'Professional quality', 'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '9 days', now() - interval '10 days'),
  -- Task 7: Blog Post Review (300 pts)
  ('aa000001-0000-0000-0000-000000000027', 'f0000001-0000-0000-0000-000000000043',
   NULL, 'https://medium.com/@arjun/urbanbite-deep-review', NULL,
   'Excellent writing', 'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '8 days', now() - interval '9 days'),
  -- Task 8: Twitter Thread (175 pts)
  ('aa000001-0000-0000-0000-000000000028', 'f0000001-0000-0000-0000-000000000044',
   NULL, 'https://x.com/arjun/thread/789012', NULL,
   'Viral thread', 'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '7 days', now() - interval '8 days'),
  -- Task 9: Product Feedback Form (100 pts)
  ('aa000001-0000-0000-0000-000000000029', 'f0000001-0000-0000-0000-000000000045',
   NULL, NULL, '{"rating": 5, "feedback": "Best product this year!", "recommend": true}'::jsonb,
   'Thorough feedback', 'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '6 days', now() - interval '7 days'),

  -- ★ Ishaan → Full Capacity VIP task (500 pts)
  ('aa000001-0000-0000-0000-000000000030', 'f0000001-0000-0000-0000-000000000036',
   NULL, 'https://medium.com/@ishaan/vip-exclusive-review', NULL,
   'Premium review delivered', 'APPROVED', 'a0000001-0000-0000-0000-000000000001', now() - interval '4 days', now() - interval '5 days'),

  -- ★ LATE SUBMISSION — submitted AFTER task deadline (task 17 deadline: 2026-03-01)
  -- Kabir submitted on 2026-03-10, well past deadline. For QA testing only.
  ('aa000001-0000-0000-0000-000000000031', 'f0000001-0000-0000-0000-000000000046',
   'https://storage.grovegrowth.com/submissions/kabir_late_reel.mp4', NULL, NULL,
   'LATE: Submitted 9 days after deadline — QA TEST DATA',
   'PENDING', NULL, NULL, '2026-03-10 12:00:00+05:30')
ON CONFLICT (id) DO NOTHING;

-- ────────────────────────────────────────────────────────────────────────────
-- 7. POINTS TRANSACTIONS + CACHED POINTS (for approved submissions)
-- ────────────────────────────────────────────────────────────────────────────
-- We insert directly since seed data bypasses the review flow.
-- Points are calculated from task.points_reward for each APPROVED submission.

-- ★ ARJUN (Power User): 150+200+100+300+250+300+175+100 = 1575 pts
-- Ishaan: 150+200+100+300+300+100+500 = 1650 pts (now includes VIP task)
-- Priya:  150+200+75+250+100          = 775 pts
-- Rohan:  150+100+175+150             = 575 pts
-- Ananya: 100                          = 100 pts

INSERT INTO points_transaction (user_id, amount, type, description, reference_id, reference_type) VALUES
  -- Ishaan (6 original + 1 VIP)
  ('b0000001-0000-0000-0000-000000000001', 150, 'TASK_REWARD', 'Approved: Instagram Story Promotion',    'aa000001-0000-0000-0000-000000000001', 'submission'),
  ('b0000001-0000-0000-0000-000000000001', 200, 'TASK_REWARD', 'Approved: Campus Poster Display',        'aa000001-0000-0000-0000-000000000004', 'submission'),
  ('b0000001-0000-0000-0000-000000000001', 100, 'TASK_REWARD', 'Approved: Trustpilot Review',            'aa000001-0000-0000-0000-000000000006', 'submission'),
  ('b0000001-0000-0000-0000-000000000001', 300, 'TASK_REWARD', 'Approved: Referral Sign-ups',            'aa000001-0000-0000-0000-000000000009', 'submission'),
  ('b0000001-0000-0000-0000-000000000001', 300, 'TASK_REWARD', 'Approved: Blog Post Review',             'aa000001-0000-0000-0000-000000000011', 'submission'),
  ('b0000001-0000-0000-0000-000000000001', 100, 'TASK_REWARD', 'Approved: Bootcamp Poster Distribution', 'aa000001-0000-0000-0000-000000000014', 'submission'),
  ('b0000001-0000-0000-0000-000000000001', 500, 'TASK_REWARD', 'Approved: Exclusive VIP Product Review', 'aa000001-0000-0000-0000-000000000030', 'submission'),

  -- Priya
  ('b0000001-0000-0000-0000-000000000002', 150, 'TASK_REWARD', 'Approved: Instagram Story Promotion',    'aa000001-0000-0000-0000-000000000002', 'submission'),
  ('b0000001-0000-0000-0000-000000000002', 200, 'TASK_REWARD', 'Approved: Campus Poster Display',        'aa000001-0000-0000-0000-000000000005', 'submission'),
  ('b0000001-0000-0000-0000-000000000002',  75, 'TASK_REWARD', 'Approved: Feedback Survey',              'aa000001-0000-0000-0000-000000000008', 'submission'),
  ('b0000001-0000-0000-0000-000000000002', 250, 'TASK_REWARD', 'Approved: Unboxing Video',               'aa000001-0000-0000-0000-000000000010', 'submission'),
  ('b0000001-0000-0000-0000-000000000002', 100, 'TASK_REWARD', 'Approved: Bootcamp Poster Distribution', 'aa000001-0000-0000-0000-000000000015', 'submission'),

  -- Rohan
  ('b0000001-0000-0000-0000-000000000003', 150, 'TASK_REWARD', 'Approved: Instagram Story Promotion',    'aa000001-0000-0000-0000-000000000003', 'submission'),
  ('b0000001-0000-0000-0000-000000000003', 100, 'TASK_REWARD', 'Approved: Trustpilot Review',            'aa000001-0000-0000-0000-000000000007', 'submission'),
  ('b0000001-0000-0000-0000-000000000003', 175, 'TASK_REWARD', 'Approved: Twitter/X Thread',             'aa000001-0000-0000-0000-000000000012', 'submission'),
  ('b0000001-0000-0000-0000-000000000003', 150, 'TASK_REWARD', 'Approved: Bootcamp Referral Blog',       'aa000001-0000-0000-0000-000000000016', 'submission'),

  -- Ananya
  ('b0000001-0000-0000-0000-000000000004', 100, 'TASK_REWARD', 'Approved: Product Feedback Form',        'aa000001-0000-0000-0000-000000000013', 'submission'),

  -- ★ POWER USER: Arjun Patel (8 approved tasks)
  ('b0000001-0000-0000-0000-000000000016', 150, 'TASK_REWARD', 'Approved: Instagram Story Promotion',    'aa000001-0000-0000-0000-000000000022', 'submission'),
  ('b0000001-0000-0000-0000-000000000016', 200, 'TASK_REWARD', 'Approved: Campus Poster Display',        'aa000001-0000-0000-0000-000000000023', 'submission'),
  ('b0000001-0000-0000-0000-000000000016', 100, 'TASK_REWARD', 'Approved: Trustpilot Review',            'aa000001-0000-0000-0000-000000000024', 'submission'),
  ('b0000001-0000-0000-0000-000000000016', 300, 'TASK_REWARD', 'Approved: Referral Sign-ups',            'aa000001-0000-0000-0000-000000000025', 'submission'),
  ('b0000001-0000-0000-0000-000000000016', 250, 'TASK_REWARD', 'Approved: Unboxing Video',               'aa000001-0000-0000-0000-000000000026', 'submission'),
  ('b0000001-0000-0000-0000-000000000016', 300, 'TASK_REWARD', 'Approved: Blog Post Review',             'aa000001-0000-0000-0000-000000000027', 'submission'),
  ('b0000001-0000-0000-0000-000000000016', 175, 'TASK_REWARD', 'Approved: Twitter/X Thread',             'aa000001-0000-0000-0000-000000000028', 'submission'),
  ('b0000001-0000-0000-0000-000000000016', 100, 'TASK_REWARD', 'Approved: Product Feedback Form',        'aa000001-0000-0000-0000-000000000029', 'submission')
ON CONFLICT DO NOTHING;

-- Update cached_points to match points_transaction sums
UPDATE users SET cached_points = 1575 WHERE id = 'b0000001-0000-0000-0000-000000000016'; -- Arjun (Power User) → #1
UPDATE users SET cached_points = 1650 WHERE id = 'b0000001-0000-0000-0000-000000000001'; -- Ishaan → #2 (was 1150 + 500 VIP)
UPDATE users SET cached_points = 775  WHERE id = 'b0000001-0000-0000-0000-000000000002'; -- Priya → #3
UPDATE users SET cached_points = 575  WHERE id = 'b0000001-0000-0000-0000-000000000003'; -- Rohan → #4
UPDATE users SET cached_points = 100  WHERE id = 'b0000001-0000-0000-0000-000000000004'; -- Ananya → #5

-- Update levels (using calculate_level if exists, else manual)
UPDATE users SET level = GREATEST(1, FLOOR(cached_points / 100)::int) WHERE id IN (
  'b0000001-0000-0000-0000-000000000016',
  'b0000001-0000-0000-0000-000000000001',
  'b0000001-0000-0000-0000-000000000002',
  'b0000001-0000-0000-0000-000000000003',
  'b0000001-0000-0000-0000-000000000004'
);

-- ────────────────────────────────────────────────────────────────────────────
-- 8. BADGES (seed badge definitions)
-- ────────────────────────────────────────────────────────────────────────────

INSERT INTO badge (id, name, description, icon, criteria_type, criteria_value, bonus_points) VALUES
  ('bb000001-0000-0000-0000-000000000001', 'First Steps',       'Complete your first task',         'footprint',           'tasks_completed', 1,  25),
  ('bb000001-0000-0000-0000-000000000002', 'Task Master',       'Complete 5 tasks',                 'workspace_premium',   'tasks_completed', 5,  50),
  ('bb000001-0000-0000-0000-000000000003', 'Point Collector',   'Earn 500 points',                  'toll',                'total_points',    500, 100),
  ('bb000001-0000-0000-0000-000000000004', 'Point Legend',      'Earn 1000 points',                 'emoji_events',        'total_points',    1000, 200),
  ('bb000001-0000-0000-0000-000000000005', 'Streak Starter',    'Maintain a 3-day streak',          'local_fire_department','streak_days',     3,  15),
  ('bb000001-0000-0000-0000-000000000006', 'Week Warrior',      'Maintain a 7-day streak',          'whatshot',            'streak_days',     7,  50)
ON CONFLICT (id) DO NOTHING;

-- ────────────────────────────────────────────────────────────────────────────
-- 9. REWARDS (seed reward catalogue)
-- ────────────────────────────────────────────────────────────────────────────

INSERT INTO reward (id, name, description, icon, category, cost_points, stock, is_active) VALUES
  ('cc000001-0000-0000-0000-000000000001', 'Amazon ₹100 Voucher',   'Get a ₹100 Amazon gift card',    'redeem',     'Vouchers',    200,  50, true),
  ('cc000001-0000-0000-0000-000000000002', 'Spotify 1-Month Premium','1 month of Spotify Premium',    'music_note', 'Digital',     300,  30, true),
  ('cc000001-0000-0000-0000-000000000003', 'Grove Growth T-Shirt',   'Exclusive branded t-shirt',     'checkroom',  'Merchandise', 500,  20, true),
  ('cc000001-0000-0000-0000-000000000004', 'Netflix 1-Month Sub',    '1 month of Netflix Standard',   'movie',      'Digital',     400,  15, true),
  ('cc000001-0000-0000-0000-000000000005', 'Campus Notebook Set',    'Premium notebook set (3 pcs)',  'edit_note',  'Merchandise', 150,  40, true)
ON CONFLICT (id) DO NOTHING;

COMMIT;

-- ============================================================================
-- EDGE CASE TESTS (run separately — these are expected to FAIL)
-- ============================================================================

-- ★ TEST: Duplicate enrollment (same user_id + task_id)
-- Expected result: ERROR due to UNIQUE constraint uq_enrollment_user_task
-- DO NOT RUN INSIDE TRANSACTION — run standalone to verify constraint works
/*
INSERT INTO enrollment (id, user_id, task_id, status)
VALUES (
  'f0000001-0000-0000-0000-999999999999',
  'b0000001-0000-0000-0000-000000000001',  -- Ishaan
  'e0000001-0000-0000-0000-000000000001',  -- Instagram Story (already enrolled)
  'ENROLLED'
);
-- Expected: ERROR: duplicate key value violates unique constraint "uq_enrollment_user_task"
*/

-- ★ TEST: Invalid enrollment (non-existent task_id)
-- Expected result: ERROR due to FK constraint on task(id)
/*
INSERT INTO enrollment (id, user_id, task_id, status)
VALUES (
  'f0000001-0000-0000-0000-999999999998',
  'b0000001-0000-0000-0000-000000000001',
  'e0000001-0000-0000-0000-999999999999',  -- non-existent task
  'ENROLLED'
);
-- Expected: ERROR: insert or update on table "enrollment" violates foreign key constraint
*/

-- ============================================================================
-- VERIFICATION QUERIES — Run these after seeding to validate data integrity
-- ============================================================================

-- 1. ✓ User point totals match (cached_points vs SUM of transactions)
SELECT u.full_name, u.cached_points,
       COALESCE(SUM(pt.amount), 0) AS computed_points,
       CASE WHEN u.cached_points = COALESCE(SUM(pt.amount), 0) THEN '✓ MATCH' ELSE '✗ MISMATCH' END AS status
FROM users u
LEFT JOIN points_transaction pt ON pt.user_id = u.id
WHERE u.role = 'STUDENT'
GROUP BY u.id, u.full_name, u.cached_points
ORDER BY u.cached_points DESC;

-- 2. ✓ Enrollment counts per task + capacity overflow check
SELECT t.title, t.max_capacity,
       COUNT(e.id) AS enrolled_count,
       COUNT(e.id) FILTER (WHERE e.status = 'COMPLETED') AS completed,
       COUNT(e.id) FILTER (WHERE e.status = 'ENROLLED') AS active,
       CASE
         WHEN t.max_capacity IS NOT NULL AND COUNT(e.id) > t.max_capacity
           THEN '✗ OVER CAPACITY'
         WHEN t.max_capacity IS NOT NULL AND COUNT(e.id) = t.max_capacity
           THEN '⚠ FULL'
         ELSE '✓ OK'
       END AS capacity_status
FROM task t
LEFT JOIN enrollment e ON e.task_id = t.id
GROUP BY t.id, t.title, t.max_capacity
ORDER BY t.title;

-- 3. ✓ Submission status breakdown
SELECT s.status, COUNT(*) AS count
FROM submission s
GROUP BY s.status;

-- 4. ✓ Leaderboard preview (verify order: Ishaan > Arjun > Priya > Rohan > Ananya)
SELECT ROW_NUMBER() OVER (ORDER BY u.cached_points DESC) AS rank,
       u.full_name, u.cached_points, u.level,
       (SELECT c.name FROM college c WHERE c.id = u.college_id) AS college
FROM users u
WHERE u.role = 'STUDENT' AND u.cached_points > 0
ORDER BY u.cached_points DESC;

-- 5. ✓ No duplicate enrollments (should return 0 rows)
SELECT user_id, task_id, COUNT(*) AS dup_count
FROM enrollment
GROUP BY user_id, task_id
HAVING COUNT(*) > 1;

-- 6. ✓ Tasks exceeding capacity (should return 0 rows — only FULL, not over)
SELECT t.title, t.max_capacity, COUNT(e.id) AS enrolled
FROM task t
JOIN enrollment e ON e.task_id = t.id
WHERE t.max_capacity IS NOT NULL
GROUP BY t.id, t.title, t.max_capacity
HAVING COUNT(e.id) > t.max_capacity;

-- 7. ✓ Late submissions detection (submitted_at > task.deadline)
SELECT s.id AS submission_id,
       t.title AS task_title,
       t.deadline,
       s.submitted_at,
       s.submitted_at - t.deadline AS late_by
FROM submission s
JOIN enrollment e ON e.id = s.enrollment_id
JOIN task t ON t.id = e.task_id
WHERE t.deadline IS NOT NULL AND s.submitted_at > t.deadline;
