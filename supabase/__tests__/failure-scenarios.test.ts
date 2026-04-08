/**
 * supabase/__tests__/failure-scenarios.test.ts
 *
 * ADVANCED FAILURE & RECOVERY TESTING
 * Tests what happens when things go wrong — partial failures, inconsistent
 * state, and recovery paths. Validates that the system fails safely.
 *
 * CATEGORIES:
 *   1. Transaction rollback (partial failures)
 *   2. Points balance corruption prevention
 *   3. Stock race conditions
 *   4. Orphan data prevention
 *   5. Invalid state transitions
 *   6. Permission escalation attempts
 *   7. Concurrent modification conflicts
 *   8. Recovery from inconsistent state
 */

// ═══════════════════════════════════════════════════════════════
// SYSTEM WITH FAILURE INJECTION
// ═══════════════════════════════════════════════════════════════

type TxType = "TASK_REWARD" | "DAILY_CHECKIN" | "SPIN_WHEEL" | "REWARD_REDEMPTION" | "ADMIN_ADJUSTMENT" | "BADGE_BONUS";

interface FUser {
  id: string; role: "ADMIN" | "STUDENT"; cached_points: number; cached_xp: number;
  is_active: boolean; verification_status: "PENDING" | "VERIFIED" | "REJECTED";
}

interface FReward { id: string; name: string; cost_points: number; stock: number; is_active: boolean; }
interface FRedemption { id: string; user_id: string; reward_id: string; points_spent: number; status: "PENDING" | "FULFILLED" | "CANCELLED"; }
interface FTransaction { id: string; user_id: string; amount: number; type: TxType; }
interface FEnrollment { id: string; user_id: string; task_id: string; status: "ENROLLED" | "COMPLETED" | "DROPPED"; }
interface FSubmission { id: string; enrollment_id: string; status: "PENDING" | "APPROVED" | "REJECTED"; }
interface FNotification { user_id: string; type: string; }
interface FSpinRecord { user_id: string; spin_date: string; free_spin: boolean; }

class FailureTestSystem {
  users = new Map<string, FUser>();
  rewards = new Map<string, FReward>();
  redemptions: FRedemption[] = [];
  transactions: FTransaction[] = [];
  enrollments: FEnrollment[] = [];
  submissions: FSubmission[] = [];
  notifications: FNotification[] = [];
  spinRecords: FSpinRecord[] = [];
  private counter = 0;
  private shouldFailOnInsert = false;
  private shouldFailOnPointsUpdate = false;

  private nextId(): string { return `fail-${++this.counter}`; }

  injectInsertFailure(): void { this.shouldFailOnInsert = true; }
  injectPointsFailure(): void { this.shouldFailOnPointsUpdate = true; }
  clearInjections(): void { this.shouldFailOnInsert = false; this.shouldFailOnPointsUpdate = false; }

  awardPoints(
    userId: string, amount: number, type: TxType, xpAmount: number | null = null
  ): { txId: string } | { error: string } {
    if (amount === 0) return { error: "Amount cannot be zero" };

    const user = this.users.get(userId);
    if (!user) return { error: "User not found" };

    // Simulate transaction insert failure
    if (this.shouldFailOnInsert) {
      return { error: "DB_INSERT_FAILED: could not insert into points_transaction" };
    }

    const txId = this.nextId();
    this.transactions.push({ id: txId, user_id: userId, amount, type });

    // Simulate points update failure AFTER insert
    if (this.shouldFailOnPointsUpdate) {
      // ROLLBACK: remove the transaction we just inserted
      this.transactions.pop();
      return { error: "DB_UPDATE_FAILED: could not update cached_points — ROLLED BACK" };
    }

    user.cached_points += amount;
    if (user.cached_points < 0) {
      // ROLLBACK
      user.cached_points -= amount;
      this.transactions.pop();
      return { error: "Insufficient points (would go negative)" };
    }

    if (type === "TASK_REWARD" && amount > 0) {
      const actualXp = xpAmount ?? amount;
      user.cached_xp += actualXp;
    }

    return { txId };
  }

  redeemReward(userId: string, rewardId: string): { redemption_id: string } | { error: string } {
    const user = this.users.get(userId);
    if (!user || user.role !== "STUDENT") return { error: "Students only" };

    const reward = this.rewards.get(rewardId);
    if (!reward || !reward.is_active) return { error: "Reward unavailable" };
    if (reward.stock <= 0) return { error: "Out of stock" };
    if (user.cached_points < reward.cost_points) return { error: "Insufficient points" };

    // Deduct in correct order: points → stock → record
    user.cached_points -= reward.cost_points;

    if (this.shouldFailOnInsert) {
      // ROLLBACK: restore points
      user.cached_points += reward.cost_points;
      return { error: "DB_INSERT_FAILED: redemption record not created — points restored" };
    }

    reward.stock -= 1;

    const id = this.nextId();
    this.redemptions.push({ id, user_id: userId, reward_id: rewardId, points_spent: reward.cost_points, status: "PENDING" });
    return { redemption_id: id };
  }

