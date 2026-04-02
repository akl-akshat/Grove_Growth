// supabase/functions/redeem-reward/index.ts
// ─────────────────────────────────────────────────────────────────────────────
// Redeem a reward using points.
// HARDENED: Uses Postgres RPC with row locks for atomic stock decrement
// and points deduction. No partial state possible.
// UPDATED: Broadcasts REWARD_REQUEST notification to ALL admins after success.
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
    const { reward_id } = await req.json();
    if (!reward_id) return errorResponse("reward_id is required");

    // ── 3. Call atomic RPC (deduct points, create redemption, notify student) ──
    const svc = createServiceClient();

    const { data, error } = await svc.rpc("redeem_reward_atomic", {
      p_user_id: userId,
      p_reward_id: reward_id,
    });

    if (error) {
      const msg = error.message || "Redemption failed";
      const status = msg.includes("not found") ? 404
        : msg.includes("Insufficient") ? 400
        : msg.includes("out of stock") ? 400
        : msg.includes("no longer available") ? 400
        : 400;
      return errorResponse(msg, status);
    }

    // ── 4. Notify ALL admins of the new redemption request ──
    // Non-critical: wrapped in try/catch so a notification failure never
    // causes the redemption itself to fail.
    try {
      // Fetch student name, reward name, and admin IDs in parallel
      const [studentRes, rewardRes, adminsRes] = await Promise.all([
        svc.from("users").select("full_name").eq("id", userId).single(),
        svc.from("reward").select("name").eq("id", reward_id).single(),
        svc.from("users").select("id").eq("role", "ADMIN"),
      ]);

      const studentName =
        (studentRes.data as { full_name?: string } | null)?.full_name ??
        "A student";
      const rewardName =
        (rewardRes.data as { name?: string } | null)?.name ?? "a reward";
      const admins = (adminsRes.data ?? []) as { id: string }[];

      if (admins.length > 0) {
        const adminNotifications = admins.map((admin) => ({
          user_id: admin.id,
          type: "REWARD_REQUEST",
          title: "New Reward Redemption Request",
          message: `${studentName} requested "${rewardName}"`,
          reference_id: data.redemption_id,
          reference_type: "redemption",
        }));

        const { error: notifError } = await svc
          .from("notification")
          .insert(adminNotifications);

        if (notifError) {
          console.warn("Admin notification insert failed:", notifError.message);
        }
      }
    } catch (notifErr) {
      console.warn("Failed to send admin notifications:", notifErr);
    }

    // ── 5. Return success ──
    return successResponse(
      {
        redemption_id: data.redemption_id,
        points_spent: data.points_spent,
        remaining_points: data.remaining_points,
        message: "Reward redeemed successfully. Pending admin approval.",
      },
      201,
    );
  } catch (err) {
    console.error("redeem-reward error:", err);
    return errorResponse("Internal server error", 500);
  }
});
