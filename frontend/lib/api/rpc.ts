/**
 * lib/api/rpc.ts
 *
 * Typed RPC wrappers — uses shared types from @/types/api.
 * All errors go through normalizeError().
 *
 * FIX #3: Errors standardized.
 * FIX #9: Return types from shared types (not local duplicates).
 */

import { supabase } from "../supabase";
import { normalizeError } from "../errors";
import type {
  LeaderboardEntry,
  WeeklyLeaderboardEntry,
  MonthlyLeaderboardEntry,
  UserStats,
  UserRank,
  UserLevel,
  NotificationItem,
  AdminDashboardStats,
  TaskDetail,
  ProcessRedemptionResult,
} from "@/types/api";

// ─── Analytics Types ──────────────────────────────────────────────────────────

// Program-specific leaderboard entry (selective campaigns only)
export interface ProgramLeaderboardEntry {
  rank:         number;
  user_id:      string;
  full_name:    string;
  avatar_url:   string | null;
  college_name: string | null;
  program_xp:   number;
  tasks_done:   number;
}

export interface CampaignAnalytics {
  campaign_id: string;
  title: string;
  status: string;
  total_enrollments: number;
  total_completions: number;
  unique_students: number;
  completion_rate: number | null;
}

export interface TaskAnalytics {
  task_id: string;
  title: string;
  campaign_id: string;
  max_capacity: number | null;
  total_enrollments: number;
  total_completions: number;
  pending_submissions: number;
  approved_submissions: number;
  completion_rate: number | null;
}

// ─── Helper ─────────────────────────────────────────────────────

async function rpc<T>(name: string, params?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, params);
  if (error) {
    const normalized = normalizeError(error);
    throw new Error(normalized.message);
  }
  return data as T;
}

// ─── Leaderboard ────────────────────────────────────────────────

export const getLeaderboard = (limit = 50, offset = 0) =>
  rpc<LeaderboardEntry[]>("get_leaderboard", { p_limit: limit, p_offset: offset });

export const getWeeklyLeaderboard = (limit = 50, offset = 0) =>
  rpc<WeeklyLeaderboardEntry[]>("get_weekly_leaderboard", { p_limit: limit, p_offset: offset });

export const getMonthlyLeaderboard = (limit = 50, offset = 0) =>
  rpc<MonthlyLeaderboardEntry[]>("get_monthly_leaderboard", { p_limit: limit, p_offset: offset });

// ─── User ───────────────────────────────────────────────────────

export const getUserStats = (userId: string) =>
  rpc<UserStats>("get_user_stats", { p_user_id: userId });

export const getUserRank = (userId: string) =>
  rpc<UserRank>("get_user_rank", { p_user_id: userId });

export const getUserLevel = (userId: string) =>
  rpc<UserLevel>("get_user_level", { p_user_id: userId });

// ─── Notifications (use auth.uid() — no user_id param) ──

export const getUserNotifications = (limit = 20, offset = 0) =>
  rpc<NotificationItem[]>("get_user_notifications", { p_limit: limit, p_offset: offset });

export const getUnreadNotificationCount = () =>
  rpc<number>("get_unread_notification_count");

export const markNotificationRead = (notificationId: string) =>
  rpc<boolean>("mark_notification_read", { p_notification_id: notificationId });

export const markAllNotificationsRead = () =>
  rpc<number>("mark_all_notifications_read");

// ─── Admin ──────────────────────────────────────────────────────

export const getAdminDashboardStats = () =>
  rpc<AdminDashboardStats>("get_admin_dashboard_stats");

export const getTaskDetail = (taskId: string) =>
  rpc<TaskDetail>("get_task_detail", { p_task_id: taskId });

export const processRedemption = (params: {
  p_redemption_id: string;
  p_action: "APPROVE" | "REJECT";
  p_delivery_date?: string | null;   // DATE string 'YYYY-MM-DD' — required for APPROVE on MANUAL rewards
  p_admin_notes?: string | null;
  p_rejection_reason?: string | null; // required for REJECT
}) => rpc<ProcessRedemptionResult>("process_redemption", params);

// ─── Coupon Management (Admin) ───────────────────────────────────

export const adminUploadCoupons = (params: {
  p_reward_id: string;
  p_codes: string[];
}) => rpc<{ inserted: number; skipped_duplicates: number }>("admin_upload_coupons", params);

export const getCouponStats = (params: { p_reward_id: string }) =>
  rpc<{ total: number; used: number; available: number }>("get_coupon_stats", params);

// ─── Campaign & Task Analytics ────────────────────────────────────────────────

export const getCampaignAnalytics = () =>
  rpc<CampaignAnalytics[]>("get_campaign_analytics");

export const getTaskAnalytics = (campaignId?: string) =>
  rpc<TaskAnalytics[]>("get_task_analytics", {
    p_campaign_id: campaignId ?? null,
  });

// ─── Program Leaderboard (Selective Campaigns) ───────────────────

export const getProgramLeaderboard = (campaignId: string) =>
  rpc<ProgramLeaderboardEntry[]>("get_program_leaderboard", {
    p_campaign_id: campaignId,
  });