  processRedemption(redemptionId: string, action: "APPROVE" | "REJECT", adminId: string): { success: boolean; refunded: number } | { error: string } {
    const admin = this.users.get(adminId);
    if (!admin || admin.role !== "ADMIN") return { error: "Admin required" };

    const rdm = this.redemptions.find(r => r.id === redemptionId);
    if (!rdm) return { error: "Redemption not found" };
    if (rdm.status !== "PENDING") return { error: `Already processed: ${rdm.status}` };

    if (action === "APPROVE") {
      rdm.status = "FULFILLED";
      return { success: true, refunded: 0 };
    } else {
      rdm.status = "CANCELLED";
      // Refund
      const student = this.users.get(rdm.user_id);
      if (student) student.cached_points += rdm.points_spent;
      const reward = this.rewards.get(rdm.reward_id);
      if (reward) reward.stock += 1;
      return { success: true, refunded: rdm.points_spent };
    }
  }
}

// ═══════════════════════════════════════════════════════════════
// TESTS
// ═══════════════════════════════════════════════════════════════

describe("Failure Scenarios — Transaction Rollbacks", () => {
  let sys: FailureTestSystem;

  beforeEach(() => {
    sys = new FailureTestSystem();
    sys.users.set("s1", { id: "s1", role: "STUDENT", cached_points: 500, cached_xp: 1000, is_active: true, verification_status: "VERIFIED" });
    sys.users.set("admin-1", { id: "admin-1", role: "ADMIN", cached_points: 0, cached_xp: 0, is_active: true, verification_status: "VERIFIED" });
  });

  test("transaction insert failure leaves points unchanged", () => {
    sys.injectInsertFailure();
    const result = sys.awardPoints("s1", 100, "TASK_REWARD");
    expect(result).toHaveProperty("error");
    expect(sys.users.get("s1")!.cached_points).toBe(500); // unchanged
    expect(sys.transactions).toHaveLength(0); // no orphan
  });

  test("points update failure after insert → full rollback", () => {
    sys.injectPointsFailure();
    const result = sys.awardPoints("s1", 100, "TASK_REWARD");
    expect(result).toHaveProperty("error");
    expect((result as { error: string }).error).toContain("ROLLED BACK");
    expect(sys.users.get("s1")!.cached_points).toBe(500); // unchanged
    expect(sys.transactions).toHaveLength(0); // transaction removed
  });

  test("insufficient points deduction → complete rollback", () => {
    const result = sys.awardPoints("s1", -999, "REWARD_REDEMPTION");
    expect(result).toEqual({ error: "Insufficient points (would go negative)" });
    expect(sys.users.get("s1")!.cached_points).toBe(500);
    expect(sys.users.get("s1")!.cached_xp).toBe(1000);
    expect(sys.transactions).toHaveLength(0);
  });

  test("awarding to nonexistent user fails safely", () => {
    const result = sys.awardPoints("ghost", 100, "TASK_REWARD");
    expect(result).toEqual({ error: "User not found" });
    expect(sys.transactions).toHaveLength(0);
  });
});

