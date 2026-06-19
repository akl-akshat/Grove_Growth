/**
 * lib/api/queries.ts
 *
 * Direct Supabase table queries for CRUD operations.
 * FIX #3: All errors normalized.
 * FIX #9: Types from @/types/api.
 */

import { supabase } from "../supabase";
import { normalizeError } from "../errors";
import type {
  Campaign,
  Task,
  Enrollment,
  Submission,
  Reward,
  UserBadge,
  Redemption,
  RedemptionRequest,
  CouponStats,
  WheelConfig,
  WheelSlot,
  FollowStats,
  FollowRequest,
  FollowUser,
} from "@/types/api";

// ─── Helper ─────────────────────────────────────────────────────

function throwOnError<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) {
    const normalized = normalizeError(result.error);
    throw new Error(normalized.message);
  }
  return result.data as T;
}

// ─── Campaign Queries ───────────────────────────────────────────

export async function getCampaigns(status?: string) {
  let query = supabase
    .from("campaign")
    .select("id, title, description, brand_name, status, start_date, end_date, image_url, is_featured, created_by, created_at, campaign_type, eligibility_criteria, max_participants, application_deadline")
    .order("created_at", { ascending: false });
  if (status) query = query.eq("status", status);
  return throwOnError<Campaign[]>(await query);
}

export async function getCampaignById(id: string) {
  return throwOnError<Campaign>(
    await supabase
      .from("campaign")
      .select("id, title, description, brand_name, status, start_date, end_date, image_url, is_featured, created_by, created_at, campaign_type, eligibility_criteria, max_participants, application_deadline")
      .eq("id", id)
      .single()
  );
}

export async function createCampaign(campaign: Partial<Campaign>) {
  return throwOnError<Campaign>(
    await supabase.from("campaign").insert(campaign).select().single()
  );
}

export async function updateCampaign(id: string, updates: Partial<Campaign>) {
  return throwOnError<Campaign>(
    await supabase.from("campaign").update(updates).eq("id", id).select().single()
  );
}

export async function deleteCampaign(id: string) {
  const { error } = await supabase.from("campaign").delete().eq("id", id);
  if (error) throw new Error(normalizeError(error).message);
}

// ─── Task Queries ───────────────────────────────────────────────

export async function getTasks(filters?: { campaign_id?: string; status?: string }) {
  let query = supabase
    .from("task")
    .select(`
      id, campaign_id, title, description, points_reward, xp_reward,
      submission_type, max_capacity, deadline, status, image_url, image_urls, created_by, created_at,
      campaign:campaign_id(id, title),
      enrollment_count:enrollment(count)
    `)
    .order("created_at", { ascending: false });

  if (filters?.campaign_id) query = query.eq("campaign_id", filters.campaign_id);
  if (filters?.status) query = query.eq("status", filters.status);

  const raw = throwOnError<Record<string, unknown>[]>(await query);
  // Supabase returns enrollment count as [{count: N}] — flatten to a number
  return raw.map((t) => ({
    ...t,
    enrollment_count: Array.isArray(t.enrollment_count)
      ? Number((t.enrollment_count as { count: number }[])[0]?.count ?? 0)
      : 0,
  })) as Task[];
}

export async function getTaskById(id: string) {
  const raw = throwOnError<Record<string, unknown>>(
    await supabase
      .from("task")
      .select(`
        id, campaign_id, title, description, points_reward, xp_reward,
        submission_type, max_capacity, deadline, status, image_url, image_urls, created_by, created_at,
        campaign:campaign_id(id, title),
        enrollment_count:enrollment(count)
      `)
      .eq("id", id)
      .single()
  );
  return {
    ...raw,
    enrollment_count: Array.isArray(raw.enrollment_count)
      ? Number((raw.enrollment_count as { count: number }[])[0]?.count ?? 0)
      : 0,
  } as Task;
}

export async function createTask(task: Partial<Task>) {
  return throwOnError<Task>(
    await supabase.from("task").insert(task).select().single()
  );
}

export async function updateTask(id: string, updates: Partial<Task>) {
  return throwOnError<Task>(
    await supabase.from("task").update(updates).eq("id", id).select().single()
  );
}

export async function deleteTask(id: string) {
  const { error } = await supabase.from("task").delete().eq("id", id);
  if (error) throw new Error(normalizeError(error).message);
}

// ─── Quick Task Queries ─────────────────────────────────────────

import type { QuickTask } from "@/types/api";

/** Student: get all currently active (non-expired) quick tasks */
export async function getQuickTasks(): Promise<QuickTask[]> {
  const { data, error } = await supabase.rpc("get_quick_tasks");
  if (error) throw new Error(normalizeError(error).message);
  return (data as unknown as QuickTask[]) ?? [];
}

/** Admin: get all quick tasks (active + expired + closed) */
export async function getAdminQuickTasks(): Promise<QuickTask[]> {
  const { data, error } = await supabase.rpc("get_admin_quick_tasks");
  if (error) throw new Error(normalizeError(error).message);
  return (data as unknown as QuickTask[]) ?? [];
}

export interface CreateQuickTaskInput {
  title:            string;
  description?:     string;
  points_reward:    number;
  xp_reward:        number;
  submission_type:  "FILE" | "URL" | "FORM";
  duration_minutes: number;      // 15 | 30 | 60 | 120 | 240 etc.
  max_capacity?:    number | null;
}

/** Admin: create a new quick task (activates immediately + notifies all students) */
export async function createQuickTask(input: CreateQuickTaskInput): Promise<{
  task_id: string; expires_at: string; duration_minutes: number;
  points_reward: number; xp_reward: number;
}> {
  const { data, error } = await supabase.rpc("create_quick_task", {
    p_title:            input.title,
    p_description:      input.description ?? null,
    p_points_reward:    input.points_reward,
    p_xp_reward:        input.xp_reward,
    p_submission_type:  input.submission_type,
    p_duration_minutes: input.duration_minutes,
    p_max_capacity:     input.max_capacity ?? null,
  });
  if (error) throw new Error(normalizeError(error).message);
  return data as { task_id: string; expires_at: string; duration_minutes: number;
    points_reward: number; xp_reward: number; };
}

