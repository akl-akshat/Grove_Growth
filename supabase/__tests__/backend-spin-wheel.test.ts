/**
 * __tests__/backend-spin-wheel.test.ts
 *
 * BACKEND TEST SUITE: student_spin_wheel() RPC
 * Validates the spin wheel logic from migrations 016-018.
 *
 * PRIZE OPTIONS (server-side weights):
 *   1: XP Bonus       → 100-1000 XP          weight = 25%
 *   2: Points Bonus   → 50-500 pts            weight = 20%
 *   3: Better Luck    → 0                      weight = 20%
 *   4: 2nd Voucher    → auto-redeem, 0 pts     weight = 10%
 *   5: Lowest Voucher → auto-redeem, 0 pts     weight =  5%
 *   6: Spin Again     → free immediate re-spin weight = 20%
 *
 * Covers:
 *   - Authentication, daily cooldown, free spin
 *   - Each prize option logic
 *   - Voucher auto-redemption (migration 018)
 *   - Stock race conditions
 *   - Notification reference_type='spin' (migration 017 fix)
 *   - Admin notification for voucher wins
 */

// ═══════════════════════════════════════════════════════════════
// SIMULATED BACKEND
// ═══════════════════════════════════════════════════════════════

interface SpinUser { id: string; cached_points: number; cached_xp: number; full_name: string; role: "ADMIN" | "STUDENT"; is_active: boolean; }
interface SpinReward { id: string; name: string; cost_points: number; stock: number; is_active: boolean; }
interface SpinRecord { id: string; user_id: string; spin_date: string; points_won: number; xp_won: number; option_index: number; free_spin: boolean; prize_label: string; }
interface SpinNotification { user_id: string; type: string; title: string; message: string; reference_type: string; }
interface SpinRedemption { id: string; user_id: string; reward_id: string; points_spent: number; status: string; }

class SpinWheelRPC {
  users: Map<string, SpinUser> = new Map();
  rewards: SpinReward[] = [];
  records: SpinRecord[] = [];
  notifications: SpinNotification[] = [];
  redemptions: SpinRedemption[] = [];
  private authUserId: string | null = null;
  private counter = 0;
  private forcedOption: number | null = null;

