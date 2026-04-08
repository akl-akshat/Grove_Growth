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
    .select("id, title, description, brand_name, status, start_date, end_date, created_by, created_at")
    .order("created_at", { ascending: false });
  if (status) query = query.eq("status", status);
  return throwOnError<Campaign[]>(await query);
}

export async function getCampaignById(id: string) {
  return throwOnError<Campaign>(
    await supabase
      .from("campaign")
      .select("id, title, description, brand_name, status, start_date, end_date, created_by, created_at")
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
    // Join campaign for title, count enrollments
    .select(`
      id, campaign_id, title, description, points_reward, xp_reward,
      submission_type, max_capacity, deadline, status, created_by, created_at,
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
        submission_type, max_capacity, deadline, status, created_by, created_at,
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

// ─── Enrollment Queries ─────────────────────────────────────────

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
      .select("*")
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
    .select("id, user_id, reward_id, points_spent, status, redeemed_at, fulfilled_at")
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
      user:user_id(id, full_name, email, avatar_url),
      reward:reward_id(id, name, icon, category)
    `)
    .eq("status", "PENDING")
    .order("redeemed_at", { ascending: true });

  if (error) throw new Error(normalizeError(error).message);
  return (data ?? []) as unknown as RedemptionRequest[];
}

// Admin: fetch ALL rewards (including inactive) for management page
export async function getAllRewards(): Promise<Reward[]> {
  return throwOnError<Reward[]>(
    await supabase
      .from("reward")
      .select("*")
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
  return throwOnError<Reward>(
    await supabase
      .from("reward")
      .insert({
        name: input.name.trim(),
        description: input.description.trim(),
        cost_points: input.cost_points,
        stock: input.stock,
        is_active: input.is_active,
        icon: input.icon?.trim() || null,
        category: input.category?.trim() || null,
      })
      .select()
      .single()
  );
}

export async function updateReward(
  id: string,
  updates: Partial<CreateRewardInput>
): Promise<Reward> {
  return throwOnError<Reward>(
    await supabase
      .from("reward")
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single()
  );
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

import type { CommunityPost } from "@/types/api";

export async function getCommunityPosts(limit = 30): Promise<CommunityPost[]> {
  const { data: { user } } = await supabase.auth.getUser();
  const currentUserId = user?.id ?? null;

  const { data: posts, error } = await supabase
    .from("post")
    .select(`
      id, user_id, content, media_url, tag, likes_count, created_at, updated_at,
      user:user_id(id, full_name, avatar_url)
    `)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(normalizeError(error).message);

  // Fetch which posts the current user has liked
  let likedPostIds = new Set<string>();
  if (currentUserId && posts && posts.length > 0) {
    const { data: likes } = await supabase
      .from("post_like")
      .select("post_id")
      .eq("user_id", currentUserId)
      .in("post_id", posts.map((p) => p.id));
    if (likes) likedPostIds = new Set(likes.map((l: { post_id: string }) => l.post_id));
  }

  return (posts ?? []).map((p) => ({
    ...p,
    user: Array.isArray(p.user) ? p.user[0] : p.user,
    liked_by_me: likedPostIds.has(p.id),
  })) as CommunityPost[];
}

export async function createPost(params: {
  content: string;
  media_url?: string;
  tag?: string;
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

  // Check if already liked
  const { data: existing } = await supabase
    .from("post_like")
    .select("id")
    .eq("post_id", postId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existing) {
    // Unlike — delete the like row and decrement counter
    await supabase.from("post_like").delete().eq("post_id", postId).eq("user_id", user.id);
    const { data: p } = await supabase
      .from("post")
      .select("likes_count")
      .eq("id", postId)
      .single();
    const newCount = Math.max(0, (p?.likes_count ?? 1) - 1);
    await supabase.from("post").update({ likes_count: newCount }).eq("id", postId);
    return { liked: false, likes_count: newCount };
  } else {
    // Like — insert the like row and increment counter
    await supabase.from("post_like").insert({ post_id: postId, user_id: user.id });
    const { data: p } = await supabase
      .from("post")
      .select("likes_count")
      .eq("id", postId)
      .single();
    const newCount = (p?.likes_count ?? 0) + 1;
    await supabase.from("post").update({ likes_count: newCount }).eq("id", postId);
    return { liked: true, likes_count: newCount };
  }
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
    .select("id, post_id, user_id, content, created_at, user:user_id(id, full_name, avatar_url)")
    .eq("post_id", postId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(normalizeError(error).message);
  return (data ?? []).map((c) => ({
    ...c,
    user: Array.isArray(c.user) ? c.user[0] : c.user,
  })) as PostComment[];
}

export async function createComment(postId: string, content: string): Promise<PostComment> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not logged in");

  const { data, error } = await supabase
    .from("comment")
    .insert({ post_id: postId, user_id: user.id, content })
    .select("id, post_id, user_id, content, created_at, user:user_id(id, full_name, avatar_url)")
    .single();
  if (error) throw new Error(normalizeError(error).message);
  return { ...data, user: Array.isArray(data.user) ? data.user[0] : data.user } as PostComment;
}

export async function getPostById(postId: string): Promise<CommunityPost> {
  const { data: { user } } = await supabase.auth.getUser();
  const currentUserId = user?.id ?? null;

  const { data, error } = await supabase
    .from("post")
    .select("id, user_id, content, media_url, tag, likes_count, created_at, updated_at, user:user_id(id, full_name, avatar_url)")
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
    user: Array.isArray(data.user) ? data.user[0] : data.user,
    liked_by_me,
  } as CommunityPost;
}
