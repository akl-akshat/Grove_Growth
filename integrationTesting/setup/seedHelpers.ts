/**
 * integrationTesting/setup/seedHelpers.ts
 *
 * Shared DB-seeding helpers for integration test suites.
 * All writes use the SERVICE-ROLE client (bypasses RLS).
 *
 * Each helper returns the inserted row's ID so callers can
 * reference it and clean up in afterEach.
 */
import { SupabaseClient } from "@supabase/supabase-js";
import { v4 as uuidv4 }  from "uuid";

// ── Campaign ──────────────────────────────────────────────────────

export interface SeedCampaignOpts {
  status?:   "ACTIVE" | "DRAFT" | "ENDED" | "CANCELLED";
  end_date?: string | null;   // ISO 8601 date string or null (no deadline)
}

export async function seedCampaign(
  svc: SupabaseClient,
  createdBy: string,
  opts: SeedCampaignOpts = {},
): Promise<string> {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 7);

  const { data, error } = await svc
    .from("campaign")
    .insert({
      title:      `Test Campaign ${uuidv4().slice(0, 6)}`,
      status:     opts.status   ?? "ACTIVE",
      start_date: new Date().toISOString().slice(0, 10),
      end_date:   opts.end_date !== undefined
                    ? opts.end_date
                    : tomorrow.toISOString().slice(0, 10),
      created_by: createdBy,
    })
    .select("id")
    .single();

  if (error) throw new Error(`seedCampaign failed: ${error.message}`);
  return data.id as string;
}

// ── Task ──────────────────────────────────────────────────────────

export interface SeedTaskOpts {
  status?:       "ACTIVE" | "DRAFT" | "CLOSED";
  deadline?:     string | null;   // ISO 8601 or null
  max_capacity?: number | null;
  points_reward?: number;
  submission_type?: "FILE" | "LINK" | "TEXT";
}

export async function seedTask(
  svc: SupabaseClient,
  campaignId: string,
  createdBy: string,
  opts: SeedTaskOpts = {},
): Promise<string> {
  const { data, error } = await svc
    .from("task")
    .insert({
      title:           `Test Task ${uuidv4().slice(0, 6)}`,
      campaign_id:     campaignId,
      created_by:      createdBy,
      status:          opts.status          ?? "ACTIVE",
      deadline:        opts.deadline        !== undefined ? opts.deadline        : null,
      max_capacity:    opts.max_capacity    !== undefined ? opts.max_capacity    : null,
      points_reward:   opts.points_reward   ?? 100,
      xp_reward:       0,
      submission_type: opts.submission_type ?? "TEXT",
    })
    .select("id")
    .single();

  if (error) throw new Error(`seedTask failed: ${error.message}`);
  return data.id as string;
}

// ── Enrollment ────────────────────────────────────────────────────

export async function seedEnrollment(
  svc: SupabaseClient,
  userId: string,
  taskId: string,
  status: "ENROLLED" | "COMPLETED" | "DROPPED" = "ENROLLED",
): Promise<string> {
  const { data, error } = await svc
    .from("enrollment")
    .insert({ user_id: userId, task_id: taskId, status })
    .select("id")
    .single();

  if (error) throw new Error(`seedEnrollment failed: ${error.message}`);
  return data.id as string;
}

// ── Verification (admin action) ───────────────────────────────────

export async function verifyUser(
  svc: SupabaseClient,
  userId: string,
): Promise<void> {
  const { error } = await svc
    .from("users")
    .update({ verification_status: "VERIFIED" })
    .eq("id", userId);

  if (error) throw new Error(`verifyUser failed: ${error.message}`);
}

export async function rejectUser(
  svc: SupabaseClient,
  userId: string,
): Promise<void> {
  const { error } = await svc
    .from("users")
    .update({ verification_status: "REJECTED" })
    .eq("id", userId);

  if (error) throw new Error(`rejectUser failed: ${error.message}`);
}

// ── Cleanup ───────────────────────────────────────────────────────

/** Delete all test enrollments for a task (cascade-safe). */
export async function cleanupEnrollments(
  svc: SupabaseClient,
  taskId: string,
): Promise<void> {
  await svc.from("enrollment").delete().eq("task_id", taskId);
}

/** Delete a task and all its enrollments. */
export async function cleanupTask(
  svc: SupabaseClient,
  taskId: string,
): Promise<void> {
  await cleanupEnrollments(svc, taskId);
  await svc.from("task").delete().eq("id", taskId);
}

/** Delete a campaign and all its tasks + enrollments. */
export async function cleanupCampaign(
  svc: SupabaseClient,
  campaignId: string,
): Promise<void> {
  // Get all tasks for this campaign
  const { data: tasks } = await svc
    .from("task")
    .select("id")
    .eq("campaign_id", campaignId);

  for (const t of tasks ?? []) {
    await cleanupTask(svc, t.id);
  }
  await svc.from("campaign").delete().eq("id", campaignId);
}
