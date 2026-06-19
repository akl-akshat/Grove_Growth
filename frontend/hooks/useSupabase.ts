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
  getCampaignAnalytics,
  getTaskAnalytics,
} from "@/lib/api/rpc";
import type { CampaignAnalytics, TaskAnalytics } from "@/lib/api/rpc";
import {
  getCampaigns,
  getCampaignById,
  getTasks,
  getTaskById,
  getMyEnrollments,
  getEnrollmentForTask,
  getPendingSubmissions,
  getSubmissionById,
  getSubmissionForEnrollment,
  getRewards,
  getMyBadges,
  createCampaign,
  updateCampaign,
  createTask,
  updateTask,
  getMyRedemptions,
  getPendingRedemptions,
  getAllRedemptions,
  getAllRewards,
  createReward,
  updateReward,
  deleteReward,
  adminUploadCoupons,
  adminSetAllCouponExpiry,
  adminUpdateCouponExpiry,
  getCouponStats,
  getRewardCoupons,
  getCommunityPosts,
  createPost,
  togglePostLike,
  uploadPostMedia,
  getComments,
  createComment,
  getPostById,
  getMyLastSpin,
  getXPHistory,
  getSkillsRadar,
  getSkills,
  createSkill,
  getDirectMessages,
  sendDirectMessage,
  markMessagesRead,
  getRecentChats,
  getQuickTasks,
  getAdminQuickTasks,
  createQuickTask,
  expireQuickTasks,
  getWheelConfig,
  adminSaveWheelConfig,
  getPublicXPHistory,
  getPublicSkillsRadar,
  // Community enhancements
  getCommunityCategories,
  getCommunityChannels,
  createChannel,
  updateChannel,
  deleteChannel,
  incrementPostView,
  sendFollowRequest,
  respondToFollowRequest,
  getFollowStats,
  getPendingFollowRequests,
  getMyFollowRequest,
  getIncomingFollowRequest,
  getConnectedUsers,
  isConnected,
  removeConnection,
  getFollowersList,
  getFollowingList,
} from "@/lib/api/queries";
import type { CreateRewardInput, XPHistoryPoint, SkillScore, DirectMessage, CreateQuickTaskInput, ApplicationInput, CreateChannelInput, CommunityPostSort } from "@/lib/api/queries";
import type { CommunityCategory, CommunityChannel, FollowRequest, UserConnection, FollowStats, FollowUser } from "@/types/api";
import {
  submitCampaignApplication,
  getMyApplications,
  getMyApplicationForCampaign,
  getCampaignApplications,
  reviewApplication,
  bulkReviewApplications,
  uploadResume,
  checkCampaignAccess,
} from "@/lib/api/queries";
import type { CampaignApplication } from "@/types/api";
import type { QuickTask, WheelConfig, WheelSlot } from "@/types/api";
import { useEffect } from "react";
import { supabase } from "@/lib/supabase";
import {
  enrollInTask,
  submitTask,
  reviewSubmission,
  redeemReward,
  dailyCheckin,
  spinWheel,
} from "@/lib/api/edge";
import { processRedemption, getProgramLeaderboard } from "@/lib/api/rpc";
import type { ProgramLeaderboardEntry } from "@/lib/api/rpc";
import type {
  LeaderboardEntry,
  WeeklyLeaderboardEntry,
  MonthlyLeaderboardEntry,
  NotificationItem,
  CommunityPost,
  PostComment,
  Session,
  SessionRegistration,
  SessionAttendance,
  SessionAnalytics,
} from "@/types/api";
import {
  getSessions,
  getPublicAndEnrolledSessions,
  getSessionById,
  createSession,
  updateSession,
  deleteSession,
  getMySessionRegistration,
  registerForSession,
  cancelSessionRegistration,
  joinSession,
  leaveSession,
  getSessionRegistrations,
  getSessionAttendanceRecords,
  getSessionAnalyticsData,
  exportSessionCSV,
} from "@/lib/api/sessions";
import type { CreateSessionInput } from "@/lib/api/sessions";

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

export function useSubmissionForEnrollment(enrollmentId: string | undefined) {
  return useQuery({
    queryKey: ["submission-for-enrollment", enrollmentId ?? ""] as const,
    queryFn: () => getSubmissionForEnrollment(enrollmentId!),
    enabled: !!enrollmentId,
    staleTime: 15_000,
    refetchInterval: 30_000, // poll every 30s so status updates automatically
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
    queryKey: queryKeys.campaignDetail(id ?? ""),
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

export function useUpdateCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: Parameters<typeof updateCampaign>[1] }) =>
      updateCampaign(id, updates),
    onSuccess: (_, { id }) => {
      qc.invalidateQueries({ queryKey: queryKeys._campaignsPrefix });
      qc.invalidateQueries({ queryKey: queryKeys.campaignDetail(id) });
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

export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: Parameters<typeof updateTask>[1] }) =>
      updateTask(id, updates),
    onSuccess: (_, { id }) => {
      qc.invalidateQueries({ queryKey: queryKeys._tasksPrefix });
      qc.invalidateQueries({ queryKey: queryKeys.task(id) });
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
      qc.invalidateQueries({ queryKey: queryKeys._skillsRadarPrefix });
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
      qc.invalidateQueries({ queryKey: queryKeys._skillsRadarPrefix });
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
      qc.invalidateQueries({ queryKey: ["lastSpin"] });
    },
  });
}

