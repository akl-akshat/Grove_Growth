// supabase/functions/review-submission/index.ts
// ─────────────────────────────────────────────────────────────────────────────
// ADMIN ONLY: Approve or reject a student submission.
// HARDENED: Uses Postgres RPC with SELECT ... FOR UPDATE to prevent
// double-review race conditions. All operations are fully atomic.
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
    const adminId = await getAuthUserId(userClient);
    if (!adminId) return errorResponse("Unauthorized", 401);

    // ── 2. Parse body ──
    const { submission_id, action, review_notes } = await req.json();
    if (!submission_id) return errorResponse("submission_id is required");
    if (!action || !["APPROVED", "REJECTED"].includes(action)) {
      return errorResponse("action must be 'APPROVED' or 'REJECTED'");
    }

    // ── 3. Call atomic RPC (handles locking, points, notifications) ──
    const svc = createServiceClient();

    const { data, error } = await svc.rpc("review_submission_atomic", {
      p_submission_id: submission_id,
      p_admin_id: adminId,
      p_action: action,
      p_review_notes: review_notes || null,
    });

    if (error) {
      // Postgres exceptions come through as error.message
      const msg = error.message || "Review failed";
      const status = msg.includes("Forbidden") ? 403
        : msg.includes("not found") ? 404
        : msg.includes("already reviewed") ? 409
        : 400;
      return errorResponse(msg, status);
    }

    // ── 4. Trigger badge check (non-blocking, separate transaction) ──
    if (action === "APPROVED") {
      // Get student_id from the submission's enrollment
      const { data: sub } = await svc
        .from("submission")
        .select("enrollment:enrollment_id(user_id)")
        .eq("id", submission_id)
        .single();

      if (sub?.enrollment?.user_id) {
        // Fire and forget — badge check is non-critical
        svc.rpc("check_and_award_badges", {
          p_user_id: sub.enrollment.user_id,
        }).catch((err: Error) => console.error("Badge check failed:", err));
      }
    }

    return successResponse({
      message: `Submission ${action.toLowerCase()} successfully`,
      points_awarded: data?.points_awarded ?? 0,
    });
  } catch (err) {
    console.error("review-submission error:", err);
    return errorResponse("Internal server error", 500);
  }
});
