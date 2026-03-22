// supabase/functions/daily-checkin/index.ts
// ─────────────────────────────────────────────────────────────────────────────
// Daily check-in: one per user per day.
// HARDENED: Uses Postgres RPC for fully atomic operations.
// Streak calculation, points award, and user update all in one transaction.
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

    const { data, error } = await svc.rpc("daily_checkin_atomic", {
      p_user_id: userId,
    });

    if (error) {
      const msg = error.message || "Check-in failed";
      // UNIQUE violation = already checked in
      if (msg.includes("duplicate") || msg.includes("23505") || msg.includes("uq_daily_checkin")) {
        return errorResponse("Already checked in today");
      }
      return errorResponse(msg, 400);
    }

    return successResponse({
      points_earned: data.points_earned,
      streak_days: data.streak_days,
      total_points: data.total_points,
      message: `Day ${data.streak_days} check-in! +${data.points_earned} pts`,
    });
  } catch (err) {
    console.error("daily-checkin error:", err);
    return errorResponse("Internal server error", 500);
  }
});