/** Admin/cron: close all quick tasks whose quick_expires_at has passed */
export async function expireQuickTasks(): Promise<{ closed: number }> {
  const { data, error } = await supabase.rpc("expire_quick_tasks");
  if (error) throw new Error(normalizeError(error).message);
  return data as { closed: number };
}



export async function getMyEnrollments(): Promise<Enrollment[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const { data, error } = await supabase
    .from("enrollment")
    .select(`
      id, user_id, task_id, status, enrolled_at, completed_at,
      task:task_id(
        id, title, description, points_reward, xp_reward, submission_type,
        max_capacity, deadline, status, created_by, created_at,
        campaign:campaign_id(id, title)
      )
    `)
    .eq("user_id", user.id)
    .order("enrolled_at", { ascending: false });

  if (error) throw new Error(normalizeError(error).message);
  return (data ?? []) as unknown as Enrollment[];
}

export async function getEnrollmentForTask(taskId: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("enrollment")
    .select("*")
    .eq("user_id", user.id)
    .eq("task_id", taskId)
    .maybeSingle();
  if (error) throw new Error(normalizeError(error).message);
  return data as Enrollment | null;
}

// ─── Submission Queries ─────────────────────────────────────────

export async function getPendingSubmissions() {
  const { data, error } = await supabase
    .from("submission")
    .select(`
      id, enrollment_id, file_url, link_url, form_data, notes,
      status, submitted_at, reviewed_at, review_notes, reviewed_by,
      enrollment:enrollment_id(
        id, user_id, task_id, status,
        user:user_id(id, full_name, email, avatar_url),
        task:task_id(id, title, points_reward, xp_reward, submission_type, campaign:campaign_id(id, title))
      )
    `)
    .eq("status", "PENDING")
    .order("submitted_at", { ascending: true });

  if (error) throw new Error(normalizeError(error).message);
  return (data ?? []) as unknown as Submission[];
}

export async function getSubmissionById(id: string) {
  const { data, error } = await supabase
    .from("submission")
    .select(`
      id, enrollment_id, file_url, link_url, form_data, notes,
      status, submitted_at, reviewed_at, review_notes, reviewed_by,
      enrollment:enrollment_id(
        id, user_id, task_id, status,
        user:user_id(id, full_name, email, avatar_url),
        task:task_id(id, title, points_reward, xp_reward, submission_type, description, campaign:campaign_id(id, title))
      )
    `)
    .eq("id", id)
    .single();

  if (error) throw new Error(normalizeError(error).message);
  return data as unknown as Submission;
}