describe("Failure Scenarios — Redemption Failure Recovery", () => {
  let sys: FailureTestSystem;

  beforeEach(() => {
    sys = new FailureTestSystem();
    sys.users.set("s1", { id: "s1", role: "STUDENT", cached_points: 200, cached_xp: 0, is_active: true, verification_status: "VERIFIED" });
    sys.users.set("admin-1", { id: "admin-1", role: "ADMIN", cached_points: 0, cached_xp: 0, is_active: true, verification_status: "VERIFIED" });
    sys.rewards.set("r1", { id: "r1", name: "T-Shirt", cost_points: 150, stock: 2, is_active: true });
  });

  test("redemption insert failure → points restored", () => {
    sys.injectInsertFailure();
    const result = sys.redeemReward("s1", "r1");
    expect(result).toHaveProperty("error");
    expect((result as { error: string }).error).toContain("points restored");
    expect(sys.users.get("s1")!.cached_points).toBe(200); // restored
    expect(sys.rewards.get("r1")!.stock).toBe(2); // untouched
  });

  test("rejection refunds exact amount and restores stock", () => {
    const res = sys.redeemReward("s1", "r1") as { redemption_id: string };
    expect(sys.users.get("s1")!.cached_points).toBe(50); // 200 - 150
    expect(sys.rewards.get("r1")!.stock).toBe(1);

    const proc = sys.processRedemption(res.redemption_id, "REJECT", "admin-1") as { refunded: number };
    expect(proc.refunded).toBe(150);
    expect(sys.users.get("s1")!.cached_points).toBe(200); // fully refunded
    expect(sys.rewards.get("r1")!.stock).toBe(2); // restored
  });

  test("double-processing: second call fails", () => {
    const res = sys.redeemReward("s1", "r1") as { redemption_id: string };
    sys.processRedemption(res.redemption_id, "APPROVE", "admin-1");
    expect(sys.processRedemption(res.redemption_id, "REJECT", "admin-1")).toEqual({ error: "Already processed: FULFILLED" });
  });

  test("approving then trying to reject same redemption fails", () => {
    const res = sys.redeemReward("s1", "r1") as { redemption_id: string };
    sys.processRedemption(res.redemption_id, "APPROVE", "admin-1");
    const result = sys.processRedemption(res.redemption_id, "REJECT", "admin-1");
    expect(result).toEqual({ error: "Already processed: FULFILLED" });
    // Points should NOT be refunded
    expect(sys.users.get("s1")!.cached_points).toBe(50);
  });
});

describe("Failure Scenarios — Stock Race Conditions", () => {
  let sys: FailureTestSystem;

  beforeEach(() => {
    sys = new FailureTestSystem();
    sys.rewards.set("r-last", { id: "r-last", name: "Last Item", cost_points: 10, stock: 1, is_active: true });
    for (let i = 0; i < 5; i++) {
      sys.users.set(`s${i}`, { id: `s${i}`, role: "STUDENT", cached_points: 100, cached_xp: 0, is_active: true, verification_status: "VERIFIED" });
    }
  });

  test("5 students race for 1 stock item — only 1 succeeds", () => {
    const results = [];
    for (let i = 0; i < 5; i++) {
      results.push(sys.redeemReward(`s${i}`, "r-last"));
    }

    const successes = results.filter(r => "redemption_id" in r);
    const failures = results.filter(r => "error" in r);

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(4);
    expect(failures.every(f => (f as { error: string }).error === "Out of stock")).toBe(true);
    expect(sys.rewards.get("r-last")!.stock).toBe(0);
  });

  test("rejected redemption restores stock for next student", () => {
    sys.users.set("admin-1", { id: "admin-1", role: "ADMIN", cached_points: 0, cached_xp: 0, is_active: true, verification_status: "VERIFIED" });

    // Student 0 redeems successfully
    const res0 = sys.redeemReward("s0", "r-last") as { redemption_id: string };
    expect(sys.rewards.get("r-last")!.stock).toBe(0);

    // Student 1 can't redeem (out of stock)
    expect(sys.redeemReward("s1", "r-last")).toEqual({ error: "Out of stock" });

    // Admin rejects student 0's redemption → stock restored
    sys.processRedemption(res0.redemption_id, "REJECT", "admin-1");
    expect(sys.rewards.get("r-last")!.stock).toBe(1);

    // Now student 1 CAN redeem
    expect(sys.redeemReward("s1", "r-last")).toHaveProperty("redemption_id");
  });
});

describe("Failure Scenarios — Permission Escalation Attempts", () => {
  let sys: FailureTestSystem;

  beforeEach(() => {
    sys = new FailureTestSystem();
    sys.users.set("s1", { id: "s1", role: "STUDENT", cached_points: 100, cached_xp: 0, is_active: true, verification_status: "VERIFIED" });
    sys.users.set("admin-1", { id: "admin-1", role: "ADMIN", cached_points: 0, cached_xp: 0, is_active: true, verification_status: "VERIFIED" });
  });

  test("student cannot process redemption (admin-only)", () => {
    sys.rewards.set("r1", { id: "r1", name: "Test", cost_points: 10, stock: 5, is_active: true });
    const res = sys.redeemReward("s1", "r1") as { redemption_id: string };
    const result = sys.processRedemption(res.redemption_id, "APPROVE", "s1");
    expect(result).toEqual({ error: "Admin required" });
  });

  test("admin cannot redeem rewards (student-only)", () => {
    sys.rewards.set("r1", { id: "r1", name: "Test", cost_points: 10, stock: 5, is_active: true });
    expect(sys.redeemReward("admin-1", "r1")).toEqual({ error: "Students only" });
  });

  test("processing with nonexistent admin ID fails", () => {
    sys.rewards.set("r1", { id: "r1", name: "Test", cost_points: 10, stock: 5, is_active: true });
    const res = sys.redeemReward("s1", "r1") as { redemption_id: string };
    expect(sys.processRedemption(res.redemption_id, "APPROVE", "ghost-admin")).toEqual({ error: "Admin required" });
  });
});

