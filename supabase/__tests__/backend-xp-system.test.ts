/**
 * __tests__/backend-xp-system.test.ts
 *
 * BACKEND TEST SUITE: XP / Points Separation
 * Validates the dual-currency system introduced in migrations 014-015.
 *
 * KEY INVARIANT:
 *   cached_xp  → ONLY increases, driven by TASK_REWARD only, used for rank
 *   cached_points → net spendable balance (can decrease on redemption)
 *
 * These tests simulate the award_points() PostgreSQL function logic
 * entirely in TypeScript to validate every edge case without a live DB.
 */

// ═══════════════════════════════════════════════════════════════
// SIMULATED BACKEND: award_points() + users table
// ═══════════════════════════════════════════════════════════════

type PointsTxType =
  | "TASK_REWARD"
  | "DAILY_CHECKIN"
  | "SPIN_WHEEL"
  | "REWARD_REDEMPTION"
  | "ADMIN_ADJUSTMENT"
  | "BADGE_BONUS";

interface UserRecord {
  id: string;
  cached_points: number;
  cached_xp: number;
  level: number;
}

interface PointsTransaction {
  id: string;
  user_id: string;
  amount: number;
  type: PointsTxType;
  description: string | null;
  reference_id: string | null;
  reference_type: string | null;
  xp_amount?: number | null;
}

class XPSystem {
  users: Map<string, UserRecord> = new Map();
  transactions: PointsTransaction[] = [];
  private txCounter = 0;

  addUser(id: string, points = 0, xp = 0): void {
    this.users.set(id, { id, cached_points: points, cached_xp: xp, level: 1 });
  }

  /**
   * Mirrors public.award_points() from migration 015.
   * p_xp_amount is the 7th parameter added in migration 015.
   */
  awardPoints(
    userId: string,
    amount: number,
    type: PointsTxType,
    description: string | null = null,
    refId: string | null = null,
    refType: string | null = null,
    xpAmount: number | null = null
  ): { txId: string } | { error: string } {
    // Validate: zero amount forbidden
    if (amount === 0) {
      return { error: "Points amount cannot be zero" };
    }

    const user = this.users.get(userId);
    if (!user) {
      return { error: "User not found" };
    }

    // Insert transaction record
    const txId = `tx-${++this.txCounter}`;
    this.transactions.push({
      id: txId,
      user_id: userId,
      amount,
      type,
      description,
      reference_id: refId,
      reference_type: refType,
      xp_amount: xpAmount,
    });

    // Update cached_points (ALL tx types)
    user.cached_points += amount;

    // Safety: points cannot go negative
    if (user.cached_points < 0) {
      // Rollback
      user.cached_points -= amount;
      this.transactions.pop();
      return { error: "Insufficient points (would go negative)" };
    }

    // XP update: ONLY for TASK_REWARD and only if positive amount
    if (type === "TASK_REWARD" && amount > 0) {
      const actualXp = xpAmount ?? amount;
      user.cached_xp += actualXp;
    }

    return { txId };
  }

