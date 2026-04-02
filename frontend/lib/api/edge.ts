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

export const enrollInTask = (taskId: string) =>
  invokeEdge<EnrollResult>("enroll-in-task", { task_id: taskId });

export const submitTask = (params: {
  enrollment_id: string;
  file_url?: string;
  link_url?: string;
  form_data?: Record<string, unknown>;
  notes?: string;
}) => invokeEdge<SubmitResult>("submit-task", params);

export const reviewSubmission = (params: {
  submission_id: string;
  action: "APPROVED" | "REJECTED";
  review_notes?: string;
}) => invokeEdge<ReviewResult>("review-submission", params);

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

export const spinWheel = () =>
  invokeEdge<SpinResult>("spin-wheel", {});
