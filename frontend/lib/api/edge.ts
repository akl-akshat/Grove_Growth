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

export const redeemReward = (rewardId: string) =>
  invokeEdge<RedeemResult>("redeem-reward", { reward_id: rewardId });

export const dailyCheckin = () =>
  invokeEdge<CheckinResult>("daily-checkin", {});

export const spinWheel = () =>
  invokeEdge<SpinResult>("spin-wheel", {});
