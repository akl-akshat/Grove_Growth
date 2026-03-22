// supabase/functions/redeem-reward/index.ts
// ─────────────────────────────────────────────────────────────────────────────
// Redeem a reward using points.
// HARDENED: Uses Postgres RPC with row locks for atomic stock decrement
// and points deduction. No partial state possible.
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

    // ── 3. Call atomic RPC ──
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

    return successResponse({
      redemption_id: data.redemption_id,
      points_spent: data.points_spent,
      remaining_points: data.remaining_points,
      message: "Reward redeemed successfully",
    }, 201);
  } catch (err) {
    console.error("redeem-reward error:", err);
    return errorResponse("Internal server error", 500);
  }
});