export function useLastSpin() {
  return useQuery({
    queryKey: ["lastSpin"] as const,
    queryFn: getMyLastSpin,
    staleTime: 30_000,
    refetchInterval: 60_000, // re-check once a minute for cooldown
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

// ═══════════════════════════════════════════════════════════════
// REDEMPTION HOOKS
// ═══════════════════════════════════════════════════════════════

// Student: own redemptions (for duplicate-request guard on rewards page)
export function useMyRedemptions() {
  return useQuery({
    queryKey: queryKeys.myRedemptions,
    queryFn: getMyRedemptions,
    staleTime: 30_000,
  });
}

// Admin: all PENDING redemptions with user + reward details
export function usePendingRedemptions() {
  return useQuery({
    queryKey: queryKeys.pendingRedemptions,
    queryFn: getPendingRedemptions,
    staleTime: 15_000,
  });
}

// Admin: ALL redemptions (pending + processed) for the Reward Verification view
export function useAllRedemptions() {
  return useQuery({
    queryKey: [...queryKeys._redemptionsPrefix, "all"],
    queryFn: getAllRedemptions,
    staleTime: 15_000,
  });
}

// Admin: approve or reject a redemption
export function useProcessRedemption() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: {
      redemptionId: string;
      action: "APPROVE" | "REJECT";
      deliveryDate?: string | null;
      adminNotes?: string | null;
      rejectionReason?: string | null;
    }) =>
      processRedemption({
        p_redemption_id:    params.redemptionId,
        p_action:           params.action,
        p_delivery_date:    params.deliveryDate ?? null,
        p_admin_notes:      params.adminNotes ?? null,
        p_rejection_reason: params.rejectionReason ?? null,
      }),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: queryKeys._redemptionsPrefix });
      qc.invalidateQueries({ queryKey: queryKeys.adminStats });
      qc.invalidateQueries({ queryKey: queryKeys._notificationsPrefix });
      qc.invalidateQueries({ queryKey: queryKeys.unreadCount });
      if (variables.action === "REJECT") {
        qc.invalidateQueries({ queryKey: queryKeys._userStatsPrefix });
        qc.invalidateQueries({ queryKey: queryKeys._leaderboardPrefix });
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

// ═══════════════════════════════════════════════════════════════
// ADMIN REWARD MANAGEMENT HOOKS
// ═══════════════════════════════════════════════════════════════

export function useAllRewards() {
  return useQuery({
    queryKey: queryKeys.allRewards,
    queryFn: getAllRewards,
    staleTime: 30_000,
  });
}

export function useCreateReward() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateRewardInput) => createReward(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.allRewards });
      qc.invalidateQueries({ queryKey: queryKeys.rewards });
      qc.invalidateQueries({ queryKey: queryKeys.adminStats });
    },
  });
}

export function useUpdateReward() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: Partial<CreateRewardInput> }) =>
      updateReward(id, updates),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.allRewards });
      qc.invalidateQueries({ queryKey: queryKeys.rewards });
    },
  });
}

export function useDeleteReward() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteReward(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.allRewards });
      qc.invalidateQueries({ queryKey: queryKeys.rewards });
      qc.invalidateQueries({ queryKey: queryKeys.adminStats });
    },
  });
}

// Admin: upload coupon codes for a COUPON-type reward (expiry mandatory)
export function useUploadCoupons() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ rewardId, codes, expiresAt }: { rewardId: string; codes: string[]; expiresAt: string }) =>
      adminUploadCoupons(rewardId, codes, expiresAt),
    onSuccess: (_data, { rewardId }) => {
      qc.invalidateQueries({ queryKey: queryKeys.allRewards });
      qc.invalidateQueries({ queryKey: queryKeys.rewards });
      qc.invalidateQueries({ queryKey: queryKeys.couponStats(rewardId) });
      qc.invalidateQueries({ queryKey: ["reward-coupons", rewardId] });
    },
  });
}

// Admin: bulk-update expiry for all unused codes of a reward
export function useSetAllCouponExpiry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ rewardId, expiresAt }: { rewardId: string; expiresAt: string }) =>
      adminSetAllCouponExpiry(rewardId, expiresAt),
    onSuccess: (_data, { rewardId }) => {
      qc.invalidateQueries({ queryKey: queryKeys.couponStats(rewardId) });
      qc.invalidateQueries({ queryKey: ["reward-coupons", rewardId] });
      qc.invalidateQueries({ queryKey: queryKeys.allRewards });
    },
  });
}

