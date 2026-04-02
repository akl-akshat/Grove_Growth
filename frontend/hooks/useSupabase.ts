/**
 * hooks/useSupabase.ts
 *
 * React Query hooks — all data fetching goes through here.
 *
 * FINAL HARDENING:
 *   - useCurrentUser() key includes userId → auto-clears on auth change
 *   - ALL invalidations use queryKeys factory (no manual strings)
 *   - Prefix keys used for bulk invalidation (all leaderboards, all stats)
 *   - Optimistic updates use factory notification keys
 *   - Hooks derive userId internally (no params)
 */

"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/lib/authStore";
import { queryKeys } from "@/lib/queryKeys";
import { fetchUserProfile, updateProfile, updateEmail } from "@/lib/api/auth";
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
  getCampaignById,
  getTasks,
  getTaskById,
  getMyEnrollments,
  getEnrollmentForTask,
  getPendingSubmissions,
  getSubmissionById,
  getRewards,
  getMyBadges,
  createCampaign,
  createTask,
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
  LeaderboardEntry,
  WeeklyLeaderboardEntry,
  MonthlyLeaderboardEntry,
  NotificationItem,
} from "@/types/api";

// ═══════════════════════════════════════════════════════════════
// useCurrentUser — THE single source for user profile
// Key includes userId → cache auto-clears on login/logout
// ═══════════════════════════════════════════════════════════════

export function useCurrentUser() {
  const userId = useAuthStore((s) => s.userId);

  return useQuery({
    queryKey: queryKeys.currentUser(userId ?? "__none__"),
    queryFn: () => fetchUserProfile(userId!),
    enabled: !!userId,
    staleTime: 5 * 60_000,
  });
}

// ═══════════════════════════════════════════════════════════════
// useUserStats — derives userId internally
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

export function useSubmissionById(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.submissionDetail(id ?? ""),
    queryFn: () => getSubmissionById(id!),
    enabled: !!id,
  });
}

export function useAdminStats() {
  return useQuery({
    queryKey: queryKeys.adminStats,
    queryFn: getAdminDashboardStats,
    staleTime: 30_000,
  });
}

export function useCampaignById(id: string | undefined) {
  return useQuery({
    queryKey: ["campaign", id] as const,
    queryFn: () => getCampaignById(id!),
    enabled: !!id,
  });
}

export function useCreateCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Parameters<typeof createCampaign>[0]) => createCampaign(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys._campaignsPrefix });
      qc.invalidateQueries({ queryKey: queryKeys.adminStats });
    },
  });
}

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Parameters<typeof createTask>[0]) => createTask(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys._tasksPrefix });
      qc.invalidateQueries({ queryKey: queryKeys._campaignsPrefix });
      qc.invalidateQueries({ queryKey: queryKeys.adminStats });
    },
  });
}

// ═══════════════════════════════════════════════════════════════
// MUTATIONS — ALL invalidations use queryKeys factory
// ═══════════════════════════════════════════════════════════════

export function useEnrollInTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (taskId: string) => enrollInTask(taskId),

    onMutate: async (taskId) => {
      // Cancel ongoing enrollment query for this task
      await qc.cancelQueries({ queryKey: queryKeys.enrollmentForTask(taskId) });

      // Snapshot for rollback
      const prevEnrollment = qc.getQueryData(queryKeys.enrollmentForTask(taskId));

      // Optimistically set enrollment to a placeholder (non-null = enrolled)
      qc.setQueryData(queryKeys.enrollmentForTask(taskId), {
        id: "__optimistic__",
        user_id: "",
        task_id: taskId,
        status: "ENROLLED" as const,
        enrolled_at: new Date().toISOString(),
        completed_at: null,
      });

      return { prevEnrollment };
    },

    onError: (_err, taskId, context) => {
      // Rollback to previous state
      if (context?.prevEnrollment !== undefined) {
        qc.setQueryData(queryKeys.enrollmentForTask(taskId), context.prevEnrollment);
      }
    },

    onSuccess: (_data, taskId) => {
      qc.invalidateQueries({ queryKey: queryKeys.myEnrollments });
      qc.invalidateQueries({ queryKey: queryKeys.enrollmentForTask(taskId) });
      qc.invalidateQueries({ queryKey: queryKeys.task(taskId) });
      // Also refresh tasks list (enrollment_count changed)
      qc.invalidateQueries({ queryKey: queryKeys._tasksPrefix });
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
      // Invalidate ALL leaderboard variants via prefix
      qc.invalidateQueries({ queryKey: queryKeys._leaderboardPrefix });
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
      // Review affects points → invalidate ALL leaderboards + ALL user stats
      qc.invalidateQueries({ queryKey: queryKeys._leaderboardPrefix });
      qc.invalidateQueries({ queryKey: queryKeys._userStatsPrefix });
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
      if (userId) {
        qc.invalidateQueries({ queryKey: queryKeys.userStats(userId) });
        qc.invalidateQueries({ queryKey: queryKeys.currentUser(userId) });
      }
    },
  });
}

