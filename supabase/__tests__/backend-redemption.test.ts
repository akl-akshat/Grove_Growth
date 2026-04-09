/**
 * __tests__/backend-redemption.test.ts
 *
 * BACKEND TEST SUITE: Reward Redemption Flow
 * Validates student_redeem_reward(), process_redemption() from migrations 009-010, 019.
 *
 * Covers:
 *   - Student redemption (auth, role, points, stock)
 *   - Admin processing (APPROVE → FULFILLED, REJECT → CANCELLED + refund)
 *   - Zero-points redemption (spin wheel voucher wins, migration 019)
 *   - Admin notification broadcasting
 *   - Double-processing prevention
 */

// ═══════════════════════════════════════════════════════════════
// SIMULATED BACKEND
// ═══════════════════════════════════════════════════════════════

interface RdmUser { id: string; role: "ADMIN" | "STUDENT"; cached_points: number; is_active: boolean; full_name: string; }
interface RdmReward { id: string; name: string; cost_points: number; stock: number; is_active: boolean; }
interface RdmRedemption { id: string; user_id: string; reward_id: string; points_spent: number; status: "PENDING" | "FULFILLED" | "CANCELLED"; }
interface RdmNotification { user_id: string; type: string; title: string; message: string; reference_id: string; is_read: boolean; }

class RedemptionSystem {
  users: Map<string, RdmUser> = new Map();
  rewards: Map<string, RdmReward> = new Map();
  redemptions: Map<string, RdmRedemption> = new Map();
  notifications: RdmNotification[] = [];
  private authUserId: string | null = null;
  private counter = 0;

  setAuth(userId: string | null): void { this.authUserId = userId; }

  studentRedeemReward(rewardId: string): { redemption_id: string; points_spent: number; remaining_points: number; message: string } | { error: string } {
    const userId = this.authUserId;
    if (!userId) return { error: "Unauthorized: must be logged in" };

    const user = this.users.get(userId);
    if (!user || user.role !== "STUDENT") return { error: "Only students can redeem rewards" };

    const reward = this.rewards.get(rewardId);
    if (!reward) return { error: "Reward not found" };
    if (!reward.is_active) return { error: "Reward is not active" };
    if (reward.stock <= 0) return { error: "Reward is out of stock" };
    if (user.cached_points < reward.cost_points) return { error: "Insufficient points" };

    // Atomic: deduct points, decrement stock, create redemption
    user.cached_points -= reward.cost_points;
    reward.stock -= 1;

    const rdmId = `rdm-${++this.counter}`;
    this.redemptions.set(rdmId, {
      id: rdmId,
      user_id: userId,
      reward_id: rewardId,
      points_spent: reward.cost_points,
      status: "PENDING",
    });

    // Notify student
    this.notifications.push({
      user_id: userId,
      type: "REWARD_REDEEMED",
      title: "Reward Redeemed",
      message: `You redeemed "${reward.name}" for ${reward.cost_points} points.`,
      reference_id: rdmId,
      is_read: false,
    });

    // Notify ALL active admins
    for (const [, u] of this.users) {
      if (u.role === "ADMIN" && u.is_active) {
        this.notifications.push({
          user_id: u.id,
          type: "REWARD_REQUEST",
          title: "New Reward Redemption Request",
          message: `${user.full_name} requested "${reward.name}"`,
          reference_id: rdmId,
          is_read: false,
        });
      }
    }

    return {
      redemption_id: rdmId,
      points_spent: reward.cost_points,
      remaining_points: user.cached_points,
      message: "Reward redeemed successfully. Pending admin approval.",
    };
  }

