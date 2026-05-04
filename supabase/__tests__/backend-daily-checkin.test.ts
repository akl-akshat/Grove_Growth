/**
 * __tests__/backend-daily-checkin.test.ts
 *
 * BACKEND TEST SUITE: daily_checkin_atomic() RPC + Streak System
 * Validates the daily check-in logic from migration 005_atomic_operations.sql.
 *
 * Streak-scaled points table (from migration 005):
 *   streak ≥ 30 days → 50 pts
 *   streak ≥ 14 days → 30 pts
 *   streak ≥  7 days → 20 pts
 *   streak ≥  3 days → 15 pts
 *   else              → 10 pts
 *
 * RPC enforces:
 *   1. Authentication (user must exist)
 *   2. One check-in per user per calendar day (UNIQUE constraint)
 *   3. Streak calculation: consecutive days increment, else reset to 1
 *   4. Points awarded atomically (DAILY_CHECKIN type, never modifies XP)
 *   5. User's streak_days and last_checkin_date are updated
 */

// ═══════════════════════════════════════════════════════════════
// SIMULATED BACKEND
// ═══════════════════════════════════════════════════════════════

interface CheckinUser {
  id: string;
  cached_points: number;
  cached_xp: number;
  streak_days: number;
  last_checkin_date: string | null; // ISO date "YYYY-MM-DD"
  is_active: boolean;
}

interface DailyCheckinRecord {
  id: string;
  user_id: string;
  checkin_date: string;
  points_earned: number;
  streak_count: number;
}

interface PointsTransaction {
  id: string;
  user_id: string;
  amount: number;
  type: string;
  description: string;
}

class DailyCheckinRPC {
  users: Map<string, CheckinUser> = new Map();
  checkins: DailyCheckinRecord[] = [];
  transactions: PointsTransaction[] = [];
  private counter = 0;

  /** Mirrors daily_checkin_atomic() from migration 005. */
  dailyCheckinAtomic(
    userId: string,
    todayDate: string // "YYYY-MM-DD" — injected for testability
  ):
    | { success: true; points_earned: number; streak_days: number; total_points: number }
    | { error: string } {
    const user = this.users.get(userId);
    if (!user) return { error: "User not found" };
    if (!user.is_active) return { error: "Account is deactivated" };

    // UNIQUE constraint: one check-in per user per day
    const existingToday = this.checkins.find(
      (c) => c.user_id === userId && c.checkin_date === todayDate
    );
    if (existingToday) {
      return { error: "Already checked in today" };
    }

    // ── Streak calculation ──
    let newStreak: number;
    if (user.last_checkin_date !== null) {
      const yesterday = this.addDays(todayDate, -1);
      if (user.last_checkin_date === yesterday) {
        newStreak = user.streak_days + 1; // consecutive
      } else {
        newStreak = 1; // gap → reset
      }
    } else {
      newStreak = 1; // first ever check-in
    }

    // ── Streak-scaled points ──
    const ptsEarned = this.calculatePoints(newStreak);

    // ── Insert checkin record (simulates UNIQUE violation on duplicate) ──
    const checkinId = `checkin-${++this.counter}`;
    this.checkins.push({
      id: checkinId,
      user_id: userId,
      checkin_date: todayDate,
      points_earned: ptsEarned,
      streak_count: newStreak,
    });

    // ── Award points (DAILY_CHECKIN — never modifies cached_xp) ──
    const txId = `tx-${++this.counter}`;
    this.transactions.push({
      id: txId,
      user_id: userId,
      amount: ptsEarned,
      type: "DAILY_CHECKIN",
      description: `Day ${newStreak} streak check-in`,
    });

    user.cached_points += ptsEarned;
    // XP is NOT touched by DAILY_CHECKIN
    user.streak_days = newStreak;
    user.last_checkin_date = todayDate;

    return {
      success: true,
      points_earned: ptsEarned,
      streak_days: newStreak,
      total_points: user.cached_points,
    };
  }

  private calculatePoints(streak: number): number {
    if (streak >= 30) return 50;
    if (streak >= 14) return 30;
    if (streak >= 7) return 20;
    if (streak >= 3) return 15;
    return 10;
  }

