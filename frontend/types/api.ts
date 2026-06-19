/**
 * types/api.ts
 *
 * Shared types for the entire frontend.
 * Single source of truth for all API response shapes.
 * Maps 1:1 with backend Postgres RPC return types.
 */

// ─── Auth ───────────────────────────────────────────────────────

export interface AuthUser {
  id: string;
  full_name: string;
  email: string;
  role: "ADMIN" | "STUDENT";
  avatar_url: string | null;
  verification_status: string;
  cached_points: number;           // spendable points (can decrease on redemption)
  cached_xp: number;               // XP for rank progression (never decreases)
  level: number;                   // 1–5 legacy field (mapped from rank name)
  streak_days: number;
  notification_preferences?: Record<string, boolean> | null;
  verification_doc_url?: string | null;
  is_active?: boolean;
  created_at?: string;
  college?: { id: string; name: string } | null;
}

// ─── Leaderboard ────────────────────────────────────────────────

export interface LeaderboardEntry {
  rank: number;
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  college_name: string | null;
  cached_points: number;           // net spendable balance
  cached_xp: number;               // XP used for ranking
  rank_name: string;               // Pioneer | Advocate | Vanguard | Elite | Visionary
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

// ─── User Stats / Rank / Level ──────────────────────────────────

export interface UserRank {
  rank: number;
  total_users: number;
  percentile: number;
  cached_points: number;
  cached_xp: number;
}

export interface UserLevel {
  // New XP-based rank fields
  rank_name: string;               // Pioneer | Advocate | Vanguard | Elite | Visionary
  current_xp: number;             // total XP earned from task completions
  rank_min_xp: number;            // XP needed to enter current rank
  next_rank_name: string | null;  // null if at max rank (Visionary)
  next_rank_xp: number | null;    // XP threshold for next rank
  xp_to_next: number;             // XP remaining to reach next rank
  progress_pct: number;           // 0–100 progress within current rank
  is_max_rank: boolean;
  // Legacy fields (kept for backward compat with existing components)
  level: number;                   // 1–5 mapped from rank name
  current_points: number;
  level_min_points: number;
  next_level_points: number | null;
  points_to_next: number;
  is_max_level: boolean;
}

export interface UserStats {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  cached_points: number;           // spendable points (net balance)
  cached_xp: number;               // XP for rank progression (never decreases)
  streak_days: number;
  rank: UserRank;
  level: UserLevel;                // contains both XP rank fields and legacy level fields
  badge_count: number;
  tasks_enrolled: number;
  tasks_completed: number;
  pending_submissions: number;
}

// ─── Notifications ──────────────────────────────────────────────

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

// ─── Admin ──────────────────────────────────────────────────────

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

// ─── Domain Entities ────────────────────────────────────────────

export interface Campaign {
  id: string;
  title: string;           // DB column is `title`, not `name`
  description: string | null;
  brand_name: string | null;
  status: "DRAFT" | "ACTIVE" | "ENDED";  // actual enum values
  start_date: string | null;
  end_date: string | null;
  image_url: string | null;  // banner image stored in campaign-images bucket
  skills?: string[];
  bonus_points?: number;
  bonus_xp?: number;
  is_featured?: boolean;     // admin-selected featured campaigns shown in the carousel
  created_by: string;
  created_at: string;
  // Selective Ambassador Program fields (nullable on OPEN campaigns)
  campaign_type?: "OPEN" | "SELECTIVE";       // defaults to OPEN
  eligibility_criteria?: string | null;        // free-text eligibility rules
  max_participants?: number | null;            // cap for SELECTIVE programs
  application_deadline?: string | null;        // TIMESTAMPTZ — last date to apply
}

// ─── Campaign Application ────────────────────────────────────────

export type ApplicationStatus = "PENDING" | "SELECTED" | "REJECTED";

export interface CampaignApplication {
  id: string;
  campaign_id: string;
  user_id: string;
  // Social / portfolio
  instagram_profile: string | null;
  instagram_followers: number | null;
  linkedin_profile: string | null;
  linkedin_followers: number | null;
  portfolio_url: string | null;
  resume_url: string | null;
  motivation: string;
  previous_experience: string | null;
  // Review state
  status: ApplicationStatus;
  applied_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  // Joined fields (from RPCs)
  campaign_title?: string;
  campaign_type?: string;
  campaign_image_url?: string | null;
  campaign_status?: string;
  // Admin view — joined user fields
  full_name?: string;
  email?: string;
  avatar_url?: string | null;
}

export interface Task {
  id: string;
  campaign_id: string;
  title: string;
  description: string | null;
  points_reward: number;
  xp_reward: number;                         // XP for rank (always >= points_reward)
  submission_type: "FILE" | "URL" | "FORM";  // uppercase enum, matches DB
  max_capacity: number | null;
  deadline: string | null;                   // TIMESTAMPTZ
  status: "DRAFT" | "ACTIVE" | "CLOSED";    // actual enum values
  image_url: string | null;                  // optional thumbnail stored in campaign-images bucket
  image_urls: string[];                      // array of URLs for slideshow (empty [] = no images)
  created_by: string;
  created_at: string;
  // Quick Task fields
  is_quick_task?: boolean;
  duration_minutes?: number | null;          // chosen time window in minutes
  quick_expires_at?: string | null;          // TIMESTAMPTZ — when the task expires
  // Joined fields
  campaign?: Pick<Campaign, "id" | "title">; // joined `campaign:campaign_id(id,title)`
  enrollment_count?: number;                 // from count subquery
}

/** Shape returned by get_quick_tasks() and get_admin_quick_tasks() RPCs */
export interface QuickTask {
  id: string;
  title: string;
  description: string | null;
  points_reward: number;
  xp_reward: number;
  submission_type: "FILE" | "URL" | "FORM";
  max_capacity: number | null;
  deadline: string | null;
  quick_expires_at: string;         // TIMESTAMPTZ — always set for quick tasks
  duration_minutes: number;         // minutes the task runs for
  status: "ACTIVE" | "CLOSED" | "DRAFT";
  is_quick_task: true;
  image_url: string | null;
  created_at: string;
  // Runtime-computed by RPC
  enrollment_count: number;
  seconds_remaining: number;        // 0 when expired
  is_enrolled?: boolean;            // student: whether caller is enrolled
  has_submitted?: boolean;          // student: whether caller has already submitted (quick tasks only)
  is_expired?: boolean;             // admin: quick alias for quick_expires_at <= now()
  submission_count?: number;        // admin only
}

export interface Enrollment {
  id: string;
  user_id: string;
  task_id: string;
  status: "ENROLLED" | "COMPLETED" | "DROPPED";  // actual enum values
  enrolled_at: string;
  completed_at: string | null;
  task?: Task;
}

export interface Submission {
  id: string;
  enrollment_id: string;
  file_url: string | null;
  link_url: string | null;
  form_data: Record<string, unknown> | null;
  notes: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  submitted_at: string;
  reviewed_at: string | null;
  review_notes: string | null;
  reviewed_by: string | null;
  enrollment?: Enrollment & {
    user?: { id: string; full_name: string; email: string; avatar_url: string | null };
    task?: Task & { campaign?: Pick<Campaign, 'id' | 'title'> };
  };
}

export interface Reward {
  id: string;
  name: string;
  description: string | null;
  cost_points: number;       // actual DB column (migration: cost_points)
  stock: number;
  icon: string | null;
  category: string | null;
  fulfillment_type: 'COUPON' | 'MANUAL'; // COUPON = instant code; MANUAL = admin ships
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

// Represents a single coupon code stored in reward_coupon table
export interface RewardCoupon {
  id: string;
  reward_id: string;
  code: string;
  is_used: boolean;
  used_by: string | null;
  used_at: string | null;
  expires_at: string | null;  // DATE string e.g. '2026-12-31'
  created_at: string;
}

export interface CouponStats {
  total: number;
  used: number;
  expired: number;   // unused codes whose expires_at < today
  available: number; // total - used - expired
}

export interface Redemption {
  id: string;
  user_id: string;
  reward_id: string;
  points_spent: number;
  status: "PENDING" | "FULFILLED" | "CANCELLED";
  redeemed_at: string;
  fulfilled_at: string | null;
  coupon_code: string | null;       // set by student_redeem_reward for COUPON rewards
  coupon_expires_at: string | null; // expiry date of the coupon code (DATE string)
  rejection_reason: string | null;  // set by process_redemption on REJECT
  expected_delivery: string | null; // DATE — set by admin on APPROVE (MANUAL)
  admin_notes: string | null;
  processed_by: string | null;
}

export interface RedemptionRequest {
  id: string;
  user_id: string;
  reward_id: string;
  points_spent: number;
  status: "PENDING" | "FULFILLED" | "CANCELLED";
  redeemed_at: string;
  fulfilled_at: string | null;
  coupon_code: string | null;
  coupon_expires_at: string | null; // expiry date snapshot
  rejection_reason: string | null;
  expected_delivery: string | null;
  admin_notes: string | null;
  processed_by: string | null;
  user: {
    id: string;
    full_name: string;
    email: string;
    avatar_url: string | null;
  };
  reward: {
    id: string;
    name: string;
    icon: string | null;
    category: string | null;
    fulfillment_type: 'COUPON' | 'MANUAL';
  };
}

export interface ProcessRedemptionResult {
  success: boolean;
  action: "APPROVE" | "REJECT";
  redemption_id: string;
  refunded_points: number;
  fulfillment_type: 'COUPON' | 'MANUAL';
}

export interface Badge {
  id: string;
  name: string;
  description: string | null;
  icon_url: string | null;
  criteria_type: string;
  criteria_value: number;
}

export interface UserBadge {
  id: string;
  badge_id: string;
  earned_at: string;
  badge?: Badge;
}

// ─── Edge Function Responses ────────────────────────────────────

export interface EnrollResult {
  enrollment_id: string;
  message: string;
}

export interface SubmitResult {
  submission_id: string;
  submitted_at: string;
  message: string;
}

export interface ReviewResult {
  message: string;
  points_awarded: number;
}

export interface RedeemResult {
  redemption_id: string;
  points_spent: number;
  remaining_points: number;
  fulfillment_type: 'COUPON' | 'MANUAL';
  coupon_code: string | null;        // non-null when fulfillment_type = 'COUPON'
  coupon_expires_at: string | null;  // DATE string — expiry of the assigned code
  message: string;
}

export interface CheckinResult {
  points_earned: number;
  streak_days: number;
  total_points: number;
  message: string;
}

export interface SpinResult {
  prize_label:        string;
  points_won:         number;
  xp_won:             number;
  slot_index:         number;
  free_spin:          boolean;
  message:            string;
  slot_type:          string;
  redemption_id?:     string | null;
  coupon_code?:       string | null;
  coupon_expires_at?: string | null;  // DATE string e.g. '2026-12-31'
  fulfillment_type?:  string | null;
}

export type WheelSlotType = 'BETTER_LUCK' | 'SPIN_AGAIN' | 'XP_BONUS' | 'POINTS_BONUS' | 'VOUCHER';

export interface WheelSlot {
  slot:           number;          // 0-5 (position on wheel)
  type:           WheelSlotType;
  label:          string;          // shown on wheel segment
  icon:           string;          // emoji
  color:          string;          // hex color for the segment
  probability:    number;          // 1-100, all 6 must sum to 100
  // type-specific
  xp_amount?:     number;          // XP_BONUS
  points_amount?: number;          // POINTS_BONUS
  reward_id?:     string;          // VOUCHER
  reward_name?:   string;          // VOUCHER (joined from reward table client-side)
  wheel_stock?:   number;          // VOUCHER — total units reserved
  used_stock?:    number;          // VOUCHER — units given out so far
}

export interface WheelConfig {
  id:         string;
  slots:      WheelSlot[];         // always exactly 6
  created_at: string;
}

export interface SpinWheelRecord {
  id: string;
  spin_date: string;           // DATE string e.g. '2026-04-08'
  spun_at: string;             // TIMESTAMPTZ ISO string
  prize_label: string | null;
  points_won: number;
  xp_won: number;
  option_index: number | null; // 0-based slot index (was 1-based in migration 016-018)
  free_spin: boolean;          // true = student can spin again immediately
}

// ─── Error ──────────────────────────────────────────────────────

export interface AppError {
  message: string;
  code?: string;
  status?: number;
}

// ─── Community Category & Channel ───────────────────────────────

export interface CommunityCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string;
  color: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  // Client-side: channels nested in
  channels?: CommunityChannel[];
}

export interface CommunityChannel {
  id: string;
  category_id: string;
  title: string;
  description: string | null;
  slug: string;
  icon: string;
  status: 'active' | 'archived';
  post_permission: 'all' | 'admin_only' | 'enrolled_only';
  campaign_id: string | null;
  is_pinned: boolean;
  sort_order: number;
  created_by: string;
  created_at: string;
  updated_at: string;
  // Joined (optional)
  category?: Pick<CommunityCategory, 'id' | 'name' | 'slug' | 'icon' | 'color'>;
}

// ─── Follow & Connection ──────────────────────────────────────────

export type FollowRequestStatus = 'pending' | 'accepted' | 'rejected';

export interface FollowRequest {
  id: string;
  sender_id: string;
  receiver_id: string;
  status: FollowRequestStatus;
  created_at: string;
  updated_at: string;
  // Joined (optional)
  sender?: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  };
  receiver?: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  };
}