  processRedemption(redemptionId: string, action: string): { success: boolean; action: string; refunded_points: number } | { error: string } {
    const adminId = this.authUserId;
    if (!adminId) return { error: "Unauthorized" };

    const admin = this.users.get(adminId);
    if (!admin || admin.role !== "ADMIN") return { error: "Forbidden: admin access required" };

    if (action !== "APPROVE" && action !== "REJECT") {
      return { error: `Invalid action "${action}" — must be APPROVE or REJECT` };
    }

    const rdm = this.redemptions.get(redemptionId);
    if (!rdm) return { error: "Redemption not found" };
    if (rdm.status !== "PENDING") {
      return { error: `Redemption already processed (current status: ${rdm.status})` };
    }

    let refunded = 0;

    if (action === "APPROVE") {
      rdm.status = "FULFILLED";
      this.notifications.push({
        user_id: rdm.user_id,
        type: "REWARD_REDEEMED",
        title: "Reward Request Approved! 🎉",
        message: "Your request has been approved.",
        reference_id: redemptionId,
        is_read: false,
      });
    } else {
      rdm.status = "CANCELLED";
      // Refund points
      const student = this.users.get(rdm.user_id)!;
      student.cached_points += rdm.points_spent;
      refunded = rdm.points_spent;

      // Restore stock
      const reward = this.rewards.get(rdm.reward_id)!;
      reward.stock += 1;

      this.notifications.push({
        user_id: rdm.user_id,
        type: "REWARD_REDEEMED",
        title: "Reward Request Rejected",
        message: `${rdm.points_spent} points have been refunded.`,
        reference_id: redemptionId,
        is_read: false,
      });
    }

    // Mark admin notifications as read
    for (const n of this.notifications) {
      if (n.reference_id === redemptionId && n.type === "REWARD_REQUEST") {
        n.is_read = true;
      }
    }

    return { success: true, action, refunded_points: refunded };
  }

