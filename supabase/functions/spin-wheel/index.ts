// supabase/functions/spin-wheel/index.ts
// ─────────────────────────────────────────────────────────────────────────────
// Spin the wheel: one spin per user per day.
// Generates a weighted random prize and awards points if applicable.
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

// ── Prize table (weighted random) ──
// Weights determine probability. Total weight = sum of all weights.
const PRIZES = [
  { label: "10 Coins",      points: 10,  weight: 30 },
  { label: "25 Coins",      points: 25,  weight: 25 },
  { label: "50 Coins",      points: 50,  weight: 15 },
  { label: "100 Coins",     points: 100, weight: 5 },
  { label: "Try Again",     points: 0,   weight: 20 },
  { label: "5 Bonus Coins", points: 5,   weight: 5 },
];

function pickPrize(): (typeof PRIZES)[number] {
  const totalWeight = PRIZES.reduce((sum, p) => sum + p.weight, 0);
  let random = Math.random() * totalWeight;

  for (const prize of PRIZES) {
    random -= prize.weight;
    if (random <= 0) return prize;
  }
  return PRIZES[PRIZES.length - 1]; // fallback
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

    const svc = createServiceClient();
    const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD

    // ── 2. Check if already spun today ──
    const { data: existing } = await svc
      .from("spin_wheel_record")
      .select("id")
      .eq("user_id", userId)
      .eq("spin_date", today)
      .maybeSingle();

    if (existing) {
      return errorResponse("Already spun the wheel today");
    }

    // ── 3. Generate random prize ──
    const prize = pickPrize();

    // ── 4. Insert spin record ──
    const { error: spinErr } = await svc.from("spin_wheel_record").insert({
      user_id: userId,
      points_won: prize.points,
      prize_label: prize.label,
      spin_date: today,
    });

    if (spinErr) {
      if (spinErr.code === "23505") {
        return errorResponse("Already spun the wheel today");
      }
      throw spinErr;
    }

    // ── 5. Award points if applicable ──
    if (prize.points > 0) {
      await svc.from("points_transaction").insert({
        user_id: userId,
        amount: prize.points,
        type: "SPIN_WHEEL",
        description: `Spin wheel: ${prize.label}`,
        reference_type: "spin",
      });

      // Update cached_points
      const { data: user } = await svc
        .from("users")
        .select("cached_points")
        .eq("id", userId)
        .single();

      if (user) {
        await svc
          .from("users")
          .update({ cached_points: user.cached_points + prize.points })
          .eq("id", userId);
      }
    }

    return successResponse({
      prize_label: prize.label,
      points_won: prize.points,
      message:
        prize.points > 0
          ? `You won ${prize.label}! 🎉`
          : "Better luck next time! Try again tomorrow.",
    });
  } catch (err) {
    console.error("spin-wheel error:", err);
    return errorResponse("Internal server error", 500);
  }
});
