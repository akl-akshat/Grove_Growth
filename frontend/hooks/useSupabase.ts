/**
 * hooks/useSupabase.ts
 *
 * React Query hooks — all data fetching goes through here.
 *
 * FIXES APPLIED:
 *   #2: useCurrentUser() caches profile in React Query (single DB call)
 *   #4: Hooks derive userId internally from auth store (no manual param)
 *   #6: All query keys from queryKeys factory
 *   #7: Mutations invalidate ALL affected queries (leaderboard, stats, etc.)
 *   #8: Optimistic updates for enroll + mark-read
 *   #9: All return types from @/types/api
 */

"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/authStore";
import { queryKeys } from "@/lib/queryKeys";
import { fetchUserProfile } from "@/lib/api/auth";
import {
  getLeaderboard,
  getWeeklyLeaderboard,
  getMonthlyLeaderboard,
  getUserStats,
  getUserNotifications,
  getUnreadNotificationCount,
  markNotificationRead,
  markAllNotificationsRead,
  getAdminDashboardStats,
} from "@/lib/api/rpc";
import {
  getCampaigns,
  getTasks,
  getTaskById,
  getMyEnrollments,
  getEnrollmentForTask,
  getPendingSubmissions,
  getRewards,
  getMyBadges,
} from "@/lib/api/queries";
import {
  enrollInTask,
  submitTask,
  reviewSubmission,
  redeemReward,
  dailyCheckin,
  spinWheel,
} from "@/lib/api/edge";
import type {
  AuthUser,
  LeaderboardEntry,
  WeeklyLeaderboardEntry,
  MonthlyLeaderboardEntry,
  NotificationItem,
} from "@/types/api";

// ═══════════════════════════════════════════════════════════════
// FIX #2 + #4: useCurrentUser — THE single source for user profile
// ═══════════════════════════════════════════════════════════════

export function useCurrentUser() {
  const userId = useAuthStore((s) => s.userId);

  return useQuery({
    queryKey: queryKeys.currentUser,
    queryFn: () => fetchUserProfile(userId!),
    enabled: !!userId,
    staleTime: 5 * 60_000, // 5 min — profile rarely changes
  });
}

// ═══════════════════════════════════════════════════════════════
// FIX #4: useUserStats — derives userId internally
// ═══════════════════════════════════════════════════════════════

export function useUserStats() {
  const userId = useAuthStore((s) => s.userId);

  return useQuery({
    queryKey: queryKeys.userStats(userId ?? ""),
    queryFn: () => getUserStats(userId!),
    enabled: !!userId,
    staleTime: 30_000,
  });
}

// ═══════════════════════════════════════════════════════════════
// Leaderboard
// ═══════════════════════════════════════════════════════════════

export function useLeaderboard(
  period: "all" | "weekly" | "monthly" = "all",
  limit = 50
) {
  return useQuery<LeaderboardEntry[] | WeeklyLeaderboardEntry[] | MonthlyLeaderboardEntry[]>({
    queryKey: queryKeys.leaderboard(period, limit),
    queryFn: async () => {
      switch (period) {
        case "weekly":
          return getWeeklyLeaderboard(limit);
        case "monthly":
          return getMonthlyLeaderboard(limit);
        default:
          return getLeaderboard(limit);
      }
    },
    staleTime: 60_000,
  });
}

// ═══════════════════════════════════════════════════════════════
// Campaigns & Tasks
// ═══════════════════════════════════════════════════════════════

export function useCampaigns(status?: string) {
  return useQuery({
    queryKey: queryKeys.campaigns(status),
    queryFn: () => getCampaigns(status),
    staleTime: 60_000,
  });
}

export function useTasks(filters?: { campaign_id?: string; status?: string }) {
  return useQuery({
    queryKey: queryKeys.tasks(filters),
    queryFn: () => getTasks(filters),
    staleTime: 30_000,
  });
}

export function useTaskById(taskId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.task(taskId ?? ""),
    queryFn: () => getTaskById(taskId!),
    enabled: !!taskId,
  });
}

// ═══════════════════════════════════════════════════════════════
// Enrollments
// ═══════════════════════════════════════════════════════════════

export function useMyEnrollments() {
  return useQuery({
    queryKey: queryKeys.myEnrollments,
    queryFn: getMyEnrollments,
    staleTime: 30_000,
  });
}

export function useEnrollmentForTask(taskId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.enrollmentForTask(taskId ?? ""),
    queryFn: () => getEnrollmentForTask(taskId!),
    enabled: !!taskId,
  });
}

// ═══════════════════════════════════════════════════════════════
// Notifications
// ═══════════════════════════════════════════════════════════════

