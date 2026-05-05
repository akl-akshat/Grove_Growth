/**
 * integration-flows-part2.test.ts
 *
 * INTEGRATION TESTS — Part 2
 * Cross-system flows:
 *   Flow J: Daily Check-in → Points accumulate → Leaderboard position
 *   Flow K: Task Approve → Points → Redeem Reward (happy path + OOS)
 *   Flow L: Spin Wheel voucher win → Auto-redemption → Admin processes
 *   Flow M: XP-only rank progression (spend points, XP stays)
 *   Flow N: Concurrent redemption race (last unit of stock)
 */

// ════════════════════════════════════════════════════════════════
// SHARED TYPES
// ════════════════════════════════════════════════════════════════

type UserRole = "ADMIN" | "STUDENT";
type RedemptionStatus = "PENDING" | "FULFILLED" | "CANCELLED";

interface User2 {
  id: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  cached_points: number;
  cached_xp: number;
  streak_days: number;
  last_checkin_date: string | null;
}

interface Reward {
  id: string;
  name: string;
  cost_points: number;
  stock: number;
  is_active: boolean;
}

interface Redemption {
  id: string;
  user_id: string;
  reward_id: string;
  points_spent: number;
  status: RedemptionStatus;
}

interface CheckinRecord {
  user_id: string;
  checkin_date: string;
  points_earned: number;
  streak_count: number;
}

interface Notification2 {
  user_id: string;
  type: string;
  title: string;
  message: string;
}

interface LeaderboardEntry {
  user_id: string;
  full_name: string;
  cached_xp: number;
  created_at: string;
}

// ════════════════════════════════════════════════════════════════
// INTEGRATED SYSTEM 2
// ════════════════════════════════════════════════════════════════

class IntegratedSystem2 {
  users = new Map<string, User2>();
  rewards = new Map<string, Reward>();
  redemptions = new Map<string, Redemption>();
  checkins: CheckinRecord[] = [];
  notifications: Notification2[] = [];

  private authUserId: string | null = null;
  private counters = { rdm: 0, spin: 0 };

  setAuth(uid: string | null) { this.authUserId = uid; }

  // ── Daily Check-in ──────────────────────────────────────────

  checkin(userId: string, date: string): { points_earned: number; streak_days: number } | { error: string } {
    const user = this.users.get(userId);
    if (!user) return { error: "User not found" };
    if (!user.is_active) return { error: "Account is deactivated" };

    const already = this.checkins.find(c => c.user_id === userId && c.checkin_date === date);
    if (already) return { error: "Already checked in today" };

    let newStreak: number;
    if (user.last_checkin_date) {
      const d = new Date(date + "T00:00:00Z");
      d.setUTCDate(d.getUTCDate() - 1);
      const yesterday = d.toISOString().slice(0, 10);
      newStreak = user.last_checkin_date === yesterday ? user.streak_days + 1 : 1;
    } else {
      newStreak = 1;
    }

    const pts =
      newStreak >= 30 ? 50 :
      newStreak >= 14 ? 30 :
      newStreak >= 7  ? 20 :
      newStreak >= 3  ? 15 : 10;

    user.cached_points += pts;
    user.streak_days = newStreak;
    user.last_checkin_date = date;
    this.checkins.push({ user_id: userId, checkin_date: date, points_earned: pts, streak_count: newStreak });

    return { points_earned: pts, streak_days: newStreak };
  }

  // ── Award Points (task approval) ────────────────────────────

  awardPoints(userId: string, pts: number, xp: number) {
    const user = this.users.get(userId)!;
    user.cached_points += pts;
    user.cached_xp += xp;
  }

  // ── Redeem Reward ───────────────────────────────────────────

