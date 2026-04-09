/**
 * lib/api/edge.ts
 *
 * Typed Edge Function wrappers.
 * FIX #3: All errors normalized via normalizeError().
 * FIX #9: Types from @/types/api.
 */

import { supabase } from "../supabase";
import { normalizeError } from "../errors";
import type {
  EnrollResult,
  SubmitResult,
  ReviewResult,
  RedeemResult,
  CheckinResult,
  SpinResult,
} from "@/types/api";

async function invokeEdge<T>(
  functionName: string,
  body: Record<string, unknown>
): Promise<T> {
  const { data, error } = await supabase.functions.invoke(functionName, { body });

  if (error) {
    const msg = data?.error ?? normalizeError(error).message;
    throw new Error(typeof msg === "string" ? msg : "Request failed");
  }

  if (data?.error) {
    throw new Error(data.error);
  }

  return data as T;
}

// NOTE: enrollInTask uses the student_enroll_in_task RPC instead of an Edge Function.
// Requires: migration 012_client_enroll_rpc.sql applied in Supabase.
export async function enrollInTask(taskId: string): Promise<EnrollResult> {
  const { data, error } = await supabase.rpc("student_enroll_in_task", {
    p_task_id: taskId,
  });

  if (error) {
    const msg = error.message || "Enrollment failed";
    throw new Error(
      msg.includes("Already enrolled")    ? "You are already enrolled in this task." :
      msg.includes("Already completed")   ? "You have already completed this task." :
      msg.includes("not active")          ? "This task is not currently active." :
      msg.includes("deadline has passed") ? "The enrollment deadline has passed." :
      msg.includes("full")               ? "This task is full — no more spots available." :
      msg.includes("must be verified")   ? "Your account must be verified before enrolling." :
      msg
    );
  }

  return data as EnrollResult;
}

// NOTE: submitTask intentionally does NOT use invokeEdge().
// The Edge Function requires a live Supabase Functions server.
// Instead, we call the `student_submit_task` RPC which validates and persists
// the submission entirely in the database:
//   1. Verifies enrollment belongs to auth.uid() (secure)
//   2. Checks task is ACTIVE and within deadline
//   3. Validates submission type + storage path
//   4. Inserts the submission row atomically
// File upload to Supabase Storage still happens client-side before this call.
// Requires: migration 011_client_submit_task_rpc.sql applied in Supabase.
export async function submitTask(params: {
  enrollment_id: string;
  file_url?: string;
  link_url?: string;
  form_data?: Record<string, unknown>;
  notes?: string;
}): Promise<SubmitResult> {
  const { data, error } = await supabase.rpc("student_submit_task", {
    p_enrollment_id: params.enrollment_id,
    p_file_url:      params.file_url      ?? null,
    p_link_url:      params.link_url      ?? null,
    p_form_data:     params.form_data     ?? null,
    p_notes:         params.notes         ?? null,
  });

  if (error) {
    const msg = error.message || "Submission failed";
    throw new Error(
      msg.includes("already have an active") ? "You already have a pending submission for this task." :
      msg.includes("deadline has passed")    ? "The deadline for this task has passed." :
      msg.includes("no longer active")       ? "This task is no longer accepting submissions." :
      msg.includes("does not belong to you") ? "Enrollment not found for your account." :
      msg.includes("Forbidden")              ? "You are not authorized to submit for this task." :
      msg
    );
  }

  return data as SubmitResult;
}

// NOTE: reviewSubmission calls review_submission_atomic RPC directly.
// This RPC already exists (migration 005) and is admin-only, enforced in DB.
export async function reviewSubmission(params: {
  submission_id: string;
  action: "APPROVED" | "REJECTED";
  review_notes?: string;
}): Promise<ReviewResult> {
  // Get current user's ID (admin) from auth store — needed by the RPC
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { data, error } = await supabase.rpc("review_submission_atomic", {
    p_submission_id: params.submission_id,
    p_admin_id:      user.id,
    p_action:        params.action,
    p_review_notes:  params.review_notes ?? null,
  });

  if (error) {
    const msg = error.message || "Review failed";
    throw new Error(
      msg.includes("Forbidden")         ? "Admin access required to review submissions." :
      msg.includes("not found")         ? "Submission not found." :
      msg.includes("already reviewed")  ? "This submission has already been reviewed." :
      msg
    );
  }

  // Fire badge check after approval (non-blocking)
  if (params.action === "APPROVED") {
    void (async () => {
      try {
        const { data: sub } = await supabase
          .from("submission")
          .select("enrollment:enrollment_id(user_id)")
          .eq("id", params.submission_id)
          .single();
        const uid = (sub?.enrollment as { user_id?: string } | null)?.user_id;
        if (uid) await supabase.rpc("check_and_award_badges", { p_user_id: uid });
      } catch {
        // non-critical — badge check failure must never block the review
      }
    })();
  }

  return {
    message: `Submission ${params.action.toLowerCase()} successfully`,
    points_awarded: (data as { points_awarded?: number } | null)?.points_awarded ?? 0,
  } as ReviewResult;
}

// NOTE: redeemReward intentionally does NOT use invokeEdge().
// The Edge Function requires a live Supabase Functions server.
// Instead, we call the `student_redeem_reward` RPC which runs entirely
// in the database and does everything the Edge Function did:
//   1. Resolves the user via auth.uid() (secure, no client-passed user_id)
//   2. Calls redeem_reward_atomic() atomically
//   3. Broadcasts REWARD_REQUEST to all admins
// Requires: migration 010_client_redeem_rpc.sql applied in Supabase.
export async function redeemReward(rewardId: string): Promise<RedeemResult> {
  const { data, error } = await supabase.rpc("student_redeem_reward", {
    p_reward_id: rewardId,
  });

  if (error) {
    const msg = error.message || "Redemption failed";
    throw new Error(
      msg.includes("Insufficient points") ? `Not enough points to redeem this reward.` :
      msg.includes("out of stock")        ? `This reward is currently out of stock.` :
      msg.includes("no longer available") ? `This reward is no longer available.` :
      msg.includes("Unauthorized")        ? `Please log in to redeem rewards.` :
      msg
    );
  }

  return data as RedeemResult;
}

export const dailyCheckin = () =>
  invokeEdge<CheckinResult>("daily-checkin", {});

// NOTE: spinWheel calls student_spin_wheel() RPC directly.
// No Edge Function server required — same pattern as enrollInTask/redeemReward.
// Requires: migration 016_spin_wheel_rpc.sql applied in Supabase.
export async function spinWheel(): Promise<SpinResult> {
  // Pass {} explicitly — PostgREST needs a body to match the no-param signature
  // in its schema cache (otherwise "function without parameters" error).
  const { data, error } = await supabase.rpc("student_spin_wheel", {});

  if (error) {
    const msg = error.message || "Spin failed";
    throw new Error(
      msg.includes("Already spun today") ? "You've already spun today. Come back tomorrow!" :
      msg.includes("Unauthorized")        ? "Please log in to spin the wheel." :
      msg
    );
  }

  if ((data as { error?: string } | null)?.error) {
    throw new Error((data as { error: string }).error);
  }

  return data as SpinResult;
}
