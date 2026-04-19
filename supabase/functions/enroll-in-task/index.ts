// supabase/functions/enroll-in-task/index.ts
// ─────────────────────────────────────────────────────────────────────────────
// Allows a verified student to enroll in an active task.
// Validates: auth, task status, capacity, no duplicate enrollment.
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
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // ── 1. Authenticate ──
    const userClient = createUserClient(req);
    const userId = await getAuthUserId(userClient);
    if (!userId) return errorResponse("Unauthorized", 401);

    // ── 2. Parse body ──
    const { task_id } = await req.json();
    if (!task_id) return errorResponse("task_id is required");

    // ── Use service client for transactional operations ──
    const svc = createServiceClient();

    // ── 3. Check user is verified ──
    const { data: user, error: userErr } = await svc
      .from("users")
      .select("verification_status, is_active")
      .eq("id", userId)
      .single();

    if (userErr || !user) return errorResponse("User not found", 404);
    if (!user.is_active) return errorResponse("Account is deactivated");
    if (user.verification_status !== "VERIFIED") {
      return errorResponse("Account must be verified before enrolling");
    }

    // ── 4. Check task exists, is ACTIVE, and deadline not passed ──
    const { data: task, error: taskErr } = await svc
      .from("task")
      .select("id, status, deadline, max_capacity, campaign_id")
      .eq("id", task_id)
      .single();

    if (taskErr || !task) return errorResponse("Task not found", 404);
    if (task.status !== "ACTIVE") return errorResponse("Task is not active");

    if (task.deadline && new Date(task.deadline) < new Date()) {
      return errorResponse("Task deadline has passed");
    }

    // ── 4b. Check campaign is still open (end_date guard) ──
    if (task.campaign_id) {
      const { data: campaign } = await svc
        .from("campaign")
        .select("status, end_date")
        .eq("id", task.campaign_id)
        .single();

      if (campaign) {
        if (campaign.status === "ENDED") {
          return errorResponse("This campaign has ended");
        }
        if (campaign.end_date && new Date(campaign.end_date) < new Date()) {
          return errorResponse("This campaign's deadline has passed");
        }
      }
    }

    // ── 5. Check capacity ──
    if (task.max_capacity !== null) {
      const { count } = await svc
        .from("enrollment")
        .select("id", { count: "exact", head: true })
        .eq("task_id", task_id);

      if (count !== null && count >= task.max_capacity) {
        return errorResponse("Task enrollment is full");
      }
    }

    // ── 6. Check no duplicate enrollment ──
    const { data: existing } = await svc
      .from("enrollment")
      .select("id, status")
      .eq("user_id", userId)
      .eq("task_id", task_id)
      .maybeSingle();

    if (existing) {
      if (existing.status === "COMPLETED") {
        return errorResponse("Already completed this task");
      }
      return errorResponse("Already enrolled in this task");
    }

    // ── 7. Insert enrollment ──
    const { data: enrollment, error: insertErr } = await svc
      .from("enrollment")
      .insert({
        user_id: userId,
        task_id: task_id,
        status: "ENROLLED",
      })
      .select("id")
      .single();

    if (insertErr) {
      // Handle race condition (UNIQUE violation)
      if (insertErr.code === "23505") {
        return errorResponse("Already enrolled in this task");
      }
      throw insertErr;
    }

    return successResponse(
      { enrollment_id: enrollment.id, message: "Enrolled successfully" },
      201
    );
  } catch (err) {
    console.error("enroll-in-task error:", err);
    return errorResponse("Internal server error", 500);
  }
});
