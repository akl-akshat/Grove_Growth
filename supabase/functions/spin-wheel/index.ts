// supabase/functions/spin-wheel/index.ts
// ─────────────────────────────────────────────────────────────────────────────
// Spin the wheel: one spin per user per day.
// HARDENED: Uses Postgres RPC for fully atomic operations.
// Random prize generation happens server-side in Postgres.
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

    // ── 2. Call atomic RPC ──
    const svc = createServiceClient();

    // ── Implicit Daily Check-in ──
    // We attempt to check the user in. If they already checked in today, 
    // it will fail with a unique constraint error, which we simply ignore.
    await svc.rpc("daily_checkin_atomic", {
      p_user_id: userId,
    });

    const { data, error } = await svc.rpc("spin_wheel_atomic", {
      p_user_id: userId,
    });

    if (error) {
      const msg = error.message || "Spin failed";
      if (msg.includes("duplicate") || msg.includes("23505") || msg.includes("uq_spin_per_day")) {
        return errorResponse("Already spun the wheel today");
      }
      return errorResponse(msg, 400);
    }

    return successResponse({
      prize_label: data.prize_label,
      points_won: data.points_won,
      message: data.points_won > 0
        ? `You won ${data.prize_label}! 🎉`
        : "Better luck next time! Try again tomorrow.",
    });
  } catch (err) {
    console.error("spin-wheel error:", err);
    return errorResponse("Internal server error", 500);
  }
});