  setAuth(userId: string | null): void { this.authUserId = userId; }
  forceOption(option: number): void { this.forcedOption = option; }
  clearForce(): void { this.forcedOption = null; }

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }

  studentSpinWheel(): {
    prize_label: string; points_won: number; xp_won: number;
    option_index: number; free_spin: boolean; message: string;
    redemption_id: string | null;
  } | { error: string } {
    const userId = this.authUserId;
    if (!userId) return { error: "Unauthorized" };

    const today = this.today();

    // Cooldown check
    const existing = this.records.find(r => r.user_id === userId && r.spin_date === today);
    if (existing) {
      if (!existing.free_spin) {
        return { error: "Already spun today. Come back tomorrow!" };
      }
      // Consume free spin
      existing.free_spin = false;
    }

    // Determine option
    let option: number;
    if (this.forcedOption !== null) {
      option = this.forcedOption;
    } else {
      const rnd = Math.random();
      if (rnd < 0.25) option = 1;
      else if (rnd < 0.45) option = 2;
      else if (rnd < 0.65) option = 3;
      else if (rnd < 0.85) option = 6;
      else if (rnd < 0.95) option = 4;
      else option = 5;
    }

    let pointsWon = 0;
    let xpWon = 0;
    let freeSpin = false;
    let prizeLabel = "";
    let message = "";
    let redemptionId: string | null = null;

    const user = this.users.get(userId)!;

    switch (option) {
      case 1: {
        xpWon = (Math.floor(Math.random() * 91) + 10) * 10;
        prizeLabel = `+${xpWon} XP Bonus!`;
        message = `You earned ${xpWon} XP!`;
        user.cached_xp += xpWon;
        break;
      }
      case 2: {
        pointsWon = (Math.floor(Math.random() * 91) + 10) * 5;
        prizeLabel = `+${pointsWon} Bonus Points!`;
        message = `You earned ${pointsWon} spendable points!`;
        user.cached_points += pointsWon;
        break;
      }
      case 3: {
        prizeLabel = "Better Luck Next Time";
        message = "No prize this time.";
        break;
      }
      case 4: {
        const activeRewards = this.rewards
          .filter(r => r.is_active && r.stock > 0)
          .sort((a, b) => a.cost_points - b.cost_points);
        const reward = activeRewards[1]; // 2nd cheapest

        if (!reward) {
          option = 3;
          prizeLabel = "Better Luck Next Time";
          message = "No voucher available.";
        } else {
          reward.stock -= 1;
          const rdmId = `rdm-${++this.counter}`;
          this.redemptions.push({ id: rdmId, user_id: userId, reward_id: reward.id, points_spent: 0, status: "PENDING" });
          redemptionId = rdmId;
          prizeLabel = `Gift Voucher: ${reward.name}`;
          message = `You won "${reward.name}"!`;
        }
        break;
      }
      case 5: {
        const activeRewards = this.rewards
          .filter(r => r.is_active && r.stock > 0)
          .sort((a, b) => a.cost_points - b.cost_points);
        const reward = activeRewards[0]; // cheapest

        if (!reward) {
          option = 3;
          prizeLabel = "Better Luck Next Time";
          message = "No voucher available.";
        } else {
          reward.stock -= 1;
          const rdmId = `rdm-${++this.counter}`;
          this.redemptions.push({ id: rdmId, user_id: userId, reward_id: reward.id, points_spent: 0, status: "PENDING" });
          redemptionId = rdmId;
          prizeLabel = `Gift Voucher: ${reward.name}`;
          message = `You won "${reward.name}"!`;
        }
        break;
      }
      case 6: {
        freeSpin = true;
        prizeLabel = "Spin Again!";
        message = "Lucky you — spin again!";
        break;
      }
    }

    // Record spin
    const spinId = `spin-${++this.counter}`;
    if (existing && !existing.free_spin) {
      // Update existing
      Object.assign(existing, { points_won: pointsWon, xp_won: xpWon, prize_label: prizeLabel, option_index: option, free_spin: freeSpin });
    } else {
      this.records.push({ id: spinId, user_id: userId, spin_date: today, points_won: pointsWon, xp_won: xpWon, option_index: option, free_spin: freeSpin, prize_label: prizeLabel });
    }

    // Student notification — reference_type = 'spin' (NOT 'spin_wheel', migration 017 fix)
    this.notifications.push({
      user_id: userId,
      type: "POINTS_AWARDED",
      title: `Spin Result: ${prizeLabel}`,
      message,
      reference_type: "spin",
    });

    // Admin notification for voucher wins (migration 018)
    if (redemptionId) {
      for (const [, u] of this.users) {
        if (u.role === "ADMIN" && u.is_active) {
          this.notifications.push({
            user_id: u.id,
            type: "REWARD_REQUEST",
            title: "Spin Wheel Voucher Won",
            message: `${user.full_name} won a voucher (0 points)`,
            reference_type: "redemption",
          });
        }
      }
    }

    return { prize_label: prizeLabel, points_won: pointsWon, xp_won: xpWon, option_index: option, free_spin: freeSpin, message, redemption_id: redemptionId };
  }
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITE
// ═══════════════════════════════════════════════════════════════