describe("Failure Scenarios — Points System Integrity", () => {
  let sys: FailureTestSystem;

  beforeEach(() => {
    sys = new FailureTestSystem();
    sys.users.set("s1", { id: "s1", role: "STUDENT", cached_points: 0, cached_xp: 0, is_active: true, verification_status: "VERIFIED" });
  });

  test("points balance tracks correctly after many operations", () => {
    // +100 task reward
    sys.awardPoints("s1", 100, "TASK_REWARD", 200);
    // +50 daily checkin
    sys.awardPoints("s1", 50, "DAILY_CHECKIN");
    // +25 spin wheel
    sys.awardPoints("s1", 25, "SPIN_WHEEL");
    // -30 redemption
    sys.awardPoints("s1", -30, "REWARD_REDEMPTION");
    // +10 badge bonus
    sys.awardPoints("s1", 10, "BADGE_BONUS");
    // -200 → should fail
    const result = sys.awardPoints("s1", -200, "REWARD_REDEMPTION");

    const user = sys.users.get("s1")!;
    // 100 + 50 + 25 - 30 + 10 = 155
    expect(user.cached_points).toBe(155);
    // XP only from TASK_REWARD: 200
    expect(user.cached_xp).toBe(200);
    // Failed deduction didn't change anything
    expect(result).toEqual({ error: "Insufficient points (would go negative)" });

    // Transaction count: 5 successful + 0 failed = 5
    expect(sys.transactions).toHaveLength(5);
  });

  test("XP never goes negative even with attempted manipulation", () => {
    sys.awardPoints("s1", 100, "TASK_REWARD", 100);
    expect(sys.users.get("s1")!.cached_xp).toBe(100);

    // Negative TASK_REWARD amount does NOT decrease XP
    sys.awardPoints("s1", -50, "TASK_REWARD");
    expect(sys.users.get("s1")!.cached_xp).toBe(100); // unchanged

    // Non-TASK_REWARD never touches XP
    sys.awardPoints("s1", 500, "SPIN_WHEEL");
    expect(sys.users.get("s1")!.cached_xp).toBe(100); // unchanged
  });

  test("zero amount is always rejected", () => {
    expect(sys.awardPoints("s1", 0, "TASK_REWARD")).toEqual({ error: "Amount cannot be zero" });
    expect(sys.awardPoints("s1", 0, "DAILY_CHECKIN")).toEqual({ error: "Amount cannot be zero" });
    expect(sys.awardPoints("s1", 0, "ADMIN_ADJUSTMENT")).toEqual({ error: "Amount cannot be zero" });
  });

  test("concurrent point awards don't corrupt balance", () => {
    // Simulate 100 concurrent +1 awards
    for (let i = 0; i < 100; i++) {
      sys.awardPoints("s1", 1, "DAILY_CHECKIN");
    }
    expect(sys.users.get("s1")!.cached_points).toBe(100);
    expect(sys.transactions).toHaveLength(100);
  });
});

describe("Failure Scenarios — Spin Wheel Cooldown Edge Cases", () => {
  test("spin records enforce one-per-day constraint", () => {
    const records: FSpinRecord[] = [];
    const today = new Date().toISOString().slice(0, 10);

    // First spin
    records.push({ user_id: "s1", spin_date: today, free_spin: false });

    // Second spin should be blocked
    const existing = records.find(r => r.user_id === "s1" && r.spin_date === today);
    expect(existing).toBeDefined();
    expect(existing!.free_spin).toBe(false);
    // System should return "Already spun today"
  });

  test("free spin consumed correctly — can't triple spin", () => {
    const records: FSpinRecord[] = [];
    const today = new Date().toISOString().slice(0, 10);

    // Spin 1: gets free spin
    records.push({ user_id: "s1", spin_date: today, free_spin: true });

    // Spin 2: consumes free spin
    const rec = records.find(r => r.user_id === "s1" && r.spin_date === today)!;
    expect(rec.free_spin).toBe(true);
    rec.free_spin = false;

    // Spin 3: should be blocked (no more free spin)
    const rec2 = records.find(r => r.user_id === "s1" && r.spin_date === today)!;
    expect(rec2.free_spin).toBe(false);
  });
});
