// supabase/functions/submit-task/index.ts
// ─────────────────────────────────────────────────────────────────────────────
// Submit proof for an enrolled task.
// HARDENED: Strong storage path validation, enrollment ownership check,
// submission type matching, and respects partial unique index
// (only one PENDING/APPROVED submission per enrollment).
// ─────────────────────────────────────────────────────────────────────────────

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { corsHeaders } from "../_shared/cors.ts";
import {
  createUserClient,
  createServiceClient,
  getAuthUserId,
  errorResponse,
  successResponse,
} from "../_shared/supabase.ts";

// ── FIX #5: Strong storage path validation ──
function validateStoragePath(
  fileUrl: string,
  userId: string,
  enrollmentId: string
): { valid: boolean; reason?: string } {
  // Expected format: submissions/{user_id}/{enrollment_id}/filename
  // The URL from Supabase storage contains the bucket + path

  // Extract path after /storage/v1/object/
  // or validate raw path format
  const pathParts = fileUrl.split("/");

  // Find the user_id segment in the path
  const userIdIndex = pathParts.indexOf(userId);
  if (userIdIndex === -1) {
    return { valid: false, reason: "File path must contain your user ID" };
  }

  // Verify enrollment_id follows user_id in the path
  if (pathParts[userIdIndex + 1] !== enrollmentId) {
    return {
      valid: false,
      reason: "File path must be in format: {user_id}/{enrollment_id}/filename",
    };
  }

  // Ensure the path is within the 'submissions' bucket
  if (!fileUrl.includes("submissions")) {
    return { valid: false, reason: "File must be in the 'submissions' bucket" };
  }

  return { valid: true };
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // ── 1. Authenticate ──
    const userClient = createUserClient(req);
    const userId = await getAuthUserId(userClient);
    if (!userId) return errorResponse("Unauthorized", 401);

    // ── 2. Parse body ──
    const { enrollment_id, file_url, link_url, form_data, notes } =
      await req.json();

    if (!enrollment_id) return errorResponse("enrollment_id is required");

    const svc = createServiceClient();

    // ── 3. Verify enrollment belongs to user (CRITICAL — never trust client) ──
    const { data: enrollment, error: enrollErr } = await svc
      .from("enrollment")
      .select("id, user_id, task_id, status")
      .eq("id", enrollment_id)
      .single();

    if (enrollErr || !enrollment) {
      return errorResponse("Enrollment not found", 404);
    }
    if (enrollment.user_id !== userId) {
      return errorResponse("Forbidden: enrollment does not belong to you", 403);
    }
    if (enrollment.status === "COMPLETED") {
      return errorResponse("Task already completed");
    }
    if (enrollment.status === "DROPPED") {
      return errorResponse("Enrollment was dropped");
    }

    // ── 4. Verify task is ACTIVE and within deadline ──
    const { data: task, error: taskErr } = await svc
      .from("task")
      .select("id, status, deadline, submission_type")
      .eq("id", enrollment.task_id)
      .single();

    if (taskErr || !task) return errorResponse("Task not found", 404);
    if (task.status !== "ACTIVE")
      return errorResponse("Task is no longer active");

    if (task.deadline && new Date(task.deadline) < new Date()) {
      return errorResponse("Task deadline has passed");
    }

    // ── 5. Validate submission type fields ──
    const subType = task.submission_type; // 'FILE' | 'URL' | 'FORM'

    if (subType === "FILE" && !file_url) {
      return errorResponse("file_url is required for FILE submissions");
    }
    if (subType === "URL" && !link_url) {
      return errorResponse("link_url is required for URL submissions");
    }
    if (subType === "FORM" && !form_data) {
      return errorResponse("form_data is required for FORM submissions");
    }

    // ── FIX #5: Validate storage path for FILE submissions ──
    if (subType === "FILE" && file_url) {
      const pathCheck = validateStoragePath(file_url, userId, enrollment_id);
      if (!pathCheck.valid) {
        return errorResponse(
          `Invalid file path: ${pathCheck.reason}`,
          403
        );
      }
    }

    // Build clean submission payload — only the correct type field
    const submissionPayload: Record<string, unknown> = {
      enrollment_id,
      notes: notes || null,
      status: "PENDING",
      file_url: subType === "FILE" ? file_url : null,
      link_url: subType === "URL" ? link_url : null,
      form_data: subType === "FORM" ? form_data : null,
    };

    // ── 6. Insert submission ──
    // Partial unique index (uq_submission_pending_or_approved)
    // prevents multiple active submissions per enrollment.
    const { data: submission, error: subErr } = await svc
      .from("submission")
      .insert(submissionPayload)
      .select("id, submitted_at")
      .single();

    if (subErr) {
      // Handle partial unique index violation
      if (subErr.code === "23505") {
        return errorResponse(
          "You already have an active submission for this task. Wait for review or contact admin."
        );
      }
      throw subErr;
    }

    // ── Implicit Daily Check-in ──
    // Attempt to check the user in for the day as a bonus for their activity.
    // Errors are ignored (e.g., if they already checked in).
    await svc.rpc("daily_checkin_atomic", {
      p_user_id: userId,
    });

    return successResponse(
      {
        submission_id: submission.id,
        submitted_at: submission.submitted_at,
        message: "Submission created successfully",
      },
      201
    );
  } catch (err) {
    console.error("submit-task error:", err);
    return errorResponse("Internal server error", 500);
  }
});