export async function getSubmissionForEnrollment(enrollmentId: string) {
  const { data, error } = await supabase
    .from("submission")
    .select("*")
    .eq("enrollment_id", enrollmentId)
    .order("submitted_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(normalizeError(error).message);
  return data as Submission | null;
}

// ─── Reward Queries ─────────────────────────────────────────

export async function getRewards() {
  return throwOnError<Reward[]>(
    await supabase
      .from("reward")
      .select("id, name, description, cost_points, stock, icon, category, fulfillment_type, is_active, created_at, updated_at")
      .eq("is_active", true)
      .order("cost_points", { ascending: true })
  );
}

// Fetch the current user's own redemptions (for duplicate-request guard)
export async function getMyRedemptions(): Promise<Redemption[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const { data, error } = await supabase
    .from("redemption")
    .select("id, user_id, reward_id, points_spent, status, redeemed_at, fulfilled_at, coupon_code, coupon_expires_at, rejection_reason, expected_delivery, admin_notes, processed_by")
    .eq("user_id", user.id)
    .order("redeemed_at", { ascending: false });

  if (error) throw new Error(normalizeError(error).message);
  return (data ?? []) as Redemption[];
}

// Fetch all PENDING redemptions with user + reward details (admin only)
export async function getPendingRedemptions(): Promise<RedemptionRequest[]> {
  const { data, error } = await supabase
    .from("redemption")
    .select(`
      id, user_id, reward_id, points_spent, status, redeemed_at, fulfilled_at,
      coupon_code, coupon_expires_at, rejection_reason, expected_delivery, admin_notes, processed_by,
      user:user_id(id, full_name, email, avatar_url),
      reward:reward_id(id, name, icon, category, fulfillment_type)
    `)
    .eq("status", "PENDING")
    .order("redeemed_at", { ascending: true });

  if (error) throw new Error(normalizeError(error).message);
  return (data ?? []) as unknown as RedemptionRequest[];
}

export async function getAllRedemptions(): Promise<RedemptionRequest[]> {
  const { data, error } = await supabase
    .from("redemption")
    .select(`
      id, user_id, reward_id, points_spent, status, redeemed_at, fulfilled_at,
      coupon_code, coupon_expires_at, rejection_reason, expected_delivery, admin_notes, processed_by,
      user:user_id(id, full_name, email, avatar_url),
      reward:reward_id(id, name, icon, category, fulfillment_type)
    `)
    .order("redeemed_at", { ascending: false });

  if (error) throw new Error(normalizeError(error).message);
  return (data ?? []) as unknown as RedemptionRequest[];
}

// Admin: fetch ALL rewards (including inactive) for management page
export async function getAllRewards(): Promise<Reward[]> {
  return throwOnError<Reward[]>(
    await supabase
      .from("reward")
      .select("id, name, description, cost_points, stock, icon, category, fulfillment_type, is_active, created_at, updated_at")
      .order("created_at", { ascending: false })
  );
}

export interface CreateRewardInput {
  name: string;
  description: string;
  cost_points: number;
  stock: number;
  is_active: boolean;
  icon?: string;
  category?: string;
  fulfillment_type?: 'COUPON' | 'MANUAL';
  // Coupon codes to upload immediately on creation (COUPON type only)
  initial_coupon_codes?: string[];
  // Expiry date for the initial batch of coupon codes (required for COUPON type)
  coupon_expiry_date?: string;  // DATE string 'YYYY-MM-DD'
}

export async function createReward(input: CreateRewardInput): Promise<Reward> {
  // Frontend duplicate-name check (best-effort; DB has no unique constraint)
  const { data: existing } = await supabase
    .from("reward")
    .select("id")
    .ilike("name", input.name.trim())
    .limit(1);
  if (existing && existing.length > 0) {
    throw new Error(`A reward named "${input.name.trim()}" already exists.`);
  }

  // For COUPON rewards, stock is managed via coupon upload. Start at 0.
  const stockValue = input.fulfillment_type === 'COUPON' ? 0 : input.stock;

  const reward = throwOnError<Reward>(
    await supabase
      .from("reward")
      .insert({
        name:             input.name.trim(),
        description:      input.description.trim(),
        cost_points:      input.cost_points,
        stock:            stockValue,
        is_active:        input.is_active,
        icon:             input.icon?.trim() || null,
        category:         input.category?.trim() || null,
        fulfillment_type: input.fulfillment_type ?? 'MANUAL',
      })
      .select()
      .single()
  );

  // Upload initial coupon codes with their expiry date
  if (input.fulfillment_type === 'COUPON' && input.initial_coupon_codes && input.initial_coupon_codes.length > 0) {
    if (!input.coupon_expiry_date) {
      throw new Error('Expiry date is required for coupon codes. Please provide coupon_expiry_date.');
    }
    const { error: couponError } = await supabase.rpc('admin_upload_coupons', {
      p_reward_id:  reward.id,
      p_codes:      input.initial_coupon_codes,
      p_expires_at: input.coupon_expiry_date,
    });
    if (couponError) {
      // Non-fatal: reward was created, coupon upload failed — surface warning
      console.warn('Coupon upload partial failure:', couponError.message);
    }
  }

  return reward;
}

export async function updateReward(
  id: string,
  updates: Partial<CreateRewardInput>
): Promise<Reward> {
  const { initial_coupon_codes, ...dbUpdates } = updates;
  return throwOnError<Reward>(
    await supabase
      .from("reward")
      .update({ ...dbUpdates, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single()
  );
}

// Admin: upload coupon codes for a COUPON-type reward (expiry required)
export async function adminUploadCoupons(
  rewardId: string,
  codes: string[],
  expiresAt: string   // DATE string 'YYYY-MM-DD'
): Promise<{ inserted: number; skipped_duplicates: number; expires_at: string }> {
  const { data, error } = await supabase.rpc('admin_upload_coupons', {
    p_reward_id:  rewardId,
    p_codes:      codes,
    p_expires_at: expiresAt,
  });
  if (error) throw new Error(normalizeError(error).message);
  return data as { inserted: number; skipped_duplicates: number; expires_at: string };
}

// Admin: bulk-update expiry for all UNUSED codes of a reward
export async function adminSetAllCouponExpiry(
  rewardId: string,
  expiresAt: string  // DATE string 'YYYY-MM-DD'
): Promise<{ updated: number; expires_at: string }> {
  const { data, error } = await supabase.rpc('admin_set_all_coupon_expiry', {
    p_reward_id:  rewardId,
    p_expires_at: expiresAt,
  });
  if (error) throw new Error(normalizeError(error).message);
  return data as { updated: number; expires_at: string };
}

// Admin: update expiry for a single coupon code (pass null to clear)
export async function adminUpdateCouponExpiry(
  couponId: string,
  expiresAt: string | null  // DATE string 'YYYY-MM-DD', or null to clear
): Promise<{ coupon_id: string; code: string; expires_at: string | null }> {
  const { data, error } = await supabase.rpc('admin_update_coupon_expiry', {
    p_coupon_id:  couponId,
    p_expires_at: expiresAt,
  });
  if (error) throw new Error(normalizeError(error).message);
  return data as { coupon_id: string; code: string; expires_at: string | null };
}

// Admin: get coupon code stats for a reward (total/used/expired/available)
export async function getCouponStats(rewardId: string): Promise<CouponStats> {
  const { data, error } = await supabase.rpc('get_coupon_stats', {
    p_reward_id: rewardId,
  });
  if (error) throw new Error(normalizeError(error).message);
  return data as CouponStats;
}

// Admin: list all coupon codes for a reward (full details)
export async function getRewardCoupons(rewardId: string): Promise<import('@/types/api').RewardCoupon[]> {
  const { data, error } = await supabase
    .from('reward_coupon')
    .select('id, reward_id, code, is_used, used_by, used_at, expires_at, created_at')
    .eq('reward_id', rewardId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(normalizeError(error).message);
  return (data ?? []) as import('@/types/api').RewardCoupon[];
}

export async function deleteReward(id: string): Promise<void> {
  const { error } = await supabase.from("reward").delete().eq("id", id);
  if (error) throw new Error(normalizeError(error).message);
}

// Fetch the current user's spin record for today (cooldown / free-spin state)
export async function getMyLastSpin() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const today = new Date().toISOString().slice(0, 10); // 'YYYY-MM-DD'

  const { data, error } = await supabase
    .from("spin_wheel_record")
    .select("id, spin_date, spun_at, prize_label, points_won, xp_won, option_index, free_spin")
    .eq("user_id", user.id)
    .eq("spin_date", today)
    .maybeSingle();

  if (error) throw new Error(normalizeError(error).message);
  return data as import("@/types/api").SpinWheelRecord | null;
}

// ─── Badge Queries ──────────────────────────────────────────────

export async function getMyBadges() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  return throwOnError<UserBadge[]>(
    await supabase
      .from("user_badge")
      .select("*, badge:badge_id(*)")
      .eq("user_id", user.id)
      .order("earned_at", { ascending: false })
  );
}

// ─── User Queries (Admin) ───────────────────────────────────────

export async function getUsers(filters?: { role?: string; verification_status?: string }) {
  let query = supabase
    .from("users")
    .select("id, full_name, email, avatar_url, role, verification_status, verification_doc_url, cached_points, cached_xp, level, is_active, created_at, college:college_id(id, name)")
    .order("created_at", { ascending: false });

  if (filters?.role) query = query.eq("role", filters.role);
  if (filters?.verification_status) query = query.eq("verification_status", filters.verification_status);

  const raw = throwOnError(await query) as any[];
  
  return raw.map(u => ({
    ...u,
    college: Array.isArray(u.college) ? u.college[0] : u.college
  }));
}

export async function updateUserVerification(userId: string, status: "VERIFIED" | "REJECTED") {
  const { data, error } = await supabase
    .from("users")
    .update({ verification_status: status })
    .eq("id", userId)
    .select()
    .single();
  if (error) throw new Error(normalizeError(error).message);

  if (status === "REJECTED") {
    // Notify the student that their document was rejected
    await supabase.from("notification").insert({
      user_id: userId,
      type: "SYSTEM",
      title: "Verification Rejected",
      message: "There was an issue with your identity verification. Please review and re-upload your valid College ID.",
      reference_type: "user",
    });
  }

  return data;
}

// ─── Storage / Verifications ────────────────────────────────────

export async function uploadVerificationDoc(userId: string, file: File) {
  // Use upsert to replace any older rejected document
  const filePath = `${userId}/${file.name}`;
  const { data, error } = await supabase.storage
    .from("verification-docs")
    .upload(filePath, file, { cacheControl: "3600", upsert: true });

  if (error) throw new Error(normalizeError(error).message);

  // Once uploaded, reset the user's status back to PENDING so Admin can re-review
  const { error: updateError } = await supabase
    .from("users")
    .update({ 
      verification_status: "PENDING", 
      verification_doc_url: data.path 
    })
    .eq("id", userId);

  if (updateError) throw new Error(normalizeError(updateError).message);
  
  return data.path;
}

// ─── Storage ────────────────────────────────────────────────────

export async function uploadSubmissionFile(
  userId: string,
  enrollmentId: string,
  file: File
) {
  const filePath = `${userId}/${enrollmentId}/${file.name}`;
  const { data, error } = await supabase.storage
    .from("submissions")
    .upload(filePath, file, { cacheControl: "3600", upsert: false });
  if (error) throw new Error(normalizeError(error).message);
  return data.path;
}

// ─── Community Posts ─────────────────────────────────────────────

import type { CommunityPost, CommunityCategory, CommunityChannel, FollowRequest, UserConnection, FollowStats } from "@/types/api";

export type CommunityPostSort = "latest" | "trending";

export async function getCommunityPosts(
  options: { limit?: number; channelId?: string | null; sort?: CommunityPostSort } = {}
): Promise<CommunityPost[]> {
  const { limit = 30, channelId, sort = "latest" } = options;
  const { data: { user } } = await supabase.auth.getUser();
  const currentUserId = user?.id ?? null;

  // Use posts_with_metrics view for trending_score + counts
  let query = supabase
    .from("posts_with_metrics")
    .select(`
      id, user_id, content, media_url, tag, likes_count, comments_count,
      views_count, trending_score, channel_id, created_at, updated_at,
      user:user_id(id, full_name, avatar_url),
      channel:channel_id(id, title, slug, icon)
    `)
    .limit(limit);

  // Channel filter
  if (channelId) {
    query = query.eq("channel_id", channelId);
  }

  // Sort order
  if (sort === "trending") {
    query = query.order("trending_score", { ascending: false });
  } else {
    query = query.order("created_at", { ascending: false });
  }

  const { data: posts, error } = await query;
  if (error) throw new Error(normalizeError(error).message);

  // Fetch which posts the current user has liked
  let likedPostIds = new Set<string>();
  if (currentUserId && posts && posts.length > 0) {
    const { data: likes } = await supabase
      .from("post_like")
      .select("post_id")
      .eq("user_id", currentUserId)
      .in("post_id", posts.map((p: Record<string, unknown>) => p.id as string));
    if (likes) likedPostIds = new Set(likes.map((l: { post_id: string }) => l.post_id));
  }

  return (posts ?? []).map((p: Record<string, unknown>) => ({
    ...p,
    user:    Array.isArray(p.user)    ? (p.user as unknown[])[0]    : p.user,
    channel: Array.isArray(p.channel) ? (p.channel as unknown[])[0] : p.channel,
    liked_by_me: likedPostIds.has(p.id as string),
  })) as CommunityPost[];
}

export async function createPost(params: {
  content: string;
  media_url?: string;
  tag?: string;
  channel_id?: string;
}): Promise<CommunityPost> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not logged in");

  const { data, error } = await supabase
    .from("post")
    .insert({
      user_id: user.id,
      content: params.content,
      media_url: params.media_url ?? null,
      tag: params.tag ?? null,
      channel_id: params.channel_id ?? null,
    })
    .select(`id, user_id, content, media_url, tag, likes_count, created_at, updated_at,
      user:user_id(id, full_name, avatar_url)`)
    .single();

  if (error) throw new Error(normalizeError(error).message);
  return { ...data, user: Array.isArray(data.user) ? data.user[0] : data.user } as CommunityPost;
}

export async function togglePostLike(postId: string): Promise<{ liked: boolean; likes_count: number }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not logged in");

  const { data, error } = await supabase.rpc("toggle_post_like", {
    p_post_id: postId,
    p_user_id: user.id,
  });

  if (error) throw new Error(normalizeError(error).message);

  return {
    liked:       data.liked       as boolean,
    likes_count: data.likes_count as number,
  };
}