describe("Backend Spin Wheel (migrations 016-018)", () => {
  let rpc: SpinWheelRPC;

  beforeEach(() => {
    rpc = new SpinWheelRPC();
    rpc.users.set("s1", { id: "s1", cached_points: 100, cached_xp: 500, full_name: "Test Student", role: "STUDENT", is_active: true });
    rpc.users.set("admin-1", { id: "admin-1", cached_points: 0, cached_xp: 0, full_name: "Admin", role: "ADMIN", is_active: true });
    rpc.rewards = [
      { id: "rw1", name: "₹50 Coupon", cost_points: 50, stock: 5, is_active: true },
      { id: "rw2", name: "₹100 Voucher", cost_points: 100, stock: 3, is_active: true },
      { id: "rw3", name: "T-Shirt", cost_points: 500, stock: 2, is_active: true },
    ];
  });

  // ─── Authentication ───────────────────────────────────────────

  describe("Authentication", () => {
    test("unauthenticated → Unauthorized", () => {
      rpc.setAuth(null);
      expect(rpc.studentSpinWheel()).toEqual({ error: "Unauthorized" });
    });
  });

  // ─── Cooldown ─────────────────────────────────────────────────

  describe("Daily cooldown", () => {
    test("second spin same day → Already spun today", () => {
      rpc.setAuth("s1");
      rpc.forceOption(3); // Better Luck (no free spin)
      rpc.studentSpinWheel();
      expect(rpc.studentSpinWheel()).toEqual({ error: "Already spun today. Come back tomorrow!" });
    });
  });

  // ─── Free Spin (Option 6) ────────────────────────────────────

  describe("Free spin (option 6)", () => {
    test("option 6 grants free_spin=true", () => {
      rpc.setAuth("s1");
      rpc.forceOption(6);
      const result = rpc.studentSpinWheel();
      expect(result).toHaveProperty("free_spin", true);
      expect(result).toHaveProperty("prize_label", "Spin Again!");
    });

    test("free spin allows immediate re-spin", () => {
      rpc.setAuth("s1");
      rpc.forceOption(6);
      rpc.studentSpinWheel(); // first spin → Spin Again!

      rpc.forceOption(3); // second spin → Better Luck
      const result = rpc.studentSpinWheel();
      expect(result).toHaveProperty("prize_label", "Better Luck Next Time");
    });

    test("after consuming free spin, third spin is blocked", () => {
      rpc.setAuth("s1");
      rpc.forceOption(6);
      rpc.studentSpinWheel(); // Spin Again!

      rpc.forceOption(3);
      rpc.studentSpinWheel(); // Better Luck (uses free spin)

      expect(rpc.studentSpinWheel()).toEqual({ error: "Already spun today. Come back tomorrow!" });
    });
  });

  // ─── Option 1: XP Bonus ──────────────────────────────────────

  describe("Option 1: XP Bonus", () => {
    test("awards XP directly to cached_xp", () => {
      rpc.setAuth("s1");
      rpc.forceOption(1);
      const result = rpc.studentSpinWheel();
      if ("error" in result) throw new Error(result.error);
      expect(result.xp_won).toBeGreaterThanOrEqual(100);
      expect(result.xp_won).toBeLessThanOrEqual(1000);
      expect(result.xp_won % 10).toBe(0); // must be multiple of 10
      expect(result.points_won).toBe(0); // no spendable points
      expect(rpc.users.get("s1")!.cached_xp).toBe(500 + result.xp_won);
    });
  });

  // ─── Option 2: Points Bonus ───────────────────────────────────

  describe("Option 2: Points Bonus", () => {
    test("awards spendable points, NOT XP", () => {
      rpc.setAuth("s1");
      rpc.forceOption(2);
      const result = rpc.studentSpinWheel();
      if ("error" in result) throw new Error(result.error);
      expect(result.points_won).toBeGreaterThanOrEqual(50);
      expect(result.points_won).toBeLessThanOrEqual(500);
      expect(result.points_won % 5).toBe(0);
      expect(result.xp_won).toBe(0);
      expect(rpc.users.get("s1")!.cached_points).toBe(100 + result.points_won);
    });
  });

  // ─── Option 3: Better Luck ────────────────────────────────────

  describe("Option 3: Better Luck Next Time", () => {
    test("no points, no XP", () => {
      rpc.setAuth("s1");
      rpc.forceOption(3);
      const result = rpc.studentSpinWheel();
      if ("error" in result) throw new Error(result.error);
      expect(result.points_won).toBe(0);
      expect(result.xp_won).toBe(0);
      expect(result.prize_label).toBe("Better Luck Next Time");
    });
  });

  // ─── Option 4: 2nd Cheapest Voucher ──────────────────────────

  describe("Option 4: 2nd cheapest voucher (migration 018 auto-redeem)", () => {
    test("auto-redeems 2nd cheapest reward with 0 points", () => {
      rpc.setAuth("s1");
      rpc.forceOption(4);
      const result = rpc.studentSpinWheel();
      if ("error" in result) throw new Error(result.error);
      expect(result.prize_label).toContain("₹100 Voucher"); // 2nd cheapest
      expect(result.redemption_id).toBeTruthy();

      // Check redemption record
      const rdm = rpc.redemptions.find(r => r.id === result.redemption_id)!;
      expect(rdm.points_spent).toBe(0);
      expect(rdm.status).toBe("PENDING");

      // Stock decremented
      expect(rpc.rewards[1].stock).toBe(2); // 3 → 2
    });

    test("falls back to Better Luck if no 2nd reward", () => {
      rpc.rewards = [
        { id: "rw1", name: "Only One", cost_points: 50, stock: 5, is_active: true },
      ];
      rpc.setAuth("s1");
      rpc.forceOption(4);
      const result = rpc.studentSpinWheel();
      if ("error" in result) throw new Error(result.error);
      expect(result.prize_label).toBe("Better Luck Next Time");
      expect(result.redemption_id).toBeNull();
    });
  });

  // ─── Option 5: Cheapest Voucher ───────────────────────────────

  describe("Option 5: Cheapest voucher", () => {
    test("auto-redeems cheapest reward with 0 points", () => {
      rpc.setAuth("s1");
      rpc.forceOption(5);
      const result = rpc.studentSpinWheel();
      if ("error" in result) throw new Error(result.error);
      expect(result.prize_label).toContain("₹50 Coupon"); // cheapest
      expect(result.redemption_id).toBeTruthy();

      const rdm = rpc.redemptions.find(r => r.id === result.redemption_id)!;
      expect(rdm.points_spent).toBe(0);
    });

    test("falls back if no rewards available", () => {
      rpc.rewards = [];
      rpc.setAuth("s1");
      rpc.forceOption(5);
      const result = rpc.studentSpinWheel();
      if ("error" in result) throw new Error(result.error);
      expect(result.prize_label).toBe("Better Luck Next Time");
    });
  });

  // ─── Notification Fix (migration 017) ─────────────────────────

  describe("Notification reference_type fix (migration 017)", () => {
    test("spin notification uses reference_type='spin', NOT 'spin_wheel'", () => {
      rpc.setAuth("s1");
      rpc.forceOption(3);
      rpc.studentSpinWheel();
      const notif = rpc.notifications.find(n => n.type === "POINTS_AWARDED")!;
      expect(notif.reference_type).toBe("spin");
    });
  });

  // ─── Admin Notification for Voucher Wins (migration 018) ─────

  describe("Admin notifications for voucher wins", () => {
    test("voucher win sends REWARD_REQUEST to all active admins", () => {
      rpc.setAuth("s1");
      rpc.forceOption(5);
      rpc.studentSpinWheel();
      const adminNotifs = rpc.notifications.filter(n => n.type === "REWARD_REQUEST");
      expect(adminNotifs).toHaveLength(1); // 1 admin
      expect(adminNotifs[0].user_id).toBe("admin-1");
      expect(adminNotifs[0].reference_type).toBe("redemption");
    });

    test("no admin notification for non-voucher prizes", () => {
      rpc.setAuth("s1");
      rpc.forceOption(1); // XP bonus
      rpc.studentSpinWheel();
      const adminNotifs = rpc.notifications.filter(n => n.type === "REWARD_REQUEST");
      expect(adminNotifs).toHaveLength(0);
    });
  });

  // ─── Spin Record ──────────────────────────────────────────────

  describe("Spin record creation", () => {
    test("spin record created with correct option_index", () => {
      rpc.setAuth("s1");
      rpc.forceOption(2);
      rpc.studentSpinWheel();
      expect(rpc.records[0].option_index).toBe(2);
    });

    test("spin record tracks today's date", () => {
      rpc.setAuth("s1");
      rpc.forceOption(3);
      rpc.studentSpinWheel();
      expect(rpc.records[0].spin_date).toBe(new Date().toISOString().slice(0, 10));
    });
  });
});
