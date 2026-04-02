-- ============================================================================
-- GROVE GROWTH — Migration 009
-- Add notification preferences to public.users table
-- ============================================================================

ALTER TABLE public.users 
ADD COLUMN notification_preferences JSONB DEFAULT '{
  "campaign_updates": true,
  "task_deadlines": true,
  "leaderboard_changes": false,
  "new_reward_alerts": true
}';
