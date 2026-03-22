// supabase/functions/submit-task/index.ts
// ─────────────────────────────────────────────────────────────────────────────
// Submit proof for an enrolled task.
// Validates: auth, enrollment ownership, task active, submission type matching.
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
    if (task.status !== "ACTIVE") return errorResponse("Task is no longer active");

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

    // Ensure no cross-type data
    const submissionPayload: Record<string, unknown> = {
      enrollment_id,
      notes: notes || null,
      status: "PENDING",
    };

    if (subType === "FILE") {
      // Validate the file path starts with user's folder
      if (file_url && !file_url.includes(`/${userId}/`)) {
        return errorResponse("Invalid file path: must be in your storage folder", 403);
      }
      submissionPayload.file_url = file_url;
      submissionPayload.link_url = null;
      submissionPayload.form_data = null;
    } else if (subType === "URL") {
      submissionPayload.link_url = link_url;
      submissionPayload.file_url = null;
      submissionPayload.form_data = null;
    } else if (subType === "FORM") {
      submissionPayload.form_data = form_data;
      submissionPayload.file_url = null;
      submissionPayload.link_url = null;
    }

    // ── 6. Insert submission ──
    const { data: submission, error: subErr } = await svc
      .from("submission")
      .insert(submissionPayload)
      .select("id, submitted_at")
      .single();

    if (subErr) throw subErr;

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