export function useDailyCheckin() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.userId);
  return useMutation({
    mutationFn: () => dailyCheckin(),
    onSuccess: () => {
      if (userId) {
        qc.invalidateQueries({ queryKey: queryKeys.userStats(userId) });
        qc.invalidateQueries({ queryKey: queryKeys.currentUser(userId) });
      }
    },
  });
}

export function useSpinWheel() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.userId);
  return useMutation({
    mutationFn: () => spinWheel(),
    onSuccess: () => {
      if (userId) {
        qc.invalidateQueries({ queryKey: queryKeys.userStats(userId) });
        qc.invalidateQueries({ queryKey: queryKeys.currentUser(userId) });
      }
      qc.invalidateQueries({ queryKey: queryKeys._leaderboardPrefix });
    },
  });
}

// Optimistic update — mark notification as read instantly
export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (notifId: string) => markNotificationRead(notifId),
    onMutate: async (notifId) => {
      // Cancel outgoing refetches using prefix key
      await qc.cancelQueries({ queryKey: queryKeys._notificationsPrefix });

      // Snapshot for rollback
      const prevNotifications = qc.getQueriesData<NotificationItem[]>({
        queryKey: queryKeys._notificationsPrefix,
      });
      const prevCount = qc.getQueryData<number>(queryKeys.unreadCount);

      // Optimistically update all notification caches
      qc.setQueriesData<NotificationItem[]>(
        { queryKey: queryKeys._notificationsPrefix },
        (old) =>
          old?.map((n) => (n.id === notifId ? { ...n, is_read: true } : n))
      );

      // Optimistically decrement unread count
      qc.setQueryData<number>(queryKeys.unreadCount, (old) =>
        old && old > 0 ? old - 1 : 0
      );

      return { prevNotifications, prevCount };
    },
    onError: (_err, _notifId, context) => {
      // Rollback to snapshots
      if (context?.prevNotifications) {
        for (const [key, data] of context.prevNotifications) {
          qc.setQueryData(key, data);
        }
      }
      if (context?.prevCount !== undefined) {
        qc.setQueryData(queryKeys.unreadCount, context.prevCount);
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys._notificationsPrefix });
      qc.invalidateQueries({ queryKey: queryKeys.unreadCount });
    },
  });
}

export function useMarkAllRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: queryKeys._notificationsPrefix });

      const prevNotifications = qc.getQueriesData<NotificationItem[]>({
        queryKey: queryKeys._notificationsPrefix,
      });
      const prevCount = qc.getQueryData<number>(queryKeys.unreadCount);

      qc.setQueriesData<NotificationItem[]>(
        { queryKey: queryKeys._notificationsPrefix },
        (old) => old?.map((n) => ({ ...n, is_read: true }))
      );
      qc.setQueryData<number>(queryKeys.unreadCount, 0);

      return { prevNotifications, prevCount };
    },
    onError: (_err, _vars, context) => {
      if (context?.prevNotifications) {
        for (const [key, data] of context.prevNotifications) {
          qc.setQueryData(key, data);
        }
      }
      if (context?.prevCount !== undefined) {
        qc.setQueryData(queryKeys.unreadCount, context.prevCount);
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys._notificationsPrefix });
      qc.invalidateQueries({ queryKey: queryKeys.unreadCount });
    },
  });
}

// ═══════════════════════════════════════════════════════════════
// Profile Updates
// ═══════════════════════════════════════════════════════════════

export function useUpdateProfile() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.userId);
  
  return useMutation({
    mutationFn: (updates: { full_name?: string; notification_preferences?: Record<string, boolean> }) => {
      if (!userId) throw new Error("Not logged in");
      return updateProfile(userId, updates);
    },
    onSuccess: () => {
      if (userId) {
        qc.invalidateQueries({ queryKey: queryKeys.currentUser(userId) });
        qc.invalidateQueries({ queryKey: queryKeys.userStats(userId) });
      }
    },
  });
}

export function useUpdateEmail() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.userId);

  return useMutation({
    mutationFn: (newEmail: string) => updateEmail(newEmail),
    onSuccess: () => {
      if (userId) {
        qc.invalidateQueries({ queryKey: queryKeys.currentUser(userId) });
      }
    },
  });
}