export interface UserConnection {
  id: string;
  user_id: string;
  connected_user_id: string;
  created_at: string;
  // Joined (optional)
  connected_user?: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  };
}

export interface FollowStats {
  user_id: string;
  followers: number;
  following: number;
}

export interface FollowUser {
  id: string;
  full_name: string;
  avatar_url: string | null;
  college_id: string | null;
}

// ─── Community Feed ──────────────────────────────────────────────

export interface CommunityPost {
  id: string;
  user_id: string;
  content: string;
  media_url: string | null;
  tag: string | null;
  likes_count: number;
  comments_count?: number;      // derived from view or client-side
  views_count?: number;         // from posts_with_metrics view
  trending_score?: number;      // from posts_with_metrics view
  channel_id: string | null;    // which channel this post belongs to
  created_at: string;
  updated_at: string;
  // Joined
  user?: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  };
  channel?: Pick<CommunityChannel, 'id' | 'title' | 'slug' | 'icon'>;
  // Client-side
  liked_by_me?: boolean;
}

// ─── Community Comments ───────────────────────────────────────────

export interface PostComment {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  parent_comment_id: string | null;   // null = top-level, set = reply
  created_at: string;
  updated_at: string;
  // Joined
  user?: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  };
  // Client-side: nested replies
  replies?: PostComment[];
}

