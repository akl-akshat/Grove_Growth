/**
 * lib/api/rpc.ts
 *
 * Typed wrappers for Supabase RPC functions.
 * Maps backend Postgres functions → clean TypeScript calls.
 */

import { supabase } from "../supabase";

// ─── Types ──────────────────────────────────────────────────────

export interface LeaderboardEntry {
  rank: number;
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  college_name: string | null;
  cached_points: number;
  level: number;
  badge_count: number;
}

export interface WeeklyLeaderboardEntry {
  rank: number;
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  weekly_points: number;
}

export interface MonthlyLeaderboardEntry {
  rank: number;
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  monthly_points: number;
}

export interface UserRank {
  rank: number;
  total_users: number;
  percentile: number;
  cached_points: number;
}

export interface UserLevel {
  level: number;
  current_points: number;
  level_min_points: number;
  next_level_points: number | null;
  points_to_next: number;
  progress_pct: number;
  is_max_level: boolean;
}

export interface UserStats {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  cached_points: number;
  streak_days: number;
  rank: UserRank;
  level: UserLevel;
  badge_count: number;
  tasks_enrolled: number;
  tasks_completed: number;
  pending_submissions: number;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string | null;
  reference_id: string | null;
  reference_type: string | null;
  is_read: boolean;
  created_at: string;
}

export interface AdminDashboardStats {
  total_students: number;
  pending_verifications: number;
  active_campaigns: number;
  active_tasks: number;
  pending_submissions: number;
  total_enrollments: number;
  total_points_awarded: number;
  total_rewards_redeemed: number;
  total_badges_awarded: number;
  avg_points_per_student: number;
}

export interface TaskDetail {
  task: Record<string, unknown>;
  enrollment_count: number;
  completed_count: number;
  pending_submissions: number;
  approved_submissions: number;
  capacity_remaining: number | null;
}

// ─── RPC Wrappers ───────────────────────────────────────────────

export async function getLeaderboard(limit = 50, offset = 0) {
  const { data, error } = await supabase.rpc("get_leaderboard", {
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw error;
  return data as LeaderboardEntry[];
}

export async function getWeeklyLeaderboard(limit = 50, offset = 0) {
  const { data, error } = await supabase.rpc("get_weekly_leaderboard", {
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw error;
  return data as WeeklyLeaderboardEntry[];
}

export async function getMonthlyLeaderboard(limit = 50, offset = 0) {
  const { data, error } = await supabase.rpc("get_monthly_leaderboard", {
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw error;
  return data as MonthlyLeaderboardEntry[];
}

export async function getUserStats(userId: string) {
  const { data, error } = await supabase.rpc("get_user_stats", {
    p_user_id: userId,
  });
  if (error) throw error;
  return data as UserStats;
}

export async function getUserRank(userId: string) {
  const { data, error } = await supabase.rpc("get_user_rank", {
    p_user_id: userId,
  });
  if (error) throw error;
  return data as UserRank;
}

export async function getUserLevel(userId: string) {
  const { data, error } = await supabase.rpc("get_user_level", {
    p_user_id: userId,
  });
  if (error) throw error;
  return data as UserLevel;
}

// ── Notifications (use auth.uid() — no user_id param) ──

export async function getUserNotifications(limit = 20, offset = 0) {
  const { data, error } = await supabase.rpc("get_user_notifications", {
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw error;
  return data as NotificationItem[];
}

export async function getUnreadNotificationCount() {
  const { data, error } = await supabase.rpc("get_unread_notification_count");
  if (error) throw error;
  return data as number;
}

export async function markNotificationRead(notificationId: string) {
  const { data, error } = await supabase.rpc("mark_notification_read", {
    p_notification_id: notificationId,
  });
  if (error) throw error;
  return data as boolean;
}

export async function markAllNotificationsRead() {
  const { data, error } = await supabase.rpc("mark_all_notifications_read");
  if (error) throw error;
  return data as number;
}

// ── Admin ──

export async function getAdminDashboardStats() {
  const { data, error } = await supabase.rpc("get_admin_dashboard_stats");
  if (error) throw error;
  return data as AdminDashboardStats;
}

export async function getTaskDetail(taskId: string) {
  const { data, error } = await supabase.rpc("get_task_detail", {
    p_task_id: taskId,
  });
  if (error) throw error;
  return data as TaskDetail;
}
