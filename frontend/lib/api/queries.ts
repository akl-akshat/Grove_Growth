/**
 * lib/api/queries.ts
 *
 * Direct Supabase table queries for CRUD operations.
 * Used where RPC functions don't exist (campaign/task/submission listing).
 */

import { supabase } from "../supabase";

// ─── Types ──────────────────────────────────────────────────────

export interface Campaign {
  id: string;
  name: string;
  description: string | null;
  status: "DRAFT" | "ACTIVE" | "COMPLETED" | "ARCHIVED";
  start_date: string | null;
  end_date: string | null;
  image_url: string | null;
  created_at: string;
}

export interface Task {
  id: string;
  campaign_id: string;
  title: string;
  description: string | null;
  points_reward: number;
  submission_type: "FILE" | "URL" | "FORM";
  max_capacity: number | null;
  deadline: string | null;
  status: "DRAFT" | "ACTIVE" | "COMPLETED" | "ARCHIVED";
  created_at: string;
  // Joined
  campaign?: Campaign;
  enrollment_count?: number;
}

export interface Enrollment {
  id: string;
  user_id: string;
  task_id: string;
  status: "ENROLLED" | "SUBMITTED" | "COMPLETED" | "DROPPED";
  enrolled_at: string;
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
  // Joined
  enrollment?: Enrollment & { user?: { id: string; full_name: string; email: string; avatar_url: string | null } };
}

export interface Reward {
  id: string;
  name: string;
  description: string | null;
  points_cost: number;
  stock: number | null;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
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

// ─── Campaign Queries ───────────────────────────────────────────

export async function getCampaigns(status?: string) {
  let query = supabase.from("campaign").select("*").order("created_at", { ascending: false });
  if (status) query = query.eq("status", status);
  const { data, error } = await query;
  if (error) throw error;
  return data as Campaign[];
}

export async function getCampaignById(id: string) {
  const { data, error } = await supabase
    .from("campaign")
    .select("*")
    .eq("id", id)
    .single();
  if (error) throw error;
  return data as Campaign;
}

export async function createCampaign(campaign: Partial<Campaign>) {
  const { data, error } = await supabase
    .from("campaign")
    .insert(campaign)
    .select()
    .single();
  if (error) throw error;
  return data as Campaign;
}

export async function updateCampaign(id: string, updates: Partial<Campaign>) {
  const { data, error } = await supabase
    .from("campaign")
    .update(updates)
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data as Campaign;
}

export async function deleteCampaign(id: string) {
  const { error } = await supabase.from("campaign").delete().eq("id", id);
  if (error) throw error;
}

// ─── Task Queries ───────────────────────────────────────────────

export async function getTasks(filters?: { campaign_id?: string; status?: string }) {
  let query = supabase
    .from("task")
    .select("*, campaign:campaign_id(id, name)")
    .order("created_at", { ascending: false });

  if (filters?.campaign_id) query = query.eq("campaign_id", filters.campaign_id);
  if (filters?.status) query = query.eq("status", filters.status);

  const { data, error } = await query;
  if (error) throw error;
  return data as Task[];
}

export async function getTaskById(id: string) {
  const { data, error } = await supabase
    .from("task")
    .select("*, campaign:campaign_id(id, name)")
    .eq("id", id)
    .single();
  if (error) throw error;
  return data as Task;
}

export async function createTask(task: Partial<Task>) {
  const { data, error } = await supabase
    .from("task")
    .insert(task)
    .select()
    .single();
  if (error) throw error;
  return data as Task;
}

export async function updateTask(id: string, updates: Partial<Task>) {
  const { data, error } = await supabase
    .from("task")
    .update(updates)
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data as Task;
}

export async function deleteTask(id: string) {
  const { error } = await supabase.from("task").delete().eq("id", id);
  if (error) throw error;
}

// ─── Enrollment Queries ─────────────────────────────────────────

export async function getMyEnrollments() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const { data, error } = await supabase
    .from("enrollment")
    .select("*, task:task_id(*, campaign:campaign_id(id, name))")
    .eq("user_id", user.id)
    .order("enrolled_at", { ascending: false });
  if (error) throw error;
  return data as Enrollment[];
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
  if (error) throw error;
  return data as Enrollment | null;
}

// ─── Submission Queries ─────────────────────────────────────────

export async function getPendingSubmissions() {
  const { data, error } = await supabase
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
    .order("submitted_at", { ascending: true });
  if (error) throw error;
  return data as Submission[];
}

export async function getSubmissionForEnrollment(enrollmentId: string) {
  const { data, error } = await supabase
    .from("submission")
    .select("*")
    .eq("enrollment_id", enrollmentId)
    .order("submitted_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as Submission | null;
}

// ─── Reward Queries ─────────────────────────────────────────────

export async function getRewards() {
  const { data, error } = await supabase
    .from("reward")
    .select("*")
    .eq("is_active", true)
    .order("points_cost", { ascending: true });
  if (error) throw error;
  return data as Reward[];
}

// ─── Badge Queries ──────────────────────────────────────────────

export async function getMyBadges() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const { data, error } = await supabase
    .from("user_badge")
    .select("*, badge:badge_id(*)")
    .eq("user_id", user.id)
    .order("earned_at", { ascending: false });
  if (error) throw error;
  return data as UserBadge[];
}

// ─── User Queries (Admin) ───────────────────────────────────────

export async function getUsers(filters?: { role?: string; verification_status?: string }) {
  let query = supabase
    .from("users")
    .select("id, full_name, email, avatar_url, role, verification_status, cached_points, level, is_active, created_at")
    .order("created_at", { ascending: false });

  if (filters?.role) query = query.eq("role", filters.role);
  if (filters?.verification_status) query = query.eq("verification_status", filters.verification_status);

  const { data, error } = await query;
  if (error) throw error;
  return data;
}

// ─── Storage Helpers ────────────────────────────────────────────

export async function uploadSubmissionFile(
  userId: string,
  enrollmentId: string,
  file: File
) {
  const filePath = `${userId}/${enrollmentId}/${file.name}`;
  const { data, error } = await supabase.storage
    .from("submissions")
    .upload(filePath, file, {
      cacheControl: "3600",
      upsert: false,
    });
  if (error) throw error;
  return data.path; // Return the path for submit-task edge function
}
