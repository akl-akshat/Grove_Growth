// supabase/functions/daily-checkin/index.ts
// ─────────────────────────────────────────────────────────────────────────────
// Daily check-in: one per user per day.
// Awards streak-based points and updates user streak.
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

// Streak-based points: longer streaks = more points
function getStreakPoints(streakDays: number): number {
  if (streakDays >= 30) return 50;
  if (streakDays >= 14) return 30;
  if (streakDays >= 7) return 20;
  if (streakDays >= 3) return 15;
  return 10; // base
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

    // ── 2. Check if already checked in today ──
    const { data: existing } = await svc
      .from("daily_checkin")
      .select("id")
      .eq("user_id", userId)
      .eq("checkin_date", today)
      .maybeSingle();

    if (existing) {
      return errorResponse("Already checked in today");
    }

    // ── 3. Fetch user's last checkin to calculate streak ──
    const { data: user } = await svc
      .from("users")
      .select("last_checkin_date, streak_days, cached_points")
      .eq("id", userId)
      .single();

    if (!user) return errorResponse("User not found", 404);

    // Calculate new streak
    let newStreak = 1;
    if (user.last_checkin_date) {
      const lastDate = new Date(user.last_checkin_date);
      const todayDate = new Date(today);
      const diffMs = todayDate.getTime() - lastDate.getTime();
      const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

      if (diffDays === 1) {
        // Consecutive day: extend streak
        newStreak = user.streak_days + 1;
      }
      // If diffDays > 1: streak resets to 1
      // If diffDays === 0: shouldn't happen (caught above)
    }

    const pointsEarned = getStreakPoints(newStreak);

    // ── 4. Insert daily_checkin ──
    const { error: checkinErr } = await svc.from("daily_checkin").insert({
      user_id: userId,
      checkin_date: today,
      points_earned: pointsEarned,
      streak_count: newStreak,
    });

    if (checkinErr) {
      // Handle race condition (UNIQUE violation)
      if (checkinErr.code === "23505") {
        return errorResponse("Already checked in today");
      }
      throw checkinErr;
    }

    // ── 5. Insert points_transaction ──
    await svc.from("points_transaction").insert({
      user_id: userId,
      amount: pointsEarned,
      type: "DAILY_CHECKIN",
      description: `Day ${newStreak} streak check-in`,
      reference_type: "checkin",
    });

    // ── 6. Update user streak + points + last_checkin_date ──
    await svc
      .from("users")
      .update({
        streak_days: newStreak,
        last_checkin_date: today,
        cached_points: user.cached_points + pointsEarned,
      })
      .eq("id", userId);

    return successResponse({
      points_earned: pointsEarned,
      streak_days: newStreak,
      total_points: user.cached_points + pointsEarned,
      message: `Day ${newStreak} check-in! +${pointsEarned} pts`,
    });
  } catch (err) {
    console.error("daily-checkin error:", err);
    return errorResponse("Internal server error", 500);
  }
});
