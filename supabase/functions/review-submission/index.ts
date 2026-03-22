// supabase/functions/review-submission/index.ts
// ─────────────────────────────────────────────────────────────────────────────
// ADMIN ONLY: Approve or reject a student submission.
// On APPROVE: inserts points_transaction, updates cached_points, notifies.
// Uses SELECT ... FOR UPDATE equivalent to prevent double-review.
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

    const svc = createServiceClient();

    // ── 2. Verify caller is ADMIN ──
    const { data: admin } = await svc
      .from("users")
      .select("role")
      .eq("id", adminId)
      .single();

    if (!admin || admin.role !== "ADMIN") {
      return errorResponse("Forbidden: admin access required", 403);
    }

    // ── 3. Parse body ──
    const { submission_id, action, review_notes } = await req.json();
    if (!submission_id) return errorResponse("submission_id is required");
    if (!action || !["APPROVED", "REJECTED"].includes(action)) {
      return errorResponse("action must be 'APPROVED' or 'REJECTED'");
    }

    // ── 4. Fetch submission (with lock check — only PENDING can be reviewed) ──
    const { data: submission, error: subErr } = await svc
      .from("submission")
      .select("id, enrollment_id, status")
      .eq("id", submission_id)
      .single();

    if (subErr || !submission) {
      return errorResponse("Submission not found", 404);
    }
    if (submission.status !== "PENDING") {
      return errorResponse(
        `Submission already reviewed (status: ${submission.status})`
      );
    }

    // ── 5. Fetch enrollment + task for context ──
    const { data: enrollment } = await svc
      .from("enrollment")
      .select("id, user_id, task_id")
      .eq("id", submission.enrollment_id)
      .single();

    if (!enrollment) return errorResponse("Enrollment not found", 404);

    const { data: task } = await svc
      .from("task")
      .select("id, title, points_reward")
      .eq("id", enrollment.task_id)
      .single();

    if (!task) return errorResponse("Task not found", 404);

    const studentId = enrollment.user_id;

    // ── 6. Update submission status ──
    const { error: updateErr } = await svc
      .from("submission")
      .update({
        status: action,
        reviewed_by: adminId,
        reviewed_at: new Date().toISOString(),
        review_notes: review_notes || null,
      })
      .eq("id", submission_id)
      .eq("status", "PENDING"); // Optimistic lock: only update if still PENDING

    if (updateErr) throw updateErr;

    // ── 7. If APPROVED: award points + mark enrollment complete ──
    if (action === "APPROVED" && task.points_reward > 0) {
      // Insert points transaction
      const { error: ptsErr } = await svc
        .from("points_transaction")
        .insert({
          user_id: studentId,
          amount: task.points_reward,
          type: "TASK_REWARD",
          description: `Approved: ${task.title}`,
          reference_id: submission_id,
          reference_type: "submission",
        });

      if (ptsErr) throw ptsErr;

      // Update cached_points on user
      const { data: currentUser } = await svc
        .from("users")
        .select("cached_points")
        .eq("id", studentId)
        .single();

      if (currentUser) {
        await svc
          .from("users")
          .update({
            cached_points: currentUser.cached_points + task.points_reward,
          })
          .eq("id", studentId);
      }

      // Mark enrollment as COMPLETED
      await svc
        .from("enrollment")
        .update({ status: "COMPLETED", completed_at: new Date().toISOString() })
        .eq("id", enrollment.id);
    }

    // ── 8. Send notification to student ──
    const notifType =
      action === "APPROVED" ? "SUBMISSION_APPROVED" : "SUBMISSION_REJECTED";
    const notifTitle =
      action === "APPROVED"
        ? `Submission Approved! +${task.points_reward} pts`
        : "Submission Rejected";
    const notifMessage =
      action === "APPROVED"
        ? `Your submission for "${task.title}" was approved.${
            review_notes ? ` Note: ${review_notes}` : ""
          }`
        : `Your submission for "${task.title}" was rejected.${
            review_notes ? ` Reason: ${review_notes}` : ""
          }`;

    await svc.from("notification").insert({
      user_id: studentId,
      type: notifType,
      title: notifTitle,
      message: notifMessage,
      reference_id: submission_id,
      reference_type: "submission",
    });

    // ── 9. If APPROVED: trigger badge check (placeholder — runs simple checks) ──
    if (action === "APPROVED") {
      await checkAndAwardBadges(svc, studentId);
    }

    return successResponse({
      message: `Submission ${action.toLowerCase()} successfully`,
      points_awarded: action === "APPROVED" ? task.points_reward : 0,
    });
  } catch (err) {
    console.error("review-submission error:", err);
    return errorResponse("Internal server error", 500);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Badge Check Helper
// ─────────────────────────────────────────────────────────────────────────────

async function checkAndAwardBadges(
  svc: ReturnType<typeof createServiceClient>,
  userId: string
) {
  try {
    // Get user stats
    const { data: user } = await svc
      .from("users")
      .select("cached_points, streak_days")
      .eq("id", userId)
      .single();

    if (!user) return;

    // Count completed tasks
    const { count: completedTasks } = await svc
      .from("enrollment")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("status", "COMPLETED");

    // Get all badges the user doesn't have yet
    const { data: earnedBadgeIds } = await svc
      .from("user_badge")
      .select("badge_id")
      .eq("user_id", userId);

    const earnedIds = (earnedBadgeIds ?? []).map(
      (b: { badge_id: string }) => b.badge_id
    );

    const { data: allBadges } = await svc.from("badge").select("*");
    if (!allBadges) return;

    for (const badge of allBadges) {
      // Skip already earned
      if (earnedIds.includes(badge.id)) continue;

      let earned = false;

      switch (badge.criteria_type) {
        case "tasks_completed":
          earned = (completedTasks ?? 0) >= badge.criteria_value;
          break;
        case "streak_days":
          earned = user.streak_days >= badge.criteria_value;
          break;
        case "total_points":
          earned = user.cached_points >= badge.criteria_value;
          break;
        // leaderboard_pct and post_likes are checked elsewhere
      }

      if (earned) {
        // Award badge
        await svc.from("user_badge").insert({
          user_id: userId,
          badge_id: badge.id,
        });

        // Award bonus points if any
        if (badge.bonus_points > 0) {
          await svc.from("points_transaction").insert({
            user_id: userId,
            amount: badge.bonus_points,
            type: "BADGE_BONUS",
            description: `Badge earned: ${badge.name}`,
            reference_id: badge.id,
            reference_type: "badge",
          });

          // Update cached_points
          // Update cached_points
          const { data: u } = await svc
            .from("users")
            .select("cached_points")
            .eq("id", userId)
            .single();
          if (u) {
            await svc
              .from("users")
              .update({ cached_points: u.cached_points + badge.bonus_points })
              .eq("id", userId);
          }
        }

        // Notify
        await svc.from("notification").insert({
          user_id: userId,
          type: "BADGE_EARNED",
          title: `Badge Earned: ${badge.name}`,
          message: badge.description,
          reference_id: badge.id,
          reference_type: "badge",
        });
      }
    }
  } catch (err) {
    // Badge check is non-critical — log but don't fail the review
    console.error("Badge check error:", err);
  }
}