// Admin: update expiry for a single coupon code
export function useUpdateCouponExpiry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ couponId, expiresAt, rewardId }: {
      couponId: string;
      expiresAt: string | null;
      rewardId: string;      // needed for cache invalidation
    }) => adminUpdateCouponExpiry(couponId, expiresAt),
    onSuccess: (_data, { rewardId }) => {
      qc.invalidateQueries({ queryKey: ["reward-coupons", rewardId] });
      qc.invalidateQueries({ queryKey: queryKeys.couponStats(rewardId) });
      qc.invalidateQueries({ queryKey: queryKeys.allRewards });
    },
  });
}

// Admin: get coupon inventory stats for a specific reward
export function useCouponStats(rewardId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.couponStats(rewardId ?? ""),
    queryFn: () => getCouponStats(rewardId!),
    enabled: !!rewardId,
    staleTime: 30_000,
  });
}

// Admin: list all coupon codes for a reward
export function useRewardCoupons(rewardId: string | undefined) {
  return useQuery({
    queryKey: ["reward-coupons", rewardId ?? ""],
    queryFn: () => getRewardCoupons(rewardId!),
    enabled: !!rewardId,
    staleTime: 15_000,
  });
}

// ═══════════════════════════════════════════════════════════════
// Community Posts
// ═══════════════════════════════════════════════════════════════

// prefix key for bulk invalidation
const COMMUNITY_POSTS_PREFIX = ["community", "posts"] as const;

export function useCommunityPosts(
  options: { channelId?: string | null; sort?: CommunityPostSort } = {}
) {
  const { channelId, sort = "latest" } = options;
  return useQuery({
    queryKey: [...COMMUNITY_POSTS_PREFIX, channelId ?? "all", sort] as const,
    queryFn: () => getCommunityPosts({ limit: 50, channelId, sort }),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

export function useCreatePost() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.userId);

  return useMutation({
    mutationFn: async (params: { content: string; file?: File; tag?: string; channelId?: string | null }) => {
      let media_url: string | undefined;
      if (params.file && userId) {
        media_url = await uploadPostMedia(userId, params.file);
      }
      return createPost({
        content: params.content,
        media_url,
        tag: params.tag,
        channel_id: params.channelId ?? undefined,
      });
    },
    onSuccess: () => {
      // Invalidate all community post variants
      qc.invalidateQueries({ queryKey: COMMUNITY_POSTS_PREFIX });
    },
  });
}

export function useToggleLike() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (postId: string) => togglePostLike(postId),

    // Optimistic update on both feed + single-post cache
    onMutate: async (postId) => {
      await qc.cancelQueries({ queryKey: COMMUNITY_POSTS_PREFIX });
      await qc.cancelQueries({ queryKey: ["post", postId] });

      // snapshot all community post caches
      const prevFeeds = qc.getQueriesData<CommunityPost[]>({ queryKey: COMMUNITY_POSTS_PREFIX });
      const prevPost = qc.getQueryData<CommunityPost>(["post", postId]);

      const optimistic = (p: CommunityPost) => ({
        ...p,
        liked_by_me: !p.liked_by_me,
        likes_count: p.liked_by_me ? Math.max(0, p.likes_count - 1) : p.likes_count + 1,
      });

      qc.setQueriesData<CommunityPost[]>(
        { queryKey: COMMUNITY_POSTS_PREFIX },
        (old) => old?.map((p) => (p.id === postId ? optimistic(p) : p))
      );
      if (prevPost) {
        qc.setQueryData<CommunityPost>(["post", postId], optimistic(prevPost));
      }

      return { prevFeeds, prevPost };
    },

    // Apply real server result
    onSuccess: (result, postId) => {
      const apply = (p: CommunityPost) => ({
        ...p,
        liked_by_me: result.liked,
        likes_count: result.likes_count,
      });

      qc.setQueriesData<CommunityPost[]>(
        { queryKey: COMMUNITY_POSTS_PREFIX },
        (old) => old?.map((p) => (p.id === postId ? apply(p) : p))
      );
      const post = qc.getQueryData<CommunityPost>(["post", postId]);
      if (post) qc.setQueryData<CommunityPost>(["post", postId], apply(post));
    },

    onError: (_err, postId, ctx) => {
      if (ctx?.prevFeeds) {
        for (const [key, data] of ctx.prevFeeds) qc.setQueryData(key, data);
      }
      if (ctx?.prevPost) qc.setQueryData(["post", postId], ctx.prevPost);
    },

    onSettled: (_data, _err, postId) => {
      qc.invalidateQueries({ queryKey: COMMUNITY_POSTS_PREFIX });
      qc.invalidateQueries({ queryKey: ["post", postId] });
    },
  });
}

// ═══════════════════════════════════════════════════════════════
// Comments
// ═══════════════════════════════════════════════════════════════