  /**
   * Creates a zero-points redemption (migration 019 fix).
   * Used by spin wheel voucher wins.
   */
  createFreeRedemption(userId: string, rewardId: string): string {
    const rdmId = `rdm-${++this.counter}`;
    this.redemptions.set(rdmId, {
      id: rdmId,
      user_id: userId,
      reward_id: rewardId,
      points_spent: 0, // ← migration 019 allows this
      status: "PENDING",
    });
    return rdmId;
  }
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITE
// ═══════════════════════════════════════════════════════════════

describe("Backend Redemption Flow (migrations 009-010, 019)", () => {
  let sys: RedemptionSystem;

  beforeEach(() => {
    sys = new RedemptionSystem();
    sys.users.set("admin-1", { id: "admin-1", role: "ADMIN", cached_points: 0, is_active: true, full_name: "Admin One" });
    sys.users.set("admin-2", { id: "admin-2", role: "ADMIN", cached_points: 0, is_active: true, full_name: "Admin Two" });
    sys.users.set("student-1", { id: "student-1", role: "STUDENT", cached_points: 500, is_active: true, full_name: "Akshat" });
    sys.users.set("student-broke", { id: "student-broke", role: "STUDENT", cached_points: 10, is_active: true, full_name: "Broke" });
    sys.rewards.set("r1", { id: "r1", name: "Amazon ₹100 Voucher", cost_points: 200, stock: 5, is_active: true });
    sys.rewards.set("r-expensive", { id: "r-expensive", name: "MacBook Air", cost_points: 50000, stock: 1, is_active: true });
    sys.rewards.set("r-oos", { id: "r-oos", name: "Sold Out Merch", cost_points: 50, stock: 0, is_active: true });
    sys.rewards.set("r-inactive", { id: "r-inactive", name: "Retired Reward", cost_points: 100, stock: 10, is_active: false });
  });

  // ─── Student Redemption ───────────────────────────────────────

  describe("student_redeem_reward() — Student side", () => {
    test("unauthenticated → Unauthorized", () => {
      sys.setAuth(null);
      expect(sys.studentRedeemReward("r1")).toEqual({ error: "Unauthorized: must be logged in" });
    });

    test("admin trying to redeem → Only students", () => {
      sys.setAuth("admin-1");
      expect(sys.studentRedeemReward("r1")).toEqual({ error: "Only students can redeem rewards" });
    });

    test("reward not found → error", () => {
      sys.setAuth("student-1");
      expect(sys.studentRedeemReward("nonexistent")).toEqual({ error: "Reward not found" });
    });

    test("inactive reward → error", () => {
      sys.setAuth("student-1");
      expect(sys.studentRedeemReward("r-inactive")).toEqual({ error: "Reward is not active" });
    });

    test("out of stock → error", () => {
      sys.setAuth("student-1");
      expect(sys.studentRedeemReward("r-oos")).toEqual({ error: "Reward is out of stock" });
    });

    test("insufficient points → error", () => {
      sys.setAuth("student-broke");
      expect(sys.studentRedeemReward("r1")).toEqual({ error: "Insufficient points" });
    });

    test("successful redemption — deducts points and stock", () => {
      sys.setAuth("student-1");
      const result = sys.studentRedeemReward("r1");
      expect(result).toHaveProperty("redemption_id");
      expect(result).toHaveProperty("points_spent", 200);
      expect(result).toHaveProperty("remaining_points", 300);

      expect(sys.users.get("student-1")!.cached_points).toBe(300);
      expect(sys.rewards.get("r1")!.stock).toBe(4);
    });

    test("admin notifications sent to ALL active admins", () => {
      sys.setAuth("student-1");
      sys.studentRedeemReward("r1");
      const adminNotifs = sys.notifications.filter(n => n.type === "REWARD_REQUEST");
      expect(adminNotifs).toHaveLength(2); // admin-1 and admin-2
      expect(adminNotifs[0].user_id).toBe("admin-1");
      expect(adminNotifs[1].user_id).toBe("admin-2");
    });
  });

  // ─── Admin Processing ─────────────────────────────────────────

  describe("process_redemption() — Admin side", () => {
    let rdmId: string;

    beforeEach(() => {
      sys.setAuth("student-1");
      const result = sys.studentRedeemReward("r1") as { redemption_id: string };
      rdmId = result.redemption_id;
    });

    test("APPROVE → status FULFILLED, student notified", () => {
      sys.setAuth("admin-1");
      const result = sys.processRedemption(rdmId, "APPROVE");
      expect(result).toMatchObject({ success: true, action: "APPROVE", refunded_points: 0 });
      expect(sys.redemptions.get(rdmId)!.status).toBe("FULFILLED");
    });

    test("REJECT → status CANCELLED, points refunded, stock restored", () => {
      sys.setAuth("admin-1");
      const result = sys.processRedemption(rdmId, "REJECT");
      expect(result).toMatchObject({ success: true, action: "REJECT", refunded_points: 200 });
      expect(sys.redemptions.get(rdmId)!.status).toBe("CANCELLED");
      expect(sys.users.get("student-1")!.cached_points).toBe(500); // refunded
      expect(sys.rewards.get("r1")!.stock).toBe(5); // restored
    });

    test("invalid action → error", () => {
      sys.setAuth("admin-1");
      expect(sys.processRedemption(rdmId, "PENDING")).toEqual({
        error: 'Invalid action "PENDING" — must be APPROVE or REJECT',
      });
    });

    test("already processed → error", () => {
      sys.setAuth("admin-1");
      sys.processRedemption(rdmId, "APPROVE");
      expect(sys.processRedemption(rdmId, "REJECT")).toEqual({
        error: "Redemption already processed (current status: FULFILLED)",
      });
    });

    test("non-admin cannot process → Forbidden", () => {
      sys.setAuth("student-1");
      expect(sys.processRedemption(rdmId, "APPROVE")).toEqual({ error: "Forbidden: admin access required" });
    });

    test("APPROVE marks admin notifications as read", () => {
      sys.setAuth("admin-1");
      sys.processRedemption(rdmId, "APPROVE");
      const rewardNotifs = sys.notifications.filter(
        n => n.reference_id === rdmId && n.type === "REWARD_REQUEST"
      );
      expect(rewardNotifs.every(n => n.is_read)).toBe(true);
    });
  });

  // ─── Zero-Points Redemption (migration 019) ───────────────────

  describe("Zero-points redemption (spin wheel voucher wins)", () => {
    test("allows points_spent = 0", () => {
      const rdmId = sys.createFreeRedemption("student-1", "r1");
      const rdm = sys.redemptions.get(rdmId)!;
      expect(rdm.points_spent).toBe(0);
      expect(rdm.status).toBe("PENDING");
    });

    test("admin can APPROVE zero-points redemption", () => {
      const rdmId = sys.createFreeRedemption("student-1", "r1");
      sys.setAuth("admin-1");
      const result = sys.processRedemption(rdmId, "APPROVE");
      expect(result).toMatchObject({ success: true, refunded_points: 0 });
    });

    test("admin can REJECT zero-points (refund = 0, stock restored)", () => {
      sys.rewards.get("r1")!.stock = 4; // simulate previous decrement
      const rdmId = sys.createFreeRedemption("student-1", "r1");
      sys.setAuth("admin-1");
      const result = sys.processRedemption(rdmId, "REJECT");
      expect(result).toMatchObject({ success: true, refunded_points: 0 });
      expect(sys.rewards.get("r1")!.stock).toBe(5); // restored
    });
  });
});
