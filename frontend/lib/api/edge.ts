/**
 * lib/api/edge.ts
 *
 * Wrappers for Supabase Edge Functions.
 * These call the deployed Deno functions via supabase.functions.invoke().
 */

import { supabase } from "../supabase";

// ─── Types ──────────────────────────────────────────────────────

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
  message: string;
}

export interface CheckinResult {
  points_earned: number;
  streak_days: number;
  total_points: number;
  message: string;
}

export interface SpinResult {
  prize_label: string;
  points_won: number;
  message: string;
}

// ─── Helper ─────────────────────────────────────────────────────

async function invokeEdge<T>(
  functionName: string,
  body: Record<string, unknown>
): Promise<T> {
  const { data, error } = await supabase.functions.invoke(functionName, {
    body,
  });

  if (error) {
    // Edge Function errors come as { error: "message" }
    const msg =
      typeof data?.error === "string"
        ? data.error
        : error.message || "Request failed";
    throw new Error(msg);
  }

  // Handle application-level errors in the response body
  if (data?.error) {
    throw new Error(data.error);
  }

  return data as T;
}

// ─── Edge Function Wrappers ─────────────────────────────────────

export async function enrollInTask(taskId: string): Promise<EnrollResult> {
  return invokeEdge<EnrollResult>("enroll-in-task", { task_id: taskId });
}

export async function submitTask(params: {
  enrollment_id: string;
  file_url?: string;
  link_url?: string;
  form_data?: Record<string, unknown>;
  notes?: string;
}): Promise<SubmitResult> {
  return invokeEdge<SubmitResult>("submit-task", params);
}

export async function reviewSubmission(params: {
  submission_id: string;
  action: "APPROVED" | "REJECTED";
  review_notes?: string;
}): Promise<ReviewResult> {
  return invokeEdge<ReviewResult>("review-submission", params);
}

export async function redeemReward(rewardId: string): Promise<RedeemResult> {
  return invokeEdge<RedeemResult>("redeem-reward", { reward_id: rewardId });
}

export async function dailyCheckin(): Promise<CheckinResult> {
  return invokeEdge<CheckinResult>("daily-checkin", {});
}

export async function spinWheel(): Promise<SpinResult> {
  return invokeEdge<SpinResult>("spin-wheel", {});
}