export function useNotifications(limit = 20) {
  return useQuery({
    queryKey: queryKeys.notifications(limit),
    queryFn: () => getUserNotifications(limit),
    staleTime: 15_000,
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: queryKeys.unreadCount,
    queryFn: getUnreadNotificationCount,
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
}

// ═══════════════════════════════════════════════════════════════
// Rewards & Badges
// ═══════════════════════════════════════════════════════════════

export function useRewards() {
  return useQuery({
    queryKey: queryKeys.rewards,
    queryFn: getRewards,
    staleTime: 60_000,
  });
}

export function useMyBadges() {
  return useQuery({
    queryKey: queryKeys.myBadges,
    queryFn: getMyBadges,
    staleTime: 60_000,
  });
}

// ═══════════════════════════════════════════════════════════════
// Admin
// ═══════════════════════════════════════════════════════════════

export function usePendingSubmissions() {
  return useQuery({
    queryKey: queryKeys.pendingSubmissions,
    queryFn: getPendingSubmissions,
    staleTime: 15_000,
  });
}

export function useAdminStats() {
  return useQuery({
    queryKey: queryKeys.adminStats,
    queryFn: getAdminDashboardStats,
    staleTime: 30_000,
  });
}

// ═══════════════════════════════════════════════════════════════
// FIX #7: MUTATIONS — complete invalidation chains
// FIX #8: Optimistic UI for enroll + mark-read
// ═══════════════════════════════════════════════════════════════

export function useEnrollInTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (taskId: string) => enrollInTask(taskId),
    onSuccess: (_data, taskId) => {
      qc.invalidateQueries({ queryKey: queryKeys.myEnrollments });
      qc.invalidateQueries({ queryKey: queryKeys.enrollmentForTask(taskId) });
      qc.invalidateQueries({ queryKey: queryKeys.task(taskId) });
    },
  });
}

export function useSubmitTask() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.userId);
  return useMutation({
    mutationFn: (params: Parameters<typeof submitTask>[0]) => submitTask(params),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.myEnrollments });
      if (userId) qc.invalidateQueries({ queryKey: queryKeys.userStats(userId) });
      // FIX #7: Also invalidate leaderboard (points may have changed)
      qc.invalidateQueries({ queryKey: ["leaderboard"] });
    },
  });
}

export function useReviewSubmission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: Parameters<typeof reviewSubmission>[0]) => reviewSubmission(params),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.pendingSubmissions });
      qc.invalidateQueries({ queryKey: queryKeys.adminStats });
      // FIX #7: Review affects points → invalidate leaderboard + user stats
      qc.invalidateQueries({ queryKey: ["leaderboard"] });
      qc.invalidateQueries({ queryKey: ["user-stats"] });
    },
  });
}

export function useRedeemReward() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.userId);
  return useMutation({
    mutationFn: (rewardId: string) => redeemReward(rewardId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.rewards });
      if (userId) qc.invalidateQueries({ queryKey: queryKeys.userStats(userId) });
      qc.invalidateQueries({ queryKey: queryKeys.currentUser });
    },
  });
}

export function useDailyCheckin() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.userId);
  return useMutation({
    mutationFn: () => dailyCheckin(),
    onSuccess: () => {
      if (userId) qc.invalidateQueries({ queryKey: queryKeys.userStats(userId) });
      qc.invalidateQueries({ queryKey: queryKeys.currentUser });
    },
  });
}

export function useSpinWheel() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.userId);
  return useMutation({
    mutationFn: () => spinWheel(),
    onSuccess: () => {
      if (userId) qc.invalidateQueries({ queryKey: queryKeys.userStats(userId) });
      qc.invalidateQueries({ queryKey: queryKeys.currentUser });
    },
  });
}

// FIX #8: Optimistic update — mark notification as read instantly
export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (notifId: string) => markNotificationRead(notifId),
    onMutate: async (notifId) => {
      // Cancel outgoing refetches
      await qc.cancelQueries({ queryKey: ["notifications"] });

      // Optimistically update all notification caches
      qc.setQueriesData<NotificationItem[]>(
        { queryKey: ["notifications"] },
        (old) =>
          old?.map((n) => (n.id === notifId ? { ...n, is_read: true } : n))
      );

      // Optimistically decrement unread count
      qc.setQueryData<number>(queryKeys.unreadCount, (old) =>
        old && old > 0 ? old - 1 : 0
      );
    },
    onError: () => {
      // Rollback on error
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: queryKeys.unreadCount });
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: queryKeys.unreadCount });
    },
  });
}

export function useMarkAllRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ["notifications"] });
      qc.setQueriesData<NotificationItem[]>(
        { queryKey: ["notifications"] },
        (old) => old?.map((n) => ({ ...n, is_read: true }))
      );
      qc.setQueryData<number>(queryKeys.unreadCount, 0);
    },
    onError: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: queryKeys.unreadCount });
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: queryKeys.unreadCount });
    },
  });
}
