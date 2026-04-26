-- Migration: Add is_featured column to campaign table
-- Run this once in the Supabase SQL editor

ALTER TABLE campaign
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false;

-- Create an index for fast filtering of featured campaigns
CREATE INDEX IF NOT EXISTS idx_campaign_is_featured ON campaign (is_featured) WHERE is_featured = true;