export async function uploadPostMedia(userId: string, file: File): Promise<string> {
  const ext = file.name.split(".").pop() ?? "bin";
  const filePath = `${userId}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from("community-posts")
    .upload(filePath, file, { cacheControl: "3600", upsert: false });
  if (error) throw new Error(normalizeError(error).message);

  const { data: urlData } = supabase.storage.from("community-posts").getPublicUrl(filePath);
  return urlData.publicUrl;
}

// ─── Comment Queries ─────────────────────────────────────────────

import type { PostComment } from "@/types/api";

export async function getComments(postId: string): Promise<PostComment[]> {
  const { data, error } = await supabase
    .from("comment")
    .select("id, post_id, user_id, content, parent_comment_id, created_at, updated_at, user:user_id(id, full_name, avatar_url)")
    .eq("post_id", postId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(normalizeError(error).message);

  const flat = (data ?? []).map((c) => ({
    ...c,
    user: Array.isArray(c.user) ? c.user[0] : c.user,
    replies: [] as PostComment[],
  })) as PostComment[];

  // Build nested tree: top-level comments contain their replies
  const map = new Map<string, PostComment>(flat.map((c) => [c.id, c]));
  const roots: PostComment[] = [];
  for (const c of flat) {
    if (c.parent_comment_id && map.has(c.parent_comment_id)) {
      map.get(c.parent_comment_id)!.replies!.push(c);
    } else {
      roots.push(c);
    }
  }
  return roots;
}

export async function createComment(
  postId: string,
  content: string,
  parentCommentId?: string | null
): Promise<PostComment> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not logged in");

  const { data, error } = await supabase
    .from("comment")
    .insert({
      post_id: postId,
      user_id: user.id,
      content,
      parent_comment_id: parentCommentId ?? null,
    })
    .select("id, post_id, user_id, content, parent_comment_id, created_at, updated_at, user:user_id(id, full_name, avatar_url)")
    .single();
  if (error) throw new Error(normalizeError(error).message);
  return {
    ...data,
    user: Array.isArray(data.user) ? data.user[0] : data.user,
    replies: [],
  } as PostComment;
}

// ─── XP History (for Progression Chart) ─────────────────────────

export interface XPHistoryPoint {
  id: string;
  amount: number;
  type: string;
  description: string | null;
  created_at: string;
}

export async function getXPHistory(): Promise<XPHistoryPoint[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const { data, error } = await supabase
    .from("points_transaction")
    .select("id, amount, type, description, created_at")
    .eq("user_id", user.id)
    .gt("amount", 0) // only XP-earning events (positive transactions)
    .order("created_at", { ascending: true });

  if (error) throw new Error(normalizeError(error).message);
  return (data ?? []) as XPHistoryPoint[];
}

// ─── Skills System (Dynamic) ────────────────────────────────────────────────

export async function getSkills(): Promise<string[]> {
  const { data, error } = await supabase.from("skill").select("name").order("created_at", { ascending: true });
  if (error) throw new Error(normalizeError(error).message);
  return data.map(r => r.name);
}

export async function createSkill(name: string): Promise<string> {
  const cleanName = name.trim().toUpperCase().replace(/\s+/g, "_");
  const { error } = await supabase.from("skill").insert({ name: cleanName });
  if (error && !error.message.includes("duplicate key")) {
    throw new Error(normalizeError(error).message);
  }
  return cleanName;
}

// ─── Skills Radar ────────────────────────────────────────────────

export interface SkillScore {
  key: string;
  label: string;
  score: number;
}

const MAX_TASKS_PER_SKILL = 10; // 10 completions = full bar

export async function getSkillsRadar(): Promise<SkillScore[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  // Fetch all known skills and all completed tasks for user
  const [skillsRes, enrollRes] = await Promise.all([
    supabase.from("skill").select("name"),
    supabase.from("enrollment").select("task:task_id(skills)").eq("user_id", user.id).eq("status", "COMPLETED")
  ]);

  const allKnownSkills = (skillsRes.data ?? []).map((row: any) => row.name as string);
  const enrolledData = enrollRes.data ?? [];

  // Count occurrences
  const counts: Record<string, number> = {};
  allKnownSkills.forEach(s => counts[s] = 0);

  enrolledData.forEach((row: any) => {
    const taskSkills: string[] = Array.isArray(row.task?.skills) ? row.task.skills : [];
    taskSkills.forEach((s) => {
      if (s in counts) counts[s]++;
      else counts[s] = 1; // Fallback if skill was deleted but remains on task
    });
  });

  // Sort descending by count
  const sortedPairs = Object.entries(counts).sort((a, b) => b[1] - a[1]);

  const topArray: SkillScore[] = [];
  
  // Pick Top 5
  for (let i = 0; i < 5; i++) {
    if (i < sortedPairs.length) {
      const [key, count] = sortedPairs[i];
      topArray.push({
        key,
        label: key.replace(/_/g, " "),
        score: Math.min(count / MAX_TASKS_PER_SKILL, 1)
      });
    } else {
      // Pad if we have < 5 skills total in the system, to maintain chart shape
      topArray.push({ key: `EMPTY_${i}`, label: "-", score: 0 });
    }
  }

  // Calculate OTHER sum
  let otherCount = 0;
  for (let i = 5; i < sortedPairs.length; i++) {
    otherCount += sortedPairs[i][1];
  }
  
  // Add OTHER as the 6th point
  topArray.push({
    key: "OTHER",
    label: "Other",
    score: Math.min(otherCount / MAX_TASKS_PER_SKILL, 1)
  });

  return topArray;
}

export async function getPostById(postId: string): Promise<CommunityPost> {
  const { data: { user } } = await supabase.auth.getUser();
  const currentUserId = user?.id ?? null;

  // Use posts_with_metrics view to get views_count + trending_score + comments_count
  const { data, error } = await supabase
    .from("posts_with_metrics")
    .select(`
      id, user_id, content, media_url, tag, likes_count, comments_count,
      views_count, trending_score, channel_id, created_at, updated_at,
      user:user_id(id, full_name, avatar_url),
      channel:channel_id(id, title, slug, icon)
    `)
    .eq("id", postId)
    .single();
  if (error) throw new Error(normalizeError(error).message);

  let liked_by_me = false;
  if (currentUserId) {
    const { data: like } = await supabase
      .from("post_like")
      .select("id")
      .eq("post_id", postId)
      .eq("user_id", currentUserId)
      .maybeSingle();
    liked_by_me = !!like;
  }

  return {
    ...data,
    user:    Array.isArray(data.user)    ? (data.user    as unknown[])[0]    : data.user,
    channel: Array.isArray(data.channel) ? (data.channel as unknown[])[0] : data.channel,
    liked_by_me,
  } as CommunityPost;
}

// ─── Direct Messages (Chat) ────────────────────────────────────────────────

export interface DirectMessage {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
}

export async function getDirectMessages(otherUserId: string): Promise<DirectMessage[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const { data, error } = await supabase
    .from("direct_messages")
    .select("*")
    .or(`and(sender_id.eq.${user.id},receiver_id.eq.${otherUserId}),and(sender_id.eq.${otherUserId},receiver_id.eq.${user.id})`)
    .order("created_at", { ascending: true }); // Chronological

  if (error) throw new Error(normalizeError(error).message);
  return (data ?? []) as DirectMessage[];
}

export async function sendDirectMessage(receiverId: string, content: string): Promise<DirectMessage> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const { data, error } = await supabase
    .from("direct_messages")
    .insert({
      sender_id: user.id,
      receiver_id: receiverId,
      content,
    })
    .select()
    .single();

  if (error) throw new Error(normalizeError(error).message);
  return data as DirectMessage;
}

export async function markMessagesRead(otherUserId: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const { error } = await supabase
    .from("direct_messages")
    .update({ is_read: true })
    .match({ receiver_id: user.id, sender_id: otherUserId, is_read: false }); // Only update unread ones sent.

  if (error) throw new Error(normalizeError(error).message);
}

// Get recent chats for the user (unique contacts)
// Since Supabase RPC/Views aren't set up for this yet, we fetch all messages for the current user 
// and group them by contact to generate a list of recent chats.
export async function getRecentChats() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const { data, error } = await supabase
    .from("direct_messages")
    .select(`
      id, sender_id, receiver_id, content, is_read, created_at,
      sender:sender_id(id, full_name, avatar_url),
      receiver:receiver_id(id, full_name, avatar_url)
    `)
    .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
    .order("created_at", { ascending: false });

  if (error) throw new Error(normalizeError(error).message);

  // Group by contact
  const recentChatsMap = new Map<string, any>();
  const messages = data || [];

  for (const msg of messages) {
    const isMeSender = msg.sender_id === user.id;
    const contactId = isMeSender ? msg.receiver_id : msg.sender_id;
    const contactInfo = isMeSender ? (Array.isArray(msg.receiver) ? msg.receiver[0] : msg.receiver) : (Array.isArray(msg.sender) ? msg.sender[0] : msg.sender);

    if (!recentChatsMap.has(contactId)) {
      recentChatsMap.set(contactId, {
        contact: contactInfo,
        last_message: msg,
        unread_count: isMeSender ? 0 : (!msg.is_read ? 1 : 0), 
      });
    } else {
      const existing = recentChatsMap.get(contactId);
      if (!isMeSender && !msg.is_read) {
        existing.unread_count += 1;
      }
    }
  }

  // Map to array and keep sorted by latest message
  return Array.from(recentChatsMap.values()).sort((a, b) => 
    new Date(b.last_message.created_at).getTime() - new Date(a.last_message.created_at).getTime()
  );
}

// ─── Wheel Config Queries ──────────────────────────────────────────

/** Student + Admin: fetch the currently active wheel config */
export async function getWheelConfig(): Promise<WheelConfig | null> {
  const { data, error } = await supabase.rpc("get_wheel_config");
  if (error) throw new Error(normalizeError(error).message);
  if (!data) return null;
  const d = data as { id: string; slots: WheelSlot[]; created_at: string };
  return { id: d.id, slots: d.slots, created_at: d.created_at };
}

/** Admin: save + activate a new 6-slot wheel configuration */
export async function adminSaveWheelConfig(slots: WheelSlot[]): Promise<{ config_id: string; message: string }> {
  const { data, error } = await supabase.rpc("admin_save_wheel_config", {
    p_slots: slots,
  });
  if (error) throw new Error(normalizeError(error).message);
  return data as { config_id: string; message: string };
}

// ─── Public Profile Queries (parameterized by userId) ─────────────────────────

/** Fetch XP history for any given user (used on public profile pages) */
export async function getPublicXPHistory(userId: string): Promise<XPHistoryPoint[]> {
  const { data, error } = await supabase
    .from("points_transaction")
    .select("id, amount, type, description, created_at")
    .eq("user_id", userId)
    .gt("amount", 0)
    .order("created_at", { ascending: true });

  if (error) throw new Error(normalizeError(error).message);
  return (data ?? []) as XPHistoryPoint[];
}

/** Fetch skills radar for any given user (used on public profile pages) */
export async function getPublicSkillsRadar(userId: string): Promise<SkillScore[]> {
  const [skillsRes, enrollRes] = await Promise.all([
    supabase.from("skill").select("name"),
    supabase.from("enrollment").select("task:task_id(skills)").eq("user_id", userId).eq("status", "COMPLETED"),
  ]);

  const allKnownSkills = (skillsRes.data ?? []).map((row: any) => row.name as string);
  const enrolledData = enrollRes.data ?? [];

  const counts: Record<string, number> = {};
  allKnownSkills.forEach((s) => (counts[s] = 0));

  enrolledData.forEach((row: any) => {
    const taskSkills: string[] = Array.isArray(row.task?.skills) ? row.task.skills : [];
    taskSkills.forEach((s) => {
      if (s in counts) counts[s]++;
      else counts[s] = 1;
    });
  });

  const sortedPairs = Object.entries(counts).sort((a, b) => b[1] - a[1]);

  const topArray: SkillScore[] = [];
  for (let i = 0; i < 5; i++) {
    if (i < sortedPairs.length) {
      const [key, count] = sortedPairs[i];
      topArray.push({ key, label: key.replace(/_/g, " "), score: Math.min(count / MAX_TASKS_PER_SKILL, 1) });
    } else {
      topArray.push({ key: `EMPTY_${i}`, label: "-", score: 0 });
    }
  }

  return topArray;
}

// ─── Campaign Application API ────────────────────────────────

import type { CampaignApplication } from "@/types/api";

export interface ApplicationInput {
  campaign_id: string;
  instagram_profile?: string;
  instagram_followers?: number;
  linkedin_profile?: string;
  linkedin_followers?: number;
  portfolio_url?: string;
  resume_url?: string;
  motivation: string;
  previous_experience?: string;
}

/** Student: submit a new application for a selective campaign */
export async function submitCampaignApplication(
  input: ApplicationInput
): Promise<CampaignApplication> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const { data, error } = await supabase
    .from("campaign_application")
    .insert({ ...input, user_id: user.id })
    .select()
    .single();

  if (error) throw new Error(normalizeError(error).message);

  // Notify student of receipt
  await supabase.from("notification").insert({
    user_id: user.id,
    type: "SYSTEM",
    title: "Application Submitted ✅",
    message: "Your application has been received and is under review. We'll notify you once a decision is made.",
    reference_id: input.campaign_id,
    reference_type: "campaign",
  });

  return data as CampaignApplication;
}

/** Student: get my application for a specific campaign (null if not applied) */
export async function getMyApplicationForCampaign(
  campaignId: string
): Promise<CampaignApplication | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("campaign_application")
    .select("*")
    .eq("campaign_id", campaignId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) throw new Error(normalizeError(error).message);
  return data as CampaignApplication | null;
}

/** Student: get all my applications (My Programs page) */
export async function getMyApplications(): Promise<CampaignApplication[]> {
  const { data, error } = await supabase.rpc("get_my_applications");
  if (error) throw new Error(normalizeError(error).message);
  return (data ?? []) as CampaignApplication[];
}

/** Admin: get all applications for a campaign */
export async function getCampaignApplications(
  campaignId: string
): Promise<CampaignApplication[]> {
  const { data, error } = await supabase.rpc("get_campaign_applications", {
    p_campaign_id: campaignId,
  });
  if (error) throw new Error(normalizeError(error).message);
  return (data ?? []) as CampaignApplication[];
}

/** Admin: review a single application */
export async function reviewApplication(
  applicationId: string,
  action: "SELECTED" | "REJECTED",
  adminId: string
): Promise<void> {
  const { error } = await supabase.rpc("admin_review_applications", {
    p_application_ids: [applicationId],
    p_action: action,
    p_admin_id: adminId,
  });
  if (error) throw new Error(normalizeError(error).message);
}

/** Admin: bulk review multiple applications */
export async function bulkReviewApplications(
  applicationIds: string[],
  action: "SELECTED" | "REJECTED",
  adminId: string
): Promise<void> {
  const { error } = await supabase.rpc("admin_review_applications", {
    p_application_ids: applicationIds,
    p_action: action,
    p_admin_id: adminId,
  });
  if (error) throw new Error(normalizeError(error).message);
}

/** Upload resume to Supabase Storage — returns public URL */
export async function uploadResume(
  userId: string,
  campaignId: string,
  file: File
): Promise<string> {
  const ext = file.name.split(".").pop() ?? "pdf";
  const filePath = `${userId}/${campaignId}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from("applications")
    .upload(filePath, file, { cacheControl: "3600", upsert: true });
  if (error) throw new Error(normalizeError(error).message);

  // Return signed URL (private bucket)
  const { data: signed } = await supabase.storage
    .from("applications")
    .createSignedUrl(filePath, 60 * 60 * 24 * 30); // 30 days
  return signed?.signedUrl ?? filePath;
}