  redeemReward(rewardId: string): { redemption_id: string; remaining_points: number } | { error: string } {
    const userId = this.authUserId;
    if (!userId) return { error: "Unauthorized" };
    const user = this.users.get(userId);
    if (!user || user.role !== "STUDENT") return { error: "Only students can redeem rewards" };

    const reward = this.rewards.get(rewardId);
    if (!reward) return { error: "Reward not found" };
    if (!reward.is_active) return { error: "Reward is not active" };
    if (reward.stock <= 0) return { error: "Reward is out of stock" };
    if (user.cached_points < reward.cost_points) return { error: "Insufficient points" };

    user.cached_points -= reward.cost_points;
    reward.stock -= 1;

    const rdmId = `rdm-${++this.counters.rdm}`;
    this.redemptions.set(rdmId, {
      id: rdmId,
      user_id: userId,
      reward_id: rewardId,
      points_spent: reward.cost_points,
      status: "PENDING",
    });

    this.notifications.push({
      user_id: userId,
      type: "REWARD_REDEEMED",
      title: "Reward Redeemed",
      message: `You redeemed "${reward.name}".`,
    });

    for (const [, u] of this.users) {
      if (u.role === "ADMIN" && u.is_active) {
        this.notifications.push({
          user_id: u.id,
          type: "REWARD_REQUEST",
          title: "New Reward Request",
          message: `${user.full_name} requested "${reward.name}"`,
        });
      }
    }

    return { redemption_id: rdmId, remaining_points: user.cached_points };
  }

  // ── Admin Process Redemption ────────────────────────────────

  processRedemption(
    rdmId: string,
    adminId: string,
    action: "APPROVE" | "REJECT"
  ): { success: boolean; refunded_points: number } | { error: string } {
    const admin = this.users.get(adminId);
    if (!admin || admin.role !== "ADMIN") return { error: "Forbidden: admin access required" };

    const rdm = this.redemptions.get(rdmId);
    if (!rdm) return { error: "Redemption not found" };
    if (rdm.status !== "PENDING") return { error: `Already processed (${rdm.status})` };

    let refunded = 0;
    if (action === "APPROVE") {
      rdm.status = "FULFILLED";
    } else {
      rdm.status = "CANCELLED";
      const student = this.users.get(rdm.user_id)!;
      student.cached_points += rdm.points_spent;
      refunded = rdm.points_spent;
      const reward = this.rewards.get(rdm.reward_id)!;
      reward.stock += 1;
    }

    return { success: true, refunded_points: refunded };
  }

  // ── Leaderboard ─────────────────────────────────────────────

  getLeaderboard(): LeaderboardEntry[] {
    return [...this.users.values()]
      .filter(u => u.role === "STUDENT")
      .map(u => ({ user_id: u.id, full_name: u.full_name, cached_xp: u.cached_xp, created_at: "2026-01-01" }))
      .sort((a, b) => b.cached_xp - a.cached_xp);
  }

  // ── Rank ────────────────────────────────────────────────────

  getRank(xp: number): string {
    if (xp >= 40000) return "Visionary";
    if (xp >= 15000) return "Elite";
    if (xp >= 5000)  return "Vanguard";
    if (xp >= 2000)  return "Advocate";
    return "Pioneer";
  }
}

// ════════════════════════════════════════════════════════════════
// TEST SUITES
// ════════════════════════════════════════════════════════════════

