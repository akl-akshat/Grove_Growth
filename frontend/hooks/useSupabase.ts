/**
 * hooks/useSupabase.ts
 *
 * React Query hooks for data fetching.
 * Each hook wraps an RPC/query call with loading, error, and refetch support.
 */

"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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

// ─── Data Fetching Hooks ────────────────────────────────────────

export function useUserStats(userId: string | undefined) {
  return useQuery({
    queryKey: ["user-stats", userId],
    queryFn: () => getUserStats(userId!),
    enabled: !!userId,
    staleTime: 30_000, // 30s
  });
}

export function useLeaderboard(
  period: "all" | "weekly" | "monthly" = "all",
  limit = 50
) {
  return useQuery({
    queryKey: ["leaderboard", period, limit],
    queryFn: async () => {
      switch (period) {
        case "weekly":
          return (await getWeeklyLeaderboard(limit)) as unknown[];
        case "monthly":
          return (await getMonthlyLeaderboard(limit)) as unknown[];
        default:
          return (await getLeaderboard(limit)) as unknown[];
      }
    },
    staleTime: 60_000,
  });
}

export function useCampaigns(status?: string) {
  return useQuery({
    queryKey: ["campaigns", status],
    queryFn: () => getCampaigns(status),
    staleTime: 60_000,
  });
}

export function useTasks(filters?: { campaign_id?: string; status?: string }) {
  return useQuery({
    queryKey: ["tasks", filters],
    queryFn: () => getTasks(filters),
    staleTime: 30_000,
  });
}

export function useTaskById(taskId: string | undefined) {
  return useQuery({
    queryKey: ["task", taskId],
    queryFn: () => getTaskById(taskId!),
    enabled: !!taskId,
  });
}

export function useMyEnrollments() {
  return useQuery({
    queryKey: ["my-enrollments"],
    queryFn: getMyEnrollments,
    staleTime: 30_000,
  });
}

export function useEnrollmentForTask(taskId: string | undefined) {
  return useQuery({
    queryKey: ["enrollment", taskId],
    queryFn: () => getEnrollmentForTask(taskId!),
    enabled: !!taskId,
  });
}

export function useNotifications(limit = 20) {
  return useQuery({
    queryKey: ["notifications", limit],
    queryFn: () => getUserNotifications(limit),
    staleTime: 15_000,
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: ["unread-count"],
    queryFn: getUnreadNotificationCount,
    staleTime: 15_000,
    refetchInterval: 30_000, // Poll every 30s
  });
}

export function useRewards() {
  return useQuery({
    queryKey: ["rewards"],
    queryFn: getRewards,
    staleTime: 60_000,
  });
}

export function useMyBadges() {
  return useQuery({
    queryKey: ["my-badges"],
    queryFn: getMyBadges,
    staleTime: 60_000,
  });
}

export function usePendingSubmissions() {
  return useQuery({
    queryKey: ["pending-submissions"],
    queryFn: getPendingSubmissions,
    staleTime: 15_000,
  });
}

export function useAdminStats() {
  return useQuery({
    queryKey: ["admin-stats"],
    queryFn: getAdminDashboardStats,
    staleTime: 30_000,
  });
}

// ─── Mutation Hooks ─────────────────────────────────────────────

export function useEnrollInTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (taskId: string) => enrollInTask(taskId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-enrollments"] });
      qc.invalidateQueries({ queryKey: ["enrollment"] });
      qc.invalidateQueries({ queryKey: ["task"] });
    },
  });
}

export function useSubmitTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: Parameters<typeof submitTask>[0]) => submitTask(params),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-enrollments"] });
      qc.invalidateQueries({ queryKey: ["user-stats"] });
    },
  });
}

export function useReviewSubmission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: Parameters<typeof reviewSubmission>[0]) =>
      reviewSubmission(params),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pending-submissions"] });
      qc.invalidateQueries({ queryKey: ["admin-stats"] });
    },
  });
}

export function useRedeemReward() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (rewardId: string) => redeemReward(rewardId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rewards"] });
      qc.invalidateQueries({ queryKey: ["user-stats"] });
    },
  });
}

export function useDailyCheckin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => dailyCheckin(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["user-stats"] });
    },
  });
}

export function useSpinWheel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => spinWheel(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["user-stats"] });
    },
  });
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (notifId: string) => markNotificationRead(notifId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["unread-count"] });
    },
  });
}

export function useMarkAllRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["unread-count"] });
    },
  });
}