/** Check if current user can access a campaign's internal content */
export async function checkCampaignAccess(campaignId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_campaign_accessible", {
    p_campaign_id: campaignId,
  });
  if (error) return false; // fail closed
  return data as boolean;
}

// ─── Community Categories & Channels ────────────────────────────

/** Fetch all active categories (with their active channels nested in) */
export async function getCommunityCategories(): Promise<CommunityCategory[]> {
  const [catRes, chanRes] = await Promise.all([
    supabase
      .from("community_category")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("community_channel")
      .select("*")
      .eq("status", "active")
      .order("is_pinned", { ascending: false })
      .order("sort_order", { ascending: true }),
  ]);

  if (catRes.error) throw new Error(normalizeError(catRes.error).message);
  if (chanRes.error) throw new Error(normalizeError(chanRes.error).message);

  const channels: CommunityChannel[] = (chanRes.data ?? []) as CommunityChannel[];
  return (catRes.data ?? []).map((cat) => ({
    ...cat,
    channels: channels.filter((ch) => ch.category_id === cat.id),
  })) as CommunityCategory[];
}

/** Fetch channels for a single category */
export async function getCommunityChannels(categoryId?: string): Promise<CommunityChannel[]> {
  let query = supabase
    .from("community_channel")
    .select("*, category:category_id(id, name, slug, icon, color)")
    .eq("status", "active")
    .order("is_pinned", { ascending: false })
    .order("sort_order", { ascending: true });

  if (categoryId) query = query.eq("category_id", categoryId);
  const { data, error } = await query;
  if (error) throw new Error(normalizeError(error).message);
  return (data ?? []).map((ch) => ({
    ...ch,
    category: Array.isArray(ch.category) ? ch.category[0] : ch.category,
  })) as CommunityChannel[];
}