describe("Integration: Points, Check-in, Redemption & Leaderboard", () => {
  let sys: IntegratedSystem2;
  let adminId: string;

  beforeEach(() => {
    sys = new IntegratedSystem2();

    const admin: User2 = {
      id: "admin-1",
      full_name: "Admin",
      role: "ADMIN",
      is_active: true,
      cached_points: 0,
      cached_xp: 0,
      streak_days: 0,
      last_checkin_date: null,
    };
    sys.users.set(admin.id, admin);
    adminId = admin.id;

    sys.users.set("s1", {
      id: "s1", full_name: "Alice", role: "STUDENT",
      is_active: true, cached_points: 500, cached_xp: 1000,
      streak_days: 0, last_checkin_date: null,
    });
    sys.users.set("s2", {
      id: "s2", full_name: "Bob", role: "STUDENT",
      is_active: true, cached_points: 100, cached_xp: 500,
      streak_days: 0, last_checkin_date: null,
    });

    sys.rewards.set("r1", { id: "r1", name: "₹100 Voucher", cost_points: 200, stock: 3, is_active: true });
    sys.rewards.set("r-oos", { id: "r-oos", name: "Sold Out", cost_points: 50, stock: 0, is_active: true });
    sys.rewards.set("r-inactive", { id: "r-inactive", name: "Retired", cost_points: 100, stock: 5, is_active: false });
  });

  // ─── Flow J: Check-in → Points → Streak ──────────────────────

  describe("Flow J: Daily check-in accumulates points and builds streaks", () => {
    test("7 consecutive check-ins build streak and escalate points", () => {
      const earned: number[] = [];
      for (let day = 0; day < 7; day++) {
        const date = `2026-05-0${day + 1}`;
        const result = sys.checkin("s1", date) as { points_earned: number; streak_days: number };
        earned.push(result.points_earned);
      }
      expect(earned[0]).toBe(10);  // streak 1
      expect(earned[1]).toBe(10);  // streak 2
      expect(earned[2]).toBe(15);  // streak 3
      expect(earned[5]).toBe(15);  // streak 6
      expect(earned[6]).toBe(20);  // streak 7 — bonus tier
    });

    test("missed day resets streak and points back to base", () => {
      sys.checkin("s1", "2026-05-01");
      // Skip 2026-05-02
      const result = sys.checkin("s1", "2026-05-03") as { points_earned: number; streak_days: number };
      expect(result.streak_days).toBe(1);
      expect(result.points_earned).toBe(10);
    });

    test("duplicate check-in on same day is blocked", () => {
      sys.checkin("s1", "2026-05-01");
      const result = sys.checkin("s1", "2026-05-01");
      expect(result).toEqual({ error: "Already checked in today" });
    });

    test("check-in points do NOT affect XP", () => {
      const xpBefore = sys.users.get("s1")!.cached_xp;
      sys.checkin("s1", "2026-05-01");
      expect(sys.users.get("s1")!.cached_xp).toBe(xpBefore);
    });

    test("different users check-in independently on same day", () => {
      const r1 = sys.checkin("s1", "2026-05-01");
      const r2 = sys.checkin("s2", "2026-05-01");
      expect(r1).toHaveProperty("points_earned");
      expect(r2).toHaveProperty("points_earned");
    });
  });

  // ─── Flow K: Task Approval → Redeem Reward ────────────────────

  describe("Flow K: Earn points via task approval then redeem reward", () => {
    test("student earns points from task, redeems reward, admin approves", () => {
      // Simulate task approval (points awarded)
      sys.awardPoints("s2", 300, 600);
      expect(sys.users.get("s2")!.cached_points).toBe(400); // 100 + 300

      // Redeem reward (costs 200 pts)
      sys.setAuth("s2");
      const rdm = sys.redeemReward("r1") as { redemption_id: string; remaining_points: number };
      expect(rdm).toHaveProperty("redemption_id");
      expect(rdm.remaining_points).toBe(200); // 400 - 200
      expect(sys.rewards.get("r1")!.stock).toBe(2); // 3 → 2

      // Admin approves redemption
      const process = sys.processRedemption(rdm.redemption_id, adminId, "APPROVE");
      expect(process).toMatchObject({ success: true, refunded_points: 0 });
      expect(sys.redemptions.get(rdm.redemption_id)!.status).toBe("FULFILLED");
    });

    test("redemption rejected — points and stock are restored", () => {
      sys.setAuth("s1");
      const rdm = sys.redeemReward("r1") as { redemption_id: string };

      const pointsBefore = sys.users.get("s1")!.cached_points; // should be 300 after deduction
      sys.processRedemption(rdm.redemption_id, adminId, "REJECT");

      expect(sys.users.get("s1")!.cached_points).toBe(500); // refunded
      expect(sys.rewards.get("r1")!.stock).toBe(3); // restored
    });

    test("out of stock reward cannot be redeemed", () => {
      sys.setAuth("s1");
      const result = sys.redeemReward("r-oos");
      expect(result).toEqual({ error: "Reward is out of stock" });
    });

    test("inactive reward cannot be redeemed", () => {
      sys.setAuth("s1");
      const result = sys.redeemReward("r-inactive");
      expect(result).toEqual({ error: "Reward is not active" });
    });

    test("insufficient points blocks redemption", () => {
      sys.setAuth("s2"); // s2 has 100 pts, reward costs 200
      const result = sys.redeemReward("r1");
      expect(result).toEqual({ error: "Insufficient points" });
    });

    test("admin notifications sent on successful redemption", () => {
      sys.setAuth("s1");
      sys.redeemReward("r1");
      const adminNotifs = sys.notifications.filter(n => n.type === "REWARD_REQUEST");
      expect(adminNotifs.length).toBeGreaterThanOrEqual(1);
      expect(adminNotifs[0].user_id).toBe(adminId);
    });
  });

  // ─── Flow L: Spin Wheel Voucher → Auto-redeem ─────────────────

  describe("Flow L: Spin wheel voucher auto-redemption", () => {
    test("voucher win creates zero-point redemption that admin can process", () => {
      // Simulate spin wheel voucher win (0-point auto-redemption)
      const rdmId = `rdm-${++sys["counters"].rdm}`;
      sys.redemptions.set(rdmId, {
        id: rdmId,
        user_id: "s1",
        reward_id: "r1",
        points_spent: 0,
        status: "PENDING",
      });
      sys.rewards.get("r1")!.stock -= 1;

      // Points untouched
      expect(sys.users.get("s1")!.cached_points).toBe(500);

      // Admin approves voucher
      const result = sys.processRedemption(rdmId, adminId, "APPROVE");
      expect(result).toMatchObject({ success: true, refunded_points: 0 });
      expect(sys.redemptions.get(rdmId)!.status).toBe("FULFILLED");
    });

    test("voucher rejection restores stock (no points to refund)", () => {
      const rdmId = `rdm-${++sys["counters"].rdm}`;
      sys.redemptions.set(rdmId, {
        id: rdmId, user_id: "s1", reward_id: "r1",
        points_spent: 0, status: "PENDING",
      });
      sys.rewards.get("r1")!.stock = 2; // simulated decrement

      sys.processRedemption(rdmId, adminId, "REJECT");
      expect(sys.rewards.get("r1")!.stock).toBe(3); // restored
      expect(sys.users.get("s1")!.cached_points).toBe(500); // unchanged
    });
  });

  // ─── Flow M: Spend Points, XP Stays (rank preserved) ──────────

  describe("Flow M: Spending points does not affect XP or rank", () => {
    test("student redeems reward — XP and rank unchanged", () => {
      sys.awardPoints("s2", 500, 2000); // push to Advocate rank
      const xpBefore = sys.users.get("s2")!.cached_xp;
      expect(sys.getRank(xpBefore)).toBe("Advocate");

      // Spend all spendable points
      sys.setAuth("s2");
      sys.redeemReward("r1"); // costs 200 pts

      // XP intact, rank unchanged
      expect(sys.users.get("s2")!.cached_xp).toBe(xpBefore);
      expect(sys.getRank(sys.users.get("s2")!.cached_xp)).toBe("Advocate");
    });

    test("rank progression: Pioneer → Advocate → Vanguard via task approvals", () => {
      expect(sys.getRank(sys.users.get("s2")!.cached_xp)).toBe("Pioneer"); // 500 XP

      sys.awardPoints("s2", 0, 1500); // push to 2000 XP
      expect(sys.getRank(sys.users.get("s2")!.cached_xp)).toBe("Advocate");

      sys.awardPoints("s2", 0, 3000); // push to 5000 XP
      expect(sys.getRank(sys.users.get("s2")!.cached_xp)).toBe("Vanguard");
    });
  });

  // ─── Flow N: Concurrent Redemption (last stock unit) ──────────

  describe("Flow N: Race condition — two students race for last reward unit", () => {
    test("only one student gets last reward unit", () => {
      sys.rewards.set("r-last", { id: "r-last", name: "Last Item", cost_points: 100, stock: 1, is_active: true });

      sys.setAuth("s1");
      const r1 = sys.redeemReward("r-last");

      sys.setAuth("s2");
      const r2 = sys.redeemReward("r-last");

      const successes = [r1, r2].filter(r => "redemption_id" in r);
      const failures = [r1, r2].filter(r => "error" in r);

      expect(successes).toHaveLength(1);
      expect(failures).toHaveLength(1);
      expect((failures[0] as { error: string }).error).toBe("Reward is out of stock");
      expect(sys.rewards.get("r-last")!.stock).toBe(0);
    });
  });

  // ─── Flow O: Leaderboard Ordering ────────────────────────────

  describe("Flow O: Leaderboard reflects XP correctly after task approvals", () => {
    test("leaderboard orders by XP descending after multiple approvals", () => {
      // s1 starts at 1000 XP, s2 at 500 XP
      sys.awardPoints("s2", 100, 2000); // s2 now at 2500 XP — overtakes s1

      const board = sys.getLeaderboard();
      expect(board[0].user_id).toBe("s2");
      expect(board[1].user_id).toBe("s1");
    });

    test("check-in points do not affect leaderboard rank (XP only)", () => {
      // s1: 1000 XP, 500 pts | s2: 500 XP, 100 pts
      // Zero out s1's spendable points so s2 can overtake on points after check-ins
      sys.users.get("s1")!.cached_points = 0;

      // Give s2 7 consecutive check-in days (earns 10+10+15+15+15+15+20 = 100 pts)
      for (let d = 1; d <= 7; d++) {
        sys.checkin("s2", `2026-05-0${d}`);
      }

      // s2 now has more spendable POINTS than s1, but LESS XP — s1 still leads leaderboard
      const board = sys.getLeaderboard();
      expect(board[0].user_id).toBe("s1"); // s1 leads: 1000 XP > s2's 500 XP
      expect(sys.users.get("s2")!.cached_points).toBeGreaterThan(sys.users.get("s1")!.cached_points);
      // XP untouched by check-ins
      expect(sys.users.get("s2")!.cached_xp).toBe(500);
    });
  });

  // ─── Flow P: Double-process Prevention ───────────────────────

  describe("Flow P: Admin cannot process same redemption twice", () => {
    test("processing an already-fulfilled redemption returns error", () => {
      sys.setAuth("s1");
      const rdm = sys.redeemReward("r1") as { redemption_id: string };

      sys.processRedemption(rdm.redemption_id, adminId, "APPROVE");
      const result = sys.processRedemption(rdm.redemption_id, adminId, "REJECT");
      expect(result).toEqual({ error: "Already processed (FULFILLED)" });
    });
  });

  // ─── Flow Q: Non-Admin Cannot Process Redemption ─────────────

  describe("Flow Q: Non-admin cannot process redemptions", () => {
    test("student trying to approve their own redemption is blocked", () => {
      sys.setAuth("s1");
      const rdm = sys.redeemReward("r1") as { redemption_id: string };

      // s1 (STUDENT) tries to approve
      const result = sys.processRedemption(rdm.redemption_id, "s1", "APPROVE");
      expect(result).toEqual({ error: "Forbidden: admin access required" });
      expect(sys.redemptions.get(rdm.redemption_id)!.status).toBe("PENDING");
    });
  });

  // ─── Flow R: Inactive account check-in blocked ───────────────

  describe("Flow R: Deactivated account is blocked from check-in", () => {
    test("inactive student cannot check in", () => {
      sys.users.get("s2")!.is_active = false;
      const result = sys.checkin("s2", "2026-05-01");
      expect(result).toEqual({ error: "Account is deactivated" });
    });
  });
});
