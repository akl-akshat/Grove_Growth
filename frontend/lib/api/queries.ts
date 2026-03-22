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
  let query = supabase.from("campaign").select("*").order("created_at", { ascending: false });
  if (status) query = query.eq("status", status);
  return throwOnError<Campaign[]>(await query);
}

export async function getCampaignById(id: string) {
  return throwOnError<Campaign>(
    await supabase.from("campaign").select("*").eq("id", id).single()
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
    .select("*, campaign:campaign_id(id, name)")
    .order("created_at", { ascending: false });

  if (filters?.campaign_id) query = query.eq("campaign_id", filters.campaign_id);
  if (filters?.status) query = query.eq("status", filters.status);

  return throwOnError<Task[]>(await query);
}

export async function getTaskById(id: string) {
  return throwOnError<Task>(
    await supabase.from("task").select("*, campaign:campaign_id(id, name)").eq("id", id).single()
  );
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

export async function getMyEnrollments() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  return throwOnError<Enrollment[]>(
    await supabase
      .from("enrollment")
      .select("*, task:task_id(*, campaign:campaign_id(id, name))")
      .eq("user_id", user.id)
      .order("enrolled_at", { ascending: false })
  );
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
  return throwOnError<Submission[]>(
    await supabase
      .from("submission")
      .select(`
        *,
        enrollment:enrollment_id(
          id, user_id, task_id, status,
          user:user_id(id, full_name, email, avatar_url),
          task:task_id(id, title, points_reward, submission_type, campaign:campaign_id(id, name))
        )
      `)
      .eq("status", "PENDING")
      .order("submitted_at", { ascending: true })
  );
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

// ─── Reward Queries ─────────────────────────────────────────────

export async function getRewards() {
  return throwOnError<Reward[]>(
    await supabase
      .from("reward")
      .select("*")
      .eq("is_active", true)
      .order("points_cost", { ascending: true })
  );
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
    .select("id, full_name, email, avatar_url, role, verification_status, cached_points, level, is_active, created_at")
    .order("created_at", { ascending: false });

  if (filters?.role) query = query.eq("role", filters.role);
  if (filters?.verification_status) query = query.eq("verification_status", filters.verification_status);

  return throwOnError(await query);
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