export interface CreateChannelInput {
  category_id: string;
  title: string;
  description?: string;
  slug: string;
  icon?: string;
  post_permission?: 'all' | 'admin_only' | 'enrolled_only';
  campaign_id?: string | null;
  is_pinned?: boolean;
  sort_order?: number;
}

export async function createChannel(input: CreateChannelInput): Promise<CommunityChannel> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");
  return throwOnError<CommunityChannel>(
    await supabase
      .from("community_channel")
      .insert({ ...input, created_by: user.id })
      .select()
      .single()
  );
}

export async function updateChannel(
  id: string,
  updates: Partial<CreateChannelInput & { status: 'active' | 'archived' }>
): Promise<CommunityChannel> {
  return throwOnError<CommunityChannel>(
    await supabase
      .from("community_channel")
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single()
  );
}

export async function deleteChannel(id: string): Promise<void> {
  const { error } = await supabase.from("community_channel").delete().eq("id", id);
  if (error) throw new Error(normalizeError(error).message);
}

// ─── Post View ──────────────────────────────────────────────────

export async function incrementPostView(postId: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return; // anonymous — silently skip
  const { error } = await supabase.rpc("increment_post_view", {
    p_post_id: postId,
    p_user_id: user.id,
  });
  if (error) console.warn("[post_view]", error.message);
}