  private addDays(dateStr: string, days: number): string {
    const d = new Date(dateStr + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }
}

// ═══════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITES
// ═══════════════════════════════════════════════════════════════

describe("Backend Daily Check-in RPC (migration 005)", () => {
  let rpc: DailyCheckinRPC;
  const BASE_DATE = "2026-05-01";

  beforeEach(() => {
    rpc = new DailyCheckinRPC();
    rpc.users.set("s1", {
      id: "s1",
      cached_points: 0,
      cached_xp: 500,
      streak_days: 0,
      last_checkin_date: null,
      is_active: true,
    });
    rpc.users.set("s2", {
      id: "s2",
      cached_points: 200,
      cached_xp: 1000,
      streak_days: 6, // day before hitting 7-day bonus
      last_checkin_date: addDays(BASE_DATE, -1),
      is_active: true,
    });
    rpc.users.set("inactive", {
      id: "inactive",
      cached_points: 0,
      cached_xp: 0,
      streak_days: 0,
      last_checkin_date: null,
      is_active: false,
    });
  });

  // ─── Authentication / User Validation ────────────────────────

  describe("User validation", () => {
    test("nonexistent user → User not found", () => {
      expect(rpc.dailyCheckinAtomic("ghost", BASE_DATE)).toEqual({ error: "User not found" });
    });

    test("inactive user → Account is deactivated", () => {
      expect(rpc.dailyCheckinAtomic("inactive", BASE_DATE)).toEqual({
        error: "Account is deactivated",
      });
    });
  });

  // ─── Duplicate Prevention (UNIQUE constraint) ─────────────────

  describe("One check-in per day enforcement", () => {
    test("second check-in same day → Already checked in today", () => {
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      const result = rpc.dailyCheckinAtomic("s1", BASE_DATE);
      expect(result).toEqual({ error: "Already checked in today" });
    });

    test("check-in on next day succeeds after today's check-in", () => {
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      const result = rpc.dailyCheckinAtomic("s1", addDays(BASE_DATE, 1));
      expect(result).toHaveProperty("success", true);
    });

    test("only one checkin record created on duplicate attempt", () => {
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      rpc.dailyCheckinAtomic("s1", BASE_DATE); // duplicate
      const userCheckins = rpc.checkins.filter((c) => c.user_id === "s1");
      expect(userCheckins).toHaveLength(1);
    });

    test("two different users can check in on the same day", () => {
      const r1 = rpc.dailyCheckinAtomic("s1", BASE_DATE);
      const r2 = rpc.dailyCheckinAtomic("s2", BASE_DATE);
      expect(r1).toHaveProperty("success", true);
      expect(r2).toHaveProperty("success", true);
    });
  });

  // ─── Streak Calculation ───────────────────────────────────────

  describe("Streak calculation logic", () => {
    test("first ever check-in → streak = 1", () => {
      const result = rpc.dailyCheckinAtomic("s1", BASE_DATE) as {
        streak_days: number;
      };
      expect(result.streak_days).toBe(1);
    });

    test("consecutive day check-in → streak increments", () => {
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      const result = rpc.dailyCheckinAtomic("s1", addDays(BASE_DATE, 1)) as {
        streak_days: number;
      };
      expect(result.streak_days).toBe(2);
    });

    test("2-day gap resets streak to 1", () => {
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      const result = rpc.dailyCheckinAtomic("s1", addDays(BASE_DATE, 2)) as {
        streak_days: number;
      };
      expect(result.streak_days).toBe(1); // reset
    });

    test("7-day gap resets streak to 1", () => {
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      const result = rpc.dailyCheckinAtomic("s1", addDays(BASE_DATE, 7)) as {
        streak_days: number;
      };
      expect(result.streak_days).toBe(1);
    });

    test("user with streak=6 checking in on day 7 → streak becomes 7", () => {
      // s2 already has streak=6 and last_checkin = BASE_DATE - 1
      const result = rpc.dailyCheckinAtomic("s2", BASE_DATE) as { streak_days: number };
      expect(result.streak_days).toBe(7);
    });

    test("user with streak=29 checking in on day 30 → streak becomes 30", () => {
      rpc.users.set("s-long", {
        id: "s-long",
        cached_points: 1000,
        cached_xp: 2000,
        streak_days: 29,
        last_checkin_date: addDays(BASE_DATE, -1),
        is_active: true,
      });
      const result = rpc.dailyCheckinAtomic("s-long", BASE_DATE) as { streak_days: number };
      expect(result.streak_days).toBe(30);
    });

    test("last_checkin_date is updated after successful check-in", () => {
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      expect(rpc.users.get("s1")!.last_checkin_date).toBe(BASE_DATE);
    });
  });

  // ─── Points Scaling ───────────────────────────────────────────

  describe("Streak-scaled points (migration 005 formula)", () => {
    test("streak 1 → 10 pts", () => {
      const result = rpc.dailyCheckinAtomic("s1", BASE_DATE) as { points_earned: number };
      expect(result.points_earned).toBe(10);
    });

    test("streak 2 → 10 pts", () => {
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      const result = rpc.dailyCheckinAtomic("s1", addDays(BASE_DATE, 1)) as {
        points_earned: number;
      };
      expect(result.points_earned).toBe(10);
    });

    test("streak 3 → 15 pts (first bonus tier)", () => {
      rpc.users.set("s-streak3", {
        id: "s-streak3",
        cached_points: 0,
        cached_xp: 0,
        streak_days: 2,
        last_checkin_date: addDays(BASE_DATE, -1),
        is_active: true,
      });
      const result = rpc.dailyCheckinAtomic("s-streak3", BASE_DATE) as {
        points_earned: number;
      };
      expect(result.points_earned).toBe(15);
    });

    test("streak 7 → 20 pts", () => {
      const result = rpc.dailyCheckinAtomic("s2", BASE_DATE) as { points_earned: number };
      expect(result.points_earned).toBe(20); // s2 had streak=6, now 7
    });

    test("streak 14 → 30 pts", () => {
      rpc.users.set("s-streak14", {
        id: "s-streak14",
        cached_points: 0,
        cached_xp: 0,
        streak_days: 13,
        last_checkin_date: addDays(BASE_DATE, -1),
        is_active: true,
      });
      const result = rpc.dailyCheckinAtomic("s-streak14", BASE_DATE) as {
        points_earned: number;
      };
      expect(result.points_earned).toBe(30);
    });

    test("streak 30 → 50 pts (max tier)", () => {
      rpc.users.set("s-streak30", {
        id: "s-streak30",
        cached_points: 0,
        cached_xp: 0,
        streak_days: 29,
        last_checkin_date: addDays(BASE_DATE, -1),
        is_active: true,
      });
      const result = rpc.dailyCheckinAtomic("s-streak30", BASE_DATE) as {
        points_earned: number;
      };
      expect(result.points_earned).toBe(50);
    });

    test("streak 100 → still 50 pts (max tier doesn't overflow)", () => {
      rpc.users.set("s-streak100", {
        id: "s-streak100",
        cached_points: 0,
        cached_xp: 0,
        streak_days: 99,
        last_checkin_date: addDays(BASE_DATE, -1),
        is_active: true,
      });
      const result = rpc.dailyCheckinAtomic("s-streak100", BASE_DATE) as {
        points_earned: number;
      };
      expect(result.points_earned).toBe(50);
    });
  });

  // ─── Points & XP Independence ─────────────────────────────────

  describe("Points awarded, XP untouched (DAILY_CHECKIN type)", () => {
    test("cached_points increases by points_earned", () => {
      const before = rpc.users.get("s1")!.cached_points; // 0
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      const after = rpc.users.get("s1")!.cached_points;
      expect(after - before).toBe(10);
    });

    test("cached_xp is NEVER modified by daily check-in", () => {
      const xpBefore = rpc.users.get("s1")!.cached_xp; // 500
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      expect(rpc.users.get("s1")!.cached_xp).toBe(xpBefore); // unchanged
    });

    test("transaction type is DAILY_CHECKIN (not TASK_REWARD)", () => {
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      const tx = rpc.transactions.find((t) => t.user_id === "s1");
      expect(tx!.type).toBe("DAILY_CHECKIN");
    });

    test("transaction description mentions streak day number", () => {
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      const tx = rpc.transactions.find((t) => t.user_id === "s1");
      expect(tx!.description).toContain("Day 1");
    });

    test("total_points in response matches updated cached_points", () => {
      rpc.users.get("s1")!.cached_points = 300;
      const result = rpc.dailyCheckinAtomic("s1", BASE_DATE) as {
        total_points: number;
        points_earned: number;
      };
      expect(result.total_points).toBe(300 + result.points_earned);
    });
  });

  // ─── Audit Trail ──────────────────────────────────────────────

  describe("Audit trail", () => {
    test("each successful check-in creates one points_transaction record", () => {
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      rpc.dailyCheckinAtomic("s1", addDays(BASE_DATE, 1));
      const userTx = rpc.transactions.filter((t) => t.user_id === "s1");
      expect(userTx).toHaveLength(2);
    });

    test("failed check-in (duplicate) does NOT create a transaction", () => {
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      rpc.dailyCheckinAtomic("s1", BASE_DATE); // duplicate
      const userTx = rpc.transactions.filter((t) => t.user_id === "s1");
      expect(userTx).toHaveLength(1); // only one
    });

    test("checkin record stores correct streak_count and points_earned", () => {
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      const record = rpc.checkins.find((c) => c.user_id === "s1");
      expect(record!.streak_count).toBe(1);
      expect(record!.points_earned).toBe(10);
      expect(record!.checkin_date).toBe(BASE_DATE);
    });
  });

  // ─── Streak Reset Scenarios ───────────────────────────────────

  describe("Streak reset scenarios", () => {
    test("missed one day → streak resets on next check-in", () => {
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      // Skip a day (no check-in on BASE_DATE + 1)
      const result = rpc.dailyCheckinAtomic("s1", addDays(BASE_DATE, 2)) as {
        streak_days: number;
        points_earned: number;
      };
      expect(result.streak_days).toBe(1);
      expect(result.points_earned).toBe(10); // back to base
    });

    test("30-day streak broken → next check-in resets to 1 (loses 50-pt tier)", () => {
      rpc.users.set("s-broken", {
        id: "s-broken",
        cached_points: 500,
        cached_xp: 0,
        streak_days: 30,
        last_checkin_date: addDays(BASE_DATE, -5), // 5 days ago
        is_active: true,
      });
      const result = rpc.dailyCheckinAtomic("s-broken", BASE_DATE) as {
        streak_days: number;
        points_earned: number;
      };
      expect(result.streak_days).toBe(1);
      expect(result.points_earned).toBe(10);
    });

    test("complete journey: 7 consecutive days earns escalating points", () => {
      const pointsEarned: number[] = [];
      for (let day = 0; day < 7; day++) {
        const result = rpc.dailyCheckinAtomic("s1", addDays(BASE_DATE, day)) as {
          points_earned: number;
          streak_days: number;
        };
        pointsEarned.push(result.points_earned);
      }
      // days 1-2: 10pts, days 3-6: 15pts, day 7: 20pts
      expect(pointsEarned[0]).toBe(10); // streak 1
      expect(pointsEarned[1]).toBe(10); // streak 2
      expect(pointsEarned[2]).toBe(15); // streak 3
      expect(pointsEarned[3]).toBe(15); // streak 4
      expect(pointsEarned[4]).toBe(15); // streak 5
      expect(pointsEarned[5]).toBe(15); // streak 6
      expect(pointsEarned[6]).toBe(20); // streak 7 — first 20-pt day
    });
  });

  // ─── Multi-User Isolation ─────────────────────────────────────

  describe("Multi-user isolation", () => {
    test("one user's check-in does not affect another's streak", () => {
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      rpc.dailyCheckinAtomic("s1", addDays(BASE_DATE, 1));

      const s2StrBefore = rpc.users.get("s2")!.streak_days;
      rpc.dailyCheckinAtomic("s2", BASE_DATE);
      const s2StrAfter = rpc.users.get("s2")!.streak_days;

      expect(s2StrAfter).toBe(s2StrBefore + 1); // s2's own streak increment
    });

    test("points of different users are tracked independently", () => {
      rpc.dailyCheckinAtomic("s1", BASE_DATE);
      rpc.dailyCheckinAtomic("s2", BASE_DATE);
      expect(rpc.users.get("s1")!.cached_points).toBe(10);
      expect(rpc.users.get("s2")!.cached_points).toBe(200 + 20); // s2 at streak 7 → 20 pts
    });
  });
});