export function useComments(postId: string) {
  return useQuery({
    queryKey: ["comments", postId],
    queryFn: () => getComments(postId),
    enabled: !!postId,
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
}

export function useCreateComment(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ content, parentCommentId }: { content: string; parentCommentId?: string | null }) =>
      createComment(postId, content, parentCommentId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["comments", postId] });
      // Update view counts in feed to reflect new comment count
      qc.invalidateQueries({ queryKey: COMMUNITY_POSTS_PREFIX });
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["comments", postId] });
    },
  });
}

export function usePostById(postId: string) {
  return useQuery({
    queryKey: ["post", postId],
    queryFn: () => getPostById(postId),
    enabled: !!postId,
    staleTime: 30_000,
  });
}

// ═══════════════════════════════════════════════════════════════
// Community Categories & Channels
// ═══════════════════════════════════════════════════════════════

export function useCommunityCategories() {
  return useQuery<CommunityCategory[]>({
    queryKey: ["community", "categories"] as const,
    queryFn: getCommunityCategories,
    staleTime: 5 * 60_000,  // categories change rarely
  });
}

export function useCommunityChannels(categoryId?: string) {
  return useQuery<CommunityChannel[]>({
    queryKey: ["community", "channels", categoryId ?? "all"] as const,
    queryFn: () => getCommunityChannels(categoryId),
    staleTime: 5 * 60_000,
  });
}

export function useCreateChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateChannelInput) => createChannel(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["community", "categories"] });
      qc.invalidateQueries({ queryKey: ["community", "channels"] });
    },
  });
}

export function useUpdateChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: Partial<CreateChannelInput & { status: 'active' | 'archived' }> }) =>
      updateChannel(id, updates),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["community", "categories"] });
      qc.invalidateQueries({ queryKey: ["community", "channels"] });
    },
  });
}

export function useDeleteChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteChannel(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["community", "categories"] });
      qc.invalidateQueries({ queryKey: ["community", "channels"] });
    },
  });
}

// ═══════════════════════════════════════════════════════════════
// Post Views
// ═══════════════════════════════════════════════════════════════

export function useIncrementPostView() {
  return useMutation({
    mutationFn: (postId: string) => incrementPostView(postId),
    // fire-and-forget — no cache invalidation needed, view is recorded server-side
  });
}

// ═══════════════════════════════════════════════════════════════
// Follow & Connection System
// ═══════════════════════════════════════════════════════════════

export function useSendFollowRequest() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.userId);
  return useMutation({
    mutationFn: (receiverId: string) => sendFollowRequest(receiverId),
    onSuccess: (_data, receiverId) => {
      // Refresh follow request state for the target user
      qc.invalidateQueries({ queryKey: ["my-follow-request", receiverId] });
      if (userId) qc.invalidateQueries({ queryKey: ["follow-stats", userId] });
    },
  });
}

export function useRespondToFollowRequest() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.userId);
  return useMutation({
    mutationFn: ({ requestId, action }: { requestId: string; action: "accept" | "reject" }) =>
      respondToFollowRequest(requestId, action),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pending-follow-requests"] });
      qc.invalidateQueries({ queryKey: ["connected-users"] });
      if (userId) qc.invalidateQueries({ queryKey: ["follow-stats", userId] });
    },
  });
}

export function useFollowStats(userId: string | undefined) {
  return useQuery<FollowStats>({
    queryKey: ["follow-stats", userId ?? ""] as const,
    queryFn: () => getFollowStats(userId!),
    enabled: !!userId,
    staleTime: 30_000,
  });
}

export function useFollowersList(userId: string | undefined) {
  return useQuery<FollowUser[]>({
    queryKey: ["followers-list", userId ?? ""] as const,
    queryFn: () => getFollowersList(userId!),
    enabled: !!userId,
    staleTime: 15_000,
  });
}

export function useFollowingList(userId: string | undefined) {
  return useQuery<FollowUser[]>({
    queryKey: ["following-list", userId ?? ""] as const,
    queryFn: () => getFollowingList(userId!),
    enabled: !!userId,
    staleTime: 15_000,
  });
}

export function useRemoveConnection() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.userId);
  return useMutation({
    mutationFn: (targetUserId: string) => removeConnection(targetUserId),
    onSuccess: (_data, targetUserId) => {
      qc.invalidateQueries({ queryKey: ["is-connected", targetUserId] });
      qc.invalidateQueries({ queryKey: ["connected-users"] });
      qc.invalidateQueries({ queryKey: ["followers-list", targetUserId] });
      if (userId) {
        qc.invalidateQueries({ queryKey: ["follow-stats", userId] });
        qc.invalidateQueries({ queryKey: ["following-list", userId] });
      }
    },
  });
}