// ─── Follow & Connection ──────────────────────────────────────────

export async function sendFollowRequest(
  receiverId: string
): Promise<{ request_id: string; status: string }> {
  const { data, error } = await supabase.rpc("send_follow_request", {
    p_receiver_id: receiverId,
  });
  if (error) throw new Error(normalizeError(error).message);
  return data as { request_id: string; status: string };
}

export async function respondToFollowRequest(
  requestId: string,
  action: "accept" | "reject"
): Promise<{ request_id: string; status: string }> {
  const { data, error } = await supabase.rpc("respond_to_follow_request", {
    p_request_id: requestId,
    p_action: action,
  });
  if (error) throw new Error(normalizeError(error).message);
  return data as { request_id: string; status: string };
}

export async function getFollowStats(userId: string): Promise<FollowStats> {
  const { data, error } = await supabase.rpc("get_follow_stats", {
    p_user_id: userId,
  });
  if (error) throw new Error(normalizeError(error).message);
  return data as FollowStats;
}

export async function removeConnection(targetUserId: string): Promise<void> {
  const { error } = await supabase.rpc("remove_connection", {
    p_target_user_id: targetUserId,
  });
  if (error) throw new Error(normalizeError(error).message);
}

export async function getFollowersList(userId: string): Promise<FollowUser[]> {
  const { data, error } = await supabase.rpc("get_followers_list", {
    p_user_id: userId,
  });
  if (error) throw new Error(normalizeError(error).message);
  return data as FollowUser[];
}

