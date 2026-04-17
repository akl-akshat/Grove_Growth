-- ─────────────────────────────────────────────────────────────────────────────
-- Add Campaign Bonus Migration
-- Run this in your Supabase SQL Editor to add bonus fields to campaigns
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.campaign
  ADD COLUMN IF NOT EXISTS bonus_points integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bonus_xp integer NOT NULL DEFAULT 0;

-- Optional: Update an existing campaign with some bonus values for testing
-- UPDATE public.campaign SET bonus_points = 500, bonus_xp = 1000 WHERE title = 'Your Campaign Title';