export function usePendingFollowRequests() {
  return useQuery<FollowRequest[]>({
    queryKey: ["pending-follow-requests"] as const,
    queryFn: getPendingFollowRequests,
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
}

export function useMyFollowRequest(receiverId: string | undefined) {
  return useQuery<FollowRequest | null>({
    queryKey: ["my-follow-request", receiverId ?? ""] as const,
    queryFn: () => getMyFollowRequest(receiverId!),
    enabled: !!receiverId,
    staleTime: 15_000,
  });
}

export function useIncomingFollowRequest(senderId: string | undefined) {
  return useQuery<FollowRequest | null>({
    queryKey: ["incoming-follow-request", senderId ?? ""] as const,
    queryFn: () => getIncomingFollowRequest(senderId!),
    enabled: !!senderId,
    staleTime: 15_000,
  });
}

export function useConnectedUsers() {
  return useQuery<UserConnection[]>({
    queryKey: ["connected-users"] as const,
    queryFn: getConnectedUsers,
    staleTime: 30_000,
  });
}

export function useIsConnected(otherUserId: string | undefined) {
  return useQuery<boolean>({
    queryKey: ["is-connected", otherUserId ?? ""] as const,
    queryFn: () => isConnected(otherUserId!),
    enabled: !!otherUserId,
    staleTime: 30_000,
  });
}

// ═══════════════════════════════════════════════════════════════
// useXPHistory — cumulative XP events for the progression chart
// ═══════════════════════════════════════════════════════════════

export function useXPHistory() {
  const userId = useAuthStore((s) => s.userId);

  return useQuery<XPHistoryPoint[]>({
    queryKey: queryKeys.xpHistory(userId ?? "__none__"),
    queryFn: getXPHistory,
    enabled: !!userId,
    staleTime: 60_000,
  });
}

// ═══════════════════════════════════════════════════════════════
// useSkillsRadar — per-skill scores derived from completed tasks
// ═══════════════════════════════════════════════════════════════

export function useSkillsRadar() {
  const userId = useAuthStore((s) => s.userId);

  return useQuery<SkillScore[]>({
    queryKey: queryKeys.skillsRadar(userId ?? "__none__"),
    queryFn: getSkillsRadar,
    enabled: !!userId,
    staleTime: 60_000,
  });
}

// ═══════════════════════════════════════════════════════════════
// Dynamic Skills
// ═══════════════════════════════════════════════════════════════

export function useSkills() {
  return useQuery<string[]>({
    queryKey: queryKeys.skills,
    queryFn: getSkills,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateSkill() {
  const queryClient = useQueryClient();

  return useMutation<string, Error, string>({
    mutationFn: createSkill,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys._skillsPrefix });
    },
  });
}

// ═══════════════════════════════════════════════════════════════
// Campaign & Task Analytics
// ═══════════════════════════════════════════════════════════════

export function useCampaignAnalytics() {
  return useQuery<CampaignAnalytics[]>({
    queryKey: queryKeys.campaignAnalytics,
    queryFn: getCampaignAnalytics,
    staleTime: 60_000,
  });
}

export function useTaskAnalytics(campaignId?: string) {
  return useQuery<TaskAnalytics[]>({
    queryKey: queryKeys.taskAnalytics(campaignId),
    queryFn: () => getTaskAnalytics(campaignId),
    staleTime: 60_000,
  });
}

// ═══════════════════════════════════════════════════════════════
// Direct Messages
// ═══════════════════════════════════════════════════════════════

export function useDirectMessages(otherUserId: string | undefined) {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.userId);

  const queryKey = ["direct_messages", otherUserId];

  useEffect(() => {
    if (!userId || !otherUserId) return;

    const sub = supabase
      .channel(`chat_${userId}_${otherUserId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "direct_messages",
        },
        (payload) => {
          const newMsg = payload.new as DirectMessage;
          const isRelevant = 
             (newMsg.sender_id === userId && newMsg.receiver_id === otherUserId) ||
             (newMsg.sender_id === otherUserId && newMsg.receiver_id === userId);
          
          if (isRelevant) {
             qc.setQueryData<DirectMessage[]>(queryKey, (old) => {
               if (!old) return [newMsg];
               if (old.some(m => m.id === newMsg.id)) return old; // Skip optimistic dupe
               return [...old, newMsg];
             });
          }
          qc.invalidateQueries({ queryKey: ["recent_chats"] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(sub);
    };
  }, [userId, otherUserId, qc]);

  return useQuery<DirectMessage[]>({
    queryKey,
    queryFn: () => getDirectMessages(otherUserId!),
    enabled: !!userId && !!otherUserId,
    staleTime: 30_000,
  });
}

export function useSendMessage() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.userId);

  return useMutation({
    mutationFn: ({ receiverId, content }: { receiverId: string, content: string }) => 
      sendDirectMessage(receiverId, content),
    onMutate: async ({ receiverId, content }) => {
      if (!userId) return;
      const queryKey = ["direct_messages", receiverId];
      await qc.cancelQueries({ queryKey });

      const prevMessages = qc.getQueryData<DirectMessage[]>(queryKey);

      const optimisticMsg: DirectMessage = {
        id: `opt_${Date.now()}`,
        sender_id: userId,
        receiver_id: receiverId,
        content,
        is_read: false,
        created_at: new Date().toISOString(),
      };

      qc.setQueryData<DirectMessage[]>(queryKey, (old) => 
        old ? [...old, optimisticMsg] : [optimisticMsg]
      );

      return { prevMessages, queryKey };
    },
    onError: (err, variables, context) => {
      if (context?.prevMessages) {
        qc.setQueryData(context.queryKey, context.prevMessages);
      }
    },
    onSettled: (data, err, variables) => {
      qc.invalidateQueries({ queryKey: ["direct_messages", variables.receiverId] });
      qc.invalidateQueries({ queryKey: ["recent_chats"] });
    }
  });
}

export function useMarkMessagesRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (otherUserId: string) => markMessagesRead(otherUserId),
    onSuccess: (data, otherUserId) => {
      // Optimistically update the UI to avoid lag
      qc.setQueryData<DirectMessage[]>(["direct_messages", otherUserId], (old) => {
        if (!old) return old;
        return old.map(m => m.sender_id === otherUserId ? { ...m, is_read: true } : m);
      });
      qc.invalidateQueries({ queryKey: ["recent_chats"] });
    }
  });
}

export function useRecentChats() {
  const userId = useAuthStore((s) => s.userId);

  return useQuery({
    queryKey: ["recent_chats"],
    queryFn: getRecentChats,
    enabled: !!userId,
    staleTime: 30_000,
    refetchInterval: 30_000, // Background updates for unread counts
  });
}

// ═══════════════════════════════════════════════════════════════
// Quick Tasks
// ═══════════════════════════════════════════════════════════════

/** Student: live quick tasks (auto-expires when seconds_remaining hits 0) */
export function useQuickTasks() {
  const userId = useAuthStore((s) => s.userId);
  return useQuery({
    queryKey: queryKeys.quickTasks,
    queryFn:  getQuickTasks,
    enabled:  !!userId,
    staleTime: 10_000,
    refetchInterval: 15_000,  // poll every 15s so countdown stays in sync
  });
}

/** Admin: all quick tasks including expired */
export function useAdminQuickTasks() {
  const userId = useAuthStore((s) => s.userId);
  return useQuery({
    queryKey: queryKeys.adminQuickTasks,
    queryFn:  getAdminQuickTasks,
    enabled:  !!userId,
    staleTime: 10_000,
    refetchInterval: 20_000,
  });
}

/** Admin: create a new quick task (activates immediately) */
export function useCreateQuickTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateQuickTaskInput) => createQuickTask(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.adminQuickTasks });
      qc.invalidateQueries({ queryKey: queryKeys.quickTasks });
    },
  });
}

/** Admin/cron: close all expired quick tasks */
export function useExpireQuickTasks() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: expireQuickTasks,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.adminQuickTasks });
      qc.invalidateQueries({ queryKey: queryKeys.quickTasks });
    },
  });
}

// ═══════════════════════════════════════════════════════════════
// Wheel Config
// ═══════════════════════════════════════════════════════════════

/** Student + Admin: get the currently active wheel config */
export function useWheelConfig() {
  const userId = useAuthStore((s) => s.userId);
  return useQuery({
    queryKey: queryKeys.wheelConfig,
    queryFn:  getWheelConfig,
    enabled:  !!userId,
    staleTime: 60_000,   // config changes rarely; 1-min cache is fine
  });
}

/** Admin: save + activate a new 6-slot wheel configuration */
export function useSaveWheelConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (slots: WheelSlot[]) => adminSaveWheelConfig(slots),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.wheelConfig });
    },
  });
}

// ═══════════════════════════════════════════════════════════════
// Public Profile Hooks (fetch data for any user by userId)
// ═══════════════════════════════════════════════════════════════

/** Fetch another user's auth profile (name, college, avatar, etc.) */
export function usePublicUserProfile(userId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.publicProfile(userId ?? "__none__"),
    queryFn:  () => fetchUserProfile(userId!),
    enabled:  !!userId,
    staleTime: 5 * 60_000,
  });
}

/** Fetch another user's stats (XP, rank, tasks, badges, streak) */
export function usePublicUserStats(userId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.publicUserStats(userId ?? "__none__"),
    queryFn:  () => getUserStats(userId!),
    enabled:  !!userId,
    staleTime: 30_000,
  });
}

/** Fetch XP history for any user (for the public progression chart) */
export function usePublicXPHistory(userId: string | undefined) {
  return useQuery<XPHistoryPoint[]>({
    queryKey: queryKeys.publicXPHistory(userId ?? "__none__"),
    queryFn:  () => getPublicXPHistory(userId!),
    enabled:  !!userId,
    staleTime: 60_000,
  });
}

/** Fetch skills radar for any user (for the public profile skills section) */
export function usePublicSkillsRadar(userId: string | undefined) {
  return useQuery<SkillScore[]>({
    queryKey: queryKeys.publicSkillsRadar(userId ?? "__none__"),
    queryFn:  () => getPublicSkillsRadar(userId!),
    enabled:  !!userId,
    staleTime: 60_000,
  });
}

// ═══════════════════════════════════════════════════════════════
// LIVE SESSIONS
// ═══════════════════════════════════════════════════════════════


/** List sessions for a specific campaign (admin + student) */
export function useSessions(campaignId?: string) {
  return useQuery<Session[]>({
    queryKey: queryKeys.sessions(campaignId),
    queryFn: () => getSessions(campaignId),
    staleTime: 30_000,
  });
}

/** List all sessions the current student can see (public + enrolled campaigns) */
export function useStudentSessions() {
  return useQuery<Session[]>({
    queryKey: ["student-sessions"] as const,
    queryFn: getPublicAndEnrolledSessions,
    staleTime: 30_000,
    refetchInterval: 60_000, // re-check live status every minute
  });
}

/** Single session by ID */
export function useSessionById(sessionId: string | undefined) {
  return useQuery<Session>({
    queryKey: queryKeys.session(sessionId ?? ""),
    queryFn: () => getSessionById(sessionId!),
    enabled: !!sessionId,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

/** Current user's registration status for a specific session */
export function useMySessionRegistration(sessionId: string | undefined) {
  return useQuery<SessionRegistration | null>({
    queryKey: queryKeys.mySessionReg(sessionId ?? ""),
    queryFn: () => getMySessionRegistration(sessionId!),
    enabled: !!sessionId,
    staleTime: 30_000,
  });
}

/** Admin: all registrations for a session */
export function useSessionRegistrations(sessionId: string | undefined) {
  return useQuery<SessionRegistration[]>({
    queryKey: queryKeys.sessionRegistration(sessionId ?? ""),
    queryFn: () => getSessionRegistrations(sessionId!),
    enabled: !!sessionId,
    staleTime: 15_000,
    refetchInterval: 15_000,   // auto-refresh every 15s so admin sees new registrations live
  });
}

/** Admin: all attendance records for a session */
export function useSessionAttendance(sessionId: string | undefined) {
  return useQuery<SessionAttendance[]>({
    queryKey: queryKeys.sessionAttendance(sessionId ?? ""),
    queryFn: () => getSessionAttendanceRecords(sessionId!),
    enabled: !!sessionId,
    staleTime: 10_000,
    refetchInterval: 10_000,   // auto-refresh every 10s so admin sees join/leave in near real-time
  });
}

/** Admin: aggregated analytics for a session */
export function useSessionAnalytics(sessionId: string | undefined) {
  return useQuery<SessionAnalytics>({
    queryKey: queryKeys.sessionAnalytics(sessionId ?? ""),
    queryFn: () => getSessionAnalyticsData(sessionId!),
    enabled: !!sessionId,
    staleTime: 60_000,
  });
}

// ── Session Mutations ──────────────────────────────────────────

export function useCreateSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSessionInput) => createSession(input),
    onSuccess: (_, { campaign_id }) => {
      qc.invalidateQueries({ queryKey: queryKeys._sessionsPrefix });
      qc.invalidateQueries({ queryKey: queryKeys.sessions(campaign_id) });
      qc.invalidateQueries({ queryKey: queryKeys._notificationsPrefix });
      qc.invalidateQueries({ queryKey: queryKeys.unreadCount });
    },
  });
}

export function useUpdateSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      updates,
    }: {
      id: string;
      updates: Parameters<typeof updateSession>[1];
    }) => updateSession(id, updates),
    onSuccess: (session) => {
      qc.invalidateQueries({ queryKey: queryKeys._sessionsPrefix });
      qc.invalidateQueries({ queryKey: queryKeys.session(session.id) });
      qc.invalidateQueries({ queryKey: queryKeys.sessions(session.campaign_id) });
    },
  });
}

export function useDeleteSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteSession(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys._sessionsPrefix });
    },
  });
}

export function useRegisterForSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => registerForSession(sessionId),
    onSuccess: (_, sessionId) => {
      qc.invalidateQueries({ queryKey: queryKeys.mySessionReg(sessionId) });
      qc.invalidateQueries({ queryKey: queryKeys._sessionsPrefix });
      qc.invalidateQueries({ queryKey: queryKeys.sessionRegistration(sessionId) });
    },
  });
}

export function useCancelSessionRegistration() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => cancelSessionRegistration(sessionId),
    onSuccess: (_, sessionId) => {
      qc.invalidateQueries({ queryKey: queryKeys.mySessionReg(sessionId) });
      qc.invalidateQueries({ queryKey: queryKeys._sessionsPrefix });
    },
  });
}

export function useJoinSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => joinSession(sessionId),
    onSuccess: (_, sessionId) => {
      qc.invalidateQueries({ queryKey: queryKeys.sessionAttendance(sessionId) });
    },
  });
}

export function useLeaveSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => leaveSession(sessionId),
    onSuccess: (_, sessionId) => {
      qc.invalidateQueries({ queryKey: queryKeys.sessionAttendance(sessionId) });
      qc.invalidateQueries({ queryKey: queryKeys.sessionAnalytics(sessionId) });
    },
  });
}

// ═══════════════════════════════════════════════════════════════
// Campaign Applications (Selective Programs)
// ═══════════════════════════════════════════════════════════════

/** Student: get all my applications (My Programs dashboard) */
export function useMyApplications() {
  const userId = useAuthStore((s) => s.userId);
  return useQuery({
    queryKey: queryKeys.myApplications,
    queryFn: getMyApplications,
    enabled: !!userId,
    staleTime: 30_000,
  });
}

/** Student: get my application status for a specific campaign */
export function useMyApplicationForCampaign(campaignId: string | undefined) {
  const userId = useAuthStore((s) => s.userId);
  return useQuery({
    queryKey: queryKeys.myApplicationForCampaign(campaignId ?? ""),
    queryFn: () => getMyApplicationForCampaign(campaignId!),
    enabled: !!userId && !!campaignId,
    staleTime: 30_000,
  });
}

/** Admin: get all applications for a campaign */
export function useCampaignApplications(campaignId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.campaignApplications(campaignId ?? ""),
    queryFn: () => getCampaignApplications(campaignId!),
    enabled: !!campaignId,
    staleTime: 15_000,
  });
}

/** Student: submit a new application */
export function useSubmitApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ApplicationInput) => submitCampaignApplication(input),
    onSuccess: (_, input) => {
      qc.invalidateQueries({ queryKey: queryKeys.myApplications });
      qc.invalidateQueries({ queryKey: queryKeys.myApplicationForCampaign(input.campaign_id) });
      qc.invalidateQueries({ queryKey: queryKeys._notificationsPrefix });
      qc.invalidateQueries({ queryKey: queryKeys.unreadCount });
    },
  });
}

/** Admin: review a single application (accept or reject) */
export function useReviewApplication() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.userId);
  return useMutation({
    mutationFn: ({
      applicationId,
      action,
      campaignId,
    }: {
      applicationId: string;
      action: "SELECTED" | "REJECTED";
      campaignId: string;
    }) => reviewApplication(applicationId, action, userId!),
    onSuccess: (_, { campaignId }) => {
      qc.invalidateQueries({ queryKey: queryKeys.campaignApplications(campaignId) });
      qc.invalidateQueries({ queryKey: queryKeys._notificationsPrefix });
    },
  });
}

/** Admin: bulk review multiple applications */
export function useBulkReviewApplications() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.userId);
  return useMutation({
    mutationFn: ({
      applicationIds,
      action,
      campaignId,
    }: {
      applicationIds: string[];
      action: "SELECTED" | "REJECTED";
      campaignId: string;
    }) => bulkReviewApplications(applicationIds, action, userId!),
    onSuccess: (_, { campaignId }) => {
      qc.invalidateQueries({ queryKey: queryKeys.campaignApplications(campaignId) });
      qc.invalidateQueries({ queryKey: queryKeys._notificationsPrefix });
    },
  });
}

/** Student: check if current user can access campaign's internal content */
export function useCampaignAccess(campaignId: string | undefined) {
  const userId = useAuthStore((s) => s.userId);
  return useQuery({
    queryKey: queryKeys.campaignAccess(campaignId ?? ""),
    queryFn: () => checkCampaignAccess(campaignId!),
    enabled: !!userId && !!campaignId,
    staleTime: 60_000,
  });
}

/** Student: upload resume for an application */
export function useUploadResume() {
  const userId = useAuthStore((s) => s.userId);
  return useMutation({
    mutationFn: ({ campaignId, file }: { campaignId: string; file: File }) =>
      uploadResume(userId!, campaignId, file),
  });
}

// =================================================================
// Program-Specific Hooks (Selective Campaigns Workspace)
// =================================================================

/** SELECTED students + admins: get program-specific leaderboard */
export function useProgramLeaderboard(campaignId: string | undefined) {
  const userId = useAuthStore((s) => s.userId);
  return useQuery<ProgramLeaderboardEntry[]>({
    queryKey: queryKeys.programLeaderboard(campaignId ?? ""),
    queryFn: () => getProgramLeaderboard(campaignId!),
    enabled: !!userId && !!campaignId,
    staleTime: 60_000,
  });
}

/** SELECTED students: get sessions for a specific selective program */
export function useProgramSessions(campaignId: string | undefined) {
  const userId = useAuthStore((s) => s.userId);
  return useQuery<Session[]>({
    queryKey: queryKeys.programSessions(campaignId ?? ""),
    queryFn: () => getSessions(campaignId!),
    enabled: !!userId && !!campaignId,
    staleTime: 30_000,
  });
}