export async function getFollowingList(userId: string): Promise<FollowUser[]> {
  const { data, error } = await supabase.rpc("get_following_list", {
    p_user_id: userId,
  });
  if (error) throw new Error(normalizeError(error).message);
  return data as FollowUser[];
}

export async function getPendingFollowRequests(): Promise<FollowRequest[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  const { data, error } = await supabase
    .from("follow_request")
    .select("*, sender:sender_id(id, full_name, avatar_url)")
    .eq("receiver_id", user.id)
    .eq("status", "pending")
    .order("created_at", { ascending: false });

  if (error) throw new Error(normalizeError(error).message);
  return (data ?? []).map((r) => ({
    ...r,
    sender: Array.isArray(r.sender) ? r.sender[0] : r.sender,
  })) as FollowRequest[];
}

export async function getMyFollowRequest(receiverId: string): Promise<FollowRequest | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("follow_request")
    .select("*")
    .eq("sender_id", user.id)
    .eq("receiver_id", receiverId)
    .maybeSingle();

  if (error) throw new Error(normalizeError(error).message);
  return data as FollowRequest | null;
}

export async function getIncomingFollowRequest(senderId: string): Promise<FollowRequest | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("follow_request")
    .select("*")
    .eq("sender_id", senderId)
    .eq("receiver_id", user.id)
    .eq("status", "pending")
    .maybeSingle();

  if (error) throw new Error(normalizeError(error).message);
  return data as FollowRequest | null;
}

export async function getConnectedUsers(): Promise<UserConnection[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  const { data, error } = await supabase
    .from("user_connection")
    .select("*, connected_user:connected_user_id(id, full_name, avatar_url)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) throw new Error(normalizeError(error).message);
  return (data ?? []).map((c) => ({
    ...c,
    connected_user: Array.isArray(c.connected_user) ? c.connected_user[0] : c.connected_user,
  })) as UserConnection[];
}

export async function isConnected(otherUserId: string): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const { data } = await supabase
    .from("user_connection")
    .select("id")
    .eq("user_id", user.id)
    .eq("connected_user_id", otherUserId)
    .maybeSingle();

  return !!data;
}