  getUser(id: string): UserRecord | undefined {
    return this.users.get(id);
  }
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITE
// ═══════════════════════════════════════════════════════════════

describe("Backend XP/Points System (migrations 014-015)", () => {
  let sys: XPSystem;

  beforeEach(() => {
    sys = new XPSystem();
    sys.addUser("student-1", 500, 1000); // 500 spendable pts, 1000 XP
    sys.addUser("student-2", 0, 0);
  });

  // ─── TASK_REWARD: Credits Both Points AND XP ──────────────────

  describe("TASK_REWARD transactions", () => {
    test("awards both cached_points and cached_xp", () => {
      const result = sys.awardPoints("student-1", 150, "TASK_REWARD", "Test task");
      expect(result).toHaveProperty("txId");
      const user = sys.getUser("student-1")!;
      expect(user.cached_points).toBe(650); // 500 + 150
      expect(user.cached_xp).toBe(1150); // 1000 + 150
    });

    test("uses explicit p_xp_amount when provided (migration 015)", () => {
      // Task with points_reward=100, xp_reward=200
      const result = sys.awardPoints(
        "student-1", 100, "TASK_REWARD",
        "Approved: Instagram Story", null, "submission", 200
      );
      expect(result).toHaveProperty("txId");
      const user = sys.getUser("student-1")!;
      expect(user.cached_points).toBe(600); // 500 + 100
      expect(user.cached_xp).toBe(1200); // 1000 + 200 (NOT 100)
    });

    test("falls back to amount when p_xp_amount is null", () => {
      sys.awardPoints("student-1", 75, "TASK_REWARD", "Task", null, null, null);
      const user = sys.getUser("student-1")!;
      expect(user.cached_xp).toBe(1075); // 1000 + 75 (same as amount)
    });

    test("XP is NOT credited for negative TASK_REWARD amount", () => {
      // Edge case: admin reversal with negative amount
      sys.awardPoints("student-1", -50, "TASK_REWARD");
      const user = sys.getUser("student-1")!;
      expect(user.cached_points).toBe(450); // 500 - 50
      expect(user.cached_xp).toBe(1000); // unchanged — negative amount skips XP
    });
  });

  // ─── NON-TASK_REWARD: Credits Points ONLY, Never XP ───────────

  describe("Non-TASK_REWARD transactions (points only, no XP)", () => {
    test("DAILY_CHECKIN awards points only", () => {
      sys.awardPoints("student-1", 10, "DAILY_CHECKIN", "Day 5 check-in");
      const user = sys.getUser("student-1")!;
      expect(user.cached_points).toBe(510);
      expect(user.cached_xp).toBe(1000); // unchanged
    });

    test("SPIN_WHEEL awards points only", () => {
      sys.awardPoints("student-1", 250, "SPIN_WHEEL", "Spin bonus");
      const user = sys.getUser("student-1")!;
      expect(user.cached_points).toBe(750);
      expect(user.cached_xp).toBe(1000); // unchanged
    });

    test("BADGE_BONUS awards points only", () => {
      sys.awardPoints("student-1", 100, "BADGE_BONUS", "First Task badge");
      const user = sys.getUser("student-1")!;
      expect(user.cached_points).toBe(600);
      expect(user.cached_xp).toBe(1000); // unchanged
    });

    test("ADMIN_ADJUSTMENT awards points only", () => {
      sys.awardPoints("student-1", 50, "ADMIN_ADJUSTMENT", "Admin bonus");
      const user = sys.getUser("student-1")!;
      expect(user.cached_points).toBe(550);
      expect(user.cached_xp).toBe(1000); // unchanged
    });

    test("REWARD_REDEMPTION deducts points, never touches XP", () => {
      sys.awardPoints("student-1", -200, "REWARD_REDEMPTION", "Redeemed T-shirt");
      const user = sys.getUser("student-1")!;
      expect(user.cached_points).toBe(300); // 500 - 200
      expect(user.cached_xp).toBe(1000); // unchanged
    });
  });

  // ─── Validation & Safety ──────────────────────────────────────

  describe("Validation and safety constraints", () => {
    test("zero amount throws error", () => {
      const result = sys.awardPoints("student-1", 0, "TASK_REWARD");
      expect(result).toEqual({ error: "Points amount cannot be zero" });
    });

    test("insufficient points throws error and rolls back", () => {
      const result = sys.awardPoints("student-1", -9999, "REWARD_REDEMPTION");
      expect(result).toEqual({ error: "Insufficient points (would go negative)" });
      const user = sys.getUser("student-1")!;
      expect(user.cached_points).toBe(500); // unchanged
      expect(user.cached_xp).toBe(1000); // unchanged
    });

    test("cached_xp never decreases — even with large negative amounts", () => {
      // Drain all points via redemption
      sys.awardPoints("student-1", -500, "REWARD_REDEMPTION");
      const user = sys.getUser("student-1")!;
      expect(user.cached_points).toBe(0);
      expect(user.cached_xp).toBe(1000); // still 1000
    });

    test("user not found returns error", () => {
      const result = sys.awardPoints("nonexistent", 100, "TASK_REWARD");
      expect(result).toEqual({ error: "User not found" });
    });

    test("cached_xp starts at 0 for new users", () => {
      const user = sys.getUser("student-2")!;
      expect(user.cached_xp).toBe(0);
      expect(user.cached_points).toBe(0);
    });
  });

  // ─── Transaction Audit Trail ──────────────────────────────────

  describe("Transaction audit trail", () => {
    test("every award creates a points_transaction record", () => {
      sys.awardPoints("student-1", 100, "TASK_REWARD", "Task A");
      sys.awardPoints("student-1", 50, "DAILY_CHECKIN", "Day 1");
      expect(sys.transactions).toHaveLength(2);
    });

    test("transaction records correct type and amount", () => {
      sys.awardPoints("student-1", 200, "TASK_REWARD", "Big task", "sub-1", "submission", 400);
      const tx = sys.transactions[0];
      expect(tx.type).toBe("TASK_REWARD");
      expect(tx.amount).toBe(200);
      expect(tx.xp_amount).toBe(400);
      expect(tx.reference_id).toBe("sub-1");
      expect(tx.reference_type).toBe("submission");
    });

    test("failed transaction does not create a record", () => {
      sys.awardPoints("student-1", 0, "TASK_REWARD");
      expect(sys.transactions).toHaveLength(0);
    });

    test("rollback on insufficient points removes transaction", () => {
      sys.awardPoints("student-1", -9999, "REWARD_REDEMPTION");
      expect(sys.transactions).toHaveLength(0);
    });
  });

  // ─── Multi-User Isolation ─────────────────────────────────────

  describe("Multi-user isolation", () => {
    test("awarding points to one user does not affect another", () => {
      sys.awardPoints("student-1", 1000, "TASK_REWARD");
      const user1 = sys.getUser("student-1")!;
      const user2 = sys.getUser("student-2")!;
      expect(user1.cached_points).toBe(1500);
      expect(user2.cached_points).toBe(0); // untouched
    });

    test("independent XP tracking per user", () => {
      sys.awardPoints("student-1", 100, "TASK_REWARD", null, null, null, 300);
      sys.awardPoints("student-2", 50, "TASK_REWARD", null, null, null, 100);
      expect(sys.getUser("student-1")!.cached_xp).toBe(1300); // 1000 + 300
      expect(sys.getUser("student-2")!.cached_xp).toBe(100); // 0 + 100
    });
  });

  // ─── Back-fill Scenario ───────────────────────────────────────

  describe("XP back-fill scenario (migration 014 §2)", () => {
    test("existing users get XP = sum of positive TASK_REWARD amounts", () => {
      // Simulate historical transactions
      sys.awardPoints("student-2", 100, "TASK_REWARD");
      sys.awardPoints("student-2", 200, "TASK_REWARD");
      sys.awardPoints("student-2", 50, "DAILY_CHECKIN"); // should NOT count
      sys.awardPoints("student-2", -50, "REWARD_REDEMPTION"); // should NOT count

      const user = sys.getUser("student-2")!;
      // XP = 100 + 200 = 300 (only TASK_REWARD positives)
      expect(user.cached_xp).toBe(300);
      // Points = 0 + 100 + 200 + 50 - 50 = 300
      expect(user.cached_points).toBe(300);
    });
  });
});
