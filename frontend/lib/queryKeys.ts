/**
 * lib/queryKeys.ts
 *
 * Query key factory — ensures consistent, typed keys across all hooks.
 * Every React Query call MUST use keys from this factory.
 */

export const queryKeys = {
  // ── Auth / User ──
  currentUser: (userId: string) => ["current-user", userId] as const,

  // ── Prefix keys for bulk invalidation (e.g. invalidate ALL leaderboards) ──
  _leaderboardPrefix: ["leaderboard"] as const,
  _userStatsPrefix: ["user-stats"] as const,
  _notificationsPrefix: ["notifications"] as const,
  _tasksPrefix: ["tasks"] as const,
  _campaignsPrefix: ["campaigns"] as const,

  // ── User Stats ──
  userStats: (userId: string) => ["user-stats", userId] as const,

  // ── Leaderboard ──
  leaderboard: (period: string, limit: number) =>
    ["leaderboard", period, limit] as const,

  // ── Campaigns ──
  campaigns: (status?: string) => ["campaigns", status ?? "all"] as const,
  campaignDetail: (id: string) => ["campaign", id] as const,

  // ── Tasks ──
  tasks: (filters?: { campaign_id?: string; status?: string }) =>
    ["tasks", filters?.campaign_id ?? "all", filters?.status ?? "all"] as const,
  task: (taskId: string) => ["task", taskId] as const,

  // ── Enrollments ──
  myEnrollments: ["my-enrollments"] as const,
  enrollmentForTask: (taskId: string) => ["enrollment", taskId] as const,

  // ── Submissions ──
  pendingSubmissions: ["pending-submissions"] as const,
  submissionDetail: (id: string) => ["submission", id] as const,

  // ── Notifications ──
  notifications: (limit: number) => ["notifications", limit] as const,
  unreadCount: ["unread-count"] as const,

  // ── Rewards ──
  rewards: ["rewards"] as const,

  // ── Badges ──
  myBadges: ["my-badges"] as const,

  // ── Admin ──
  adminStats: ["admin-stats"] as const,
  taskDetail: (taskId: string) => ["task-detail", taskId] as const,

  // ── Redemptions ──
  _redemptionsPrefix: ["redemptions"] as const,
  myRedemptions: ["redemptions", "mine"] as const,
  pendingRedemptions: ["redemptions", "pending"] as const,

  // ── Admin Rewards ──
  allRewards: ["all-rewards"] as const,

  // ── XP History (chart) ──
  xpHistory: (userId: string) => ["xp-history", userId] as const,

  // ── Skills Radar ──
  _skillsRadarPrefix: ["skills-radar"] as const,
  skillsRadar: (userId: string) => ["skills-radar", userId] as const,

  // ── Dynamic Skills ──
  _skillsPrefix: ["skills"] as const,
  skills: ["skills", "all"] as const,

  // ── Analytics ──
  _analyticsPrefix: ["analytics"] as const,
  campaignAnalytics: ["analytics", "campaigns"] as const,
  taskAnalytics: (campaignId?: string) =>
    ["analytics", "tasks", campaignId ?? "all"] as const,

  // ── Coupon Stats (Admin) ──
  couponStats: (rewardId: string) => ["coupon-stats", rewardId] as const,

  // ── Quick Tasks ──
  quickTasks:      ["quick-tasks", "student"]  as const,
  adminQuickTasks: ["quick-tasks", "admin"]    as const,

  // ── Wheel Config ──
  wheelConfig: ["wheel-config"] as const,

  // ── Public Profile (any user, viewed by others) ──
  publicProfile:     (userId: string) => ["public-profile",      userId] as const,
  publicUserStats:   (userId: string) => ["public-user-stats",   userId] as const,
  publicXPHistory:   (userId: string) => ["public-xp-history",   userId] as const,
  publicSkillsRadar: (userId: string) => ["public-skills-radar", userId] as const,

  // ── Live Sessions ──
  _sessionsPrefix:      ["sessions"] as const,
  sessions:             (campaignId?: string) => ["sessions", campaignId ?? "all"] as const,
  session:              (sessionId: string)   => ["session",  sessionId] as const,
  sessionRegistration:  (sessionId: string)   => ["session-reg",        sessionId] as const,
  sessionAttendance:    (sessionId: string)   => ["session-attendance",  sessionId] as const,
  sessionAnalytics:     (sessionId: string)   => ["session-analytics",   sessionId] as const,
  mySessionReg:         (sessionId: string)   => ["my-session-reg",      sessionId] as const,

  // ── Campaign Applications (Selective Programs) ──
  _applicationsPrefix:          ["applications"] as const,
  myApplications:               ["applications", "mine"] as const,
  myApplicationForCampaign:     (campaignId: string) => ["applications", "mine", campaignId] as const,
  campaignApplications:         (campaignId: string) => ["applications", "campaign", campaignId] as const,
  campaignAccess:               (campaignId: string) => ["campaign-access", campaignId] as const,

  // ── Program-Specific (Selective Workspace) ──
  programLeaderboard: (campaignId: string) => ["program-leaderboard", campaignId] as const,
  programSessions:    (campaignId: string) => ["program-sessions", campaignId] as const,
} as const;