// ─── Live Sessions ────────────────────────────────────────────────

export type SessionStatus     = 'UPCOMING' | 'LIVE' | 'COMPLETED' | 'CANCELLED';
export type SessionVisibility = 'PUBLIC' | 'CAMPAIGN_ONLY' | 'PROGRAM_ONLY';
export type AttendanceStatus  = 'ATTENDED' | 'PARTIAL' | 'ABSENT';

export interface Session {
  id: string;
  campaign_id: string;
  title: string;
  description: string | null;
  category: string | null;
  banner_url: string | null;
  meeting_link: string | null;
  start_time: string;        // TIMESTAMPTZ ISO string
  end_time: string;          // TIMESTAMPTZ ISO string
  status: SessionStatus;
  visibility: SessionVisibility;
  created_by: string;
  created_at: string;
  // Joined (optional)
  campaign?: Pick<Campaign, 'id' | 'title'>;
  registration_count?: number;   // from count subquery
}

export interface SessionRegistration {
  id: string;
  session_id: string;
  user_id: string;
  registered_at: string;
  status: string;             // 'REGISTERED' | 'CANCELLED'
  // Joined
  user?: {
    id: string;
    full_name: string;
    email: string;
    avatar_url: string | null;
  };
  session?: Session;
}

export interface SessionAttendance {
  id: string;
  session_id: string;
  user_id: string;
  joined_at: string | null;
  left_at: string | null;
  duration_minutes: number | null;
  attendance_status: AttendanceStatus | null;
  // Joined
  user?: {
    id: string;
    full_name: string;
    email: string;
    avatar_url: string | null;
  };
}

export interface SessionAnalytics {
  session_id: string;
  title: string;
  total_registrations: number;
  total_attendees: number;
  attendance_percentage: number;
  avg_duration_minutes: number | null;
}
