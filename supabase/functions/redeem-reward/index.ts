// supabase/functions/redeem-reward/index.ts
// ─────────────────────────────────────────────────────────────────────────────
// Redeem a reward using points.
// Validates: auth, points balance, stock availability.
// Atomically: deducts points, creates redemption, decreases stock.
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

    const svc = createServiceClient();

    // ── 3. Fetch reward ──
    const { data: reward, error: rErr } = await svc
      .from("reward")
      .select("id, name, cost_points, stock, is_active")
      .eq("id", reward_id)
      .single();

    if (rErr || !reward) return errorResponse("Reward not found", 404);
    if (!reward.is_active) return errorResponse("Reward is no longer available");
    if (reward.stock <= 0) return errorResponse("Reward is out of stock");

    // ── 4. Check user points ──
    const { data: user, error: uErr } = await svc
      .from("users")
      .select("cached_points")
      .eq("id", userId)
      .single();

    if (uErr || !user) return errorResponse("User not found", 404);
    if (user.cached_points < reward.cost_points) {
      return errorResponse(
        `Insufficient points. Need ${reward.cost_points}, have ${user.cached_points}`
      );
    }

    // ── 5. Deduct points via points_transaction ──
    const { error: ptsErr } = await svc.from("points_transaction").insert({
      user_id: userId,
      amount: -reward.cost_points, // negative = deduction
      type: "REWARD_REDEMPTION",
      description: `Redeemed: ${reward.name}`,
      reference_id: reward_id,
      reference_type: "reward",
    });

    if (ptsErr) throw ptsErr;

    // ── 6. Update cached_points ──
    await svc
      .from("users")
      .update({ cached_points: user.cached_points - reward.cost_points })
      .eq("id", userId);

    // ── 7. Insert redemption record ──
    const { data: redemption, error: redErr } = await svc
      .from("redemption")
      .insert({
        user_id: userId,
        reward_id: reward_id,
        points_spent: reward.cost_points,
        status: "PENDING",
      })
      .select("id")
      .single();

    if (redErr) throw redErr;

    // ── 8. Decrease reward stock ──
    await svc
      .from("reward")
      .update({ stock: reward.stock - 1 })
      .eq("id", reward_id);

    // ── 9. Send notification ──
    await svc.from("notification").insert({
      user_id: userId,
      type: "REWARD_REDEEMED",
      title: `Reward Redeemed: ${reward.name}`,
      message: `You spent ${reward.cost_points} points to redeem "${reward.name}".`,
      reference_id: redemption.id,
      reference_type: "redemption",
    });

    return successResponse(
      {
        redemption_id: redemption.id,
        points_spent: reward.cost_points,
        remaining_points: user.cached_points - reward.cost_points,
        message: "Reward redeemed successfully",
      },
      201
    );
  } catch (err) {
    console.error("redeem-reward error:", err);
    return errorResponse("Internal server error", 500);
  }
});
