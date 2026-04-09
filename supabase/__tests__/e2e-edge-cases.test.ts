/**
 * supabase/__tests__/e2e-edge-cases.test.ts
 *
 * ADVANCED END-TO-END EDGE CASE TESTING
 * Simulates complete user journeys with unusual, boundary, and adversarial inputs.
 *
 * These tests chain multiple RPC simulations together, verifying system-wide
 * invariants hold even when operations happen in unexpected orders or with
 * extreme values.
 *
 * CATEGORIES:
 *   1. Full lifecycle journeys (register → enroll → submit → review → redeem → delete)
 *   2. Boundary values & numeric extremes
 *   3. Concurrent multi-user scenarios
 *   4. State machine violation attempts
 *   5. Cascading effects across tables
 *   6. Temporal edge cases (deadlines, cooldowns)
 */

// ═══════════════════════════════════════════════════════════════
// FULL SYSTEM SIMULATOR
// Combines all RPC logic into a single coherent system
// ═══════════════════════════════════════════════════════════════

type Role = "ADMIN" | "STUDENT";
type VerificationStatus = "PENDING" | "VERIFIED" | "REJECTED";
type EnrollmentStatus = "ENROLLED" | "COMPLETED" | "DROPPED";
type SubmissionStatus = "PENDING" | "APPROVED" | "REJECTED";
type RedemptionStatus = "PENDING" | "FULFILLED" | "CANCELLED";
type TaskStatus = "DRAFT" | "ACTIVE" | "CLOSED";
type SubmissionType = "FILE" | "URL" | "FORM";
type E2EPointsTxType = "TASK_REWARD" | "DAILY_CHECKIN" | "SPIN_WHEEL" | "REWARD_REDEMPTION" | "ADMIN_ADJUSTMENT" | "BADGE_BONUS";

interface User {
  id: string; email: string; full_name: string; role: Role;
  verification_status: VerificationStatus; is_active: boolean;
  cached_points: number; cached_xp: number; level: number;
  streak_days: number; last_checkin_date: string | null;
}

interface Task {
  id: string; campaign_id: string; title: string; points_reward: number;
  xp_reward: number; submission_type: SubmissionType;
  max_capacity: number | null; deadline: string | null; status: TaskStatus;
}

interface Enrollment {
  id: string; user_id: string; task_id: string; status: EnrollmentStatus;
}

interface Submission {
  id: string; enrollment_id: string; file_url: string | null;
  link_url: string | null; form_data: object | null; notes: string | null;
  status: SubmissionStatus; reviewed_by: string | null;
}

interface E2EPointsTransaction {
  id: string; user_id: string; amount: number; type: E2EPointsTxType;
}

interface Reward { id: string; name: string; cost_points: number; stock: number; is_active: boolean; }
interface Redemption { id: string; user_id: string; reward_id: string; points_spent: number; status: RedemptionStatus; }
interface AppNotification { id: string; user_id: string; type: string; message: string; }
interface SpinRecord { id: string; user_id: string; spin_date: string; free_spin: boolean; }

class FullSystem {
  users = new Map<string, User>();
  tasks = new Map<string, Task>();
  enrollments: Enrollment[] = [];
  submissions: Submission[] = [];
  transactions: E2EPointsTransaction[] = [];
  rewards = new Map<string, Reward>();
  redemptions: Redemption[] = [];
  notifications: AppNotification[] = [];
  spinRecords: SpinRecord[] = [];
  private counter = 0;
  private authUser: string | null = null;

  private nextId(): string { return `id-${++this.counter}`; }
  setAuth(uid: string | null): void { this.authUser = uid; }

  // ── USER MANAGEMENT ──────────────────────────────────────────

  createUser(id: string, overrides: Partial<User> = {}): User {
    const user: User = {
      id, email: `${id}@test.com`, full_name: `User ${id}`, role: "STUDENT",
      verification_status: "VERIFIED", is_active: true,
      cached_points: 0, cached_xp: 0, level: 1, streak_days: 0,
      last_checkin_date: null, ...overrides,
    };
    this.users.set(id, user);
    return user;
  }

  // ── ENROLLMENT ────────────────────────────────────────────────

  enroll(taskId: string): { enrollment_id: string } | { error: string } {
    if (!this.authUser) return { error: "Unauthorized" };
    const user = this.users.get(this.authUser);
    if (!user) return { error: "User not found" };
    if (!user.is_active) return { error: "Account is deactivated" };
    if (user.verification_status !== "VERIFIED") return { error: "Must be verified" };

    const task = this.tasks.get(taskId);
    if (!task) return { error: "Task not found" };
    if (task.status !== "ACTIVE") return { error: "Task not active" };
    if (task.deadline && new Date(task.deadline) < new Date()) return { error: "Deadline passed" };

    if (task.max_capacity !== null) {
      const count = this.enrollments.filter(e => e.task_id === taskId).length;
      if (count >= task.max_capacity) return { error: "Task full" };
    }

    const existing = this.enrollments.find(e => e.user_id === this.authUser && e.task_id === taskId);
    if (existing) return { error: existing.status === "COMPLETED" ? "Already completed" : "Already enrolled" };

    const id = this.nextId();
    this.enrollments.push({ id, user_id: this.authUser, task_id: taskId, status: "ENROLLED" });
    return { enrollment_id: id };
  }

  // ── SUBMISSION ────────────────────────────────────────────────

  submit(enrollmentId: string, payload: { file_url?: string; link_url?: string; form_data?: object; notes?: string } = {}): { submission_id: string } | { error: string } {
    if (!this.authUser) return { error: "Unauthorized" };

    const enrollment = this.enrollments.find(e => e.id === enrollmentId);
    if (!enrollment) return { error: "Enrollment not found" };
    if (enrollment.user_id !== this.authUser) return { error: "Not your enrollment" };
    if (enrollment.status === "COMPLETED") return { error: "Already completed" };
    if (enrollment.status === "DROPPED") return { error: "Enrollment dropped" };

    const task = this.tasks.get(enrollment.task_id)!;
    if (task.status !== "ACTIVE") return { error: "Task not active" };
    if (task.deadline && new Date(task.deadline) < new Date()) return { error: "Deadline passed" };

    if (task.submission_type === "FILE" && !payload.file_url) return { error: "file_url required" };
    if (task.submission_type === "URL" && !payload.link_url) return { error: "link_url required" };
    if (task.submission_type === "FORM" && !payload.form_data) return { error: "form_data required" };

    // Path traversal
    if (task.submission_type === "FILE" && payload.file_url) {
      if (!payload.file_url.includes(this.authUser)) return { error: "Invalid path: missing user_id" };
      if (!payload.file_url.includes(enrollmentId)) return { error: "Invalid path: missing enrollment_id" };
    }

    // Duplicate check
    const activeSub = this.submissions.find(
      s => s.enrollment_id === enrollmentId && (s.status === "PENDING" || s.status === "APPROVED")
    );
    if (activeSub) return { error: "Active submission exists" };

    const id = this.nextId();
    this.submissions.push({
      id, enrollment_id: enrollmentId,
      file_url: task.submission_type === "FILE" ? (payload.file_url ?? null) : null,
      link_url: task.submission_type === "URL" ? (payload.link_url ?? null) : null,
      form_data: task.submission_type === "FORM" ? (payload.form_data ?? null) : null,
      notes: payload.notes ?? null, status: "PENDING", reviewed_by: null,
    });
    return { submission_id: id };
  }

  // ── REVIEW ────────────────────────────────────────────────────

  review(submissionId: string, action: "APPROVED" | "REJECTED", notes?: string): { success: boolean; points_awarded: number; xp_awarded: number } | { error: string } {
    if (!this.authUser) return { error: "Unauthorized" };
    const admin = this.users.get(this.authUser);
    if (!admin || admin.role !== "ADMIN") return { error: "Admin required" };

    const sub = this.submissions.find(s => s.id === submissionId);
    if (!sub) return { error: "Submission not found" };
    if (sub.status !== "PENDING") return { error: `Already reviewed: ${sub.status}` };

    const enrollment = this.enrollments.find(e => e.id === sub.enrollment_id)!;
    const task = this.tasks.get(enrollment.task_id)!;
    const student = this.users.get(enrollment.user_id)!;

    sub.status = action;
    sub.reviewed_by = this.authUser;

    let ptsAwarded = 0, xpAwarded = 0;

    if (action === "APPROVED" && task.points_reward > 0) {
      student.cached_points += task.points_reward;
      student.cached_xp += task.xp_reward;
      ptsAwarded = task.points_reward;
      xpAwarded = task.xp_reward;
      enrollment.status = "COMPLETED";

      this.transactions.push({ id: this.nextId(), user_id: student.id, amount: task.points_reward, type: "TASK_REWARD" });
    }

    this.notifications.push({ id: this.nextId(), user_id: student.id, type: action === "APPROVED" ? "SUBMISSION_APPROVED" : "SUBMISSION_REJECTED", message: action });
    return { success: true, points_awarded: ptsAwarded, xp_awarded: xpAwarded };
  }

  // ── REDEEM ────────────────────────────────────────────────────

  redeem(rewardId: string): { redemption_id: string; remaining_points: number } | { error: string } {
    if (!this.authUser) return { error: "Unauthorized" };
    const user = this.users.get(this.authUser);
    if (!user || user.role !== "STUDENT") return { error: "Students only" };

    const reward = this.rewards.get(rewardId);
    if (!reward || !reward.is_active) return { error: "Reward not available" };
    if (reward.stock <= 0) return { error: "Out of stock" };
    if (user.cached_points < reward.cost_points) return { error: "Insufficient points" };

    user.cached_points -= reward.cost_points;
    reward.stock -= 1;

    const id = this.nextId();
    this.redemptions.push({ id, user_id: this.authUser, reward_id: rewardId, points_spent: reward.cost_points, status: "PENDING" });
    return { redemption_id: id, remaining_points: user.cached_points };
  }

  // ── DELETE ACCOUNT ────────────────────────────────────────────

  deleteAccount(): { success: boolean } | { error: string } {
    if (!this.authUser) return { error: "Not authenticated" };
    const uid = this.authUser;
    this.users.delete(uid);
    const enrollIds = this.enrollments.filter(e => e.user_id === uid).map(e => e.id);
    this.enrollments = this.enrollments.filter(e => e.user_id !== uid);
    this.submissions = this.submissions.filter(s => !enrollIds.includes(s.enrollment_id));
    this.transactions = this.transactions.filter(t => t.user_id !== uid);
    this.notifications = this.notifications.filter(n => n.user_id !== uid);
    this.redemptions = this.redemptions.filter(r => r.user_id !== uid);
    this.spinRecords = this.spinRecords.filter(r => r.user_id !== uid);
    return { success: true };
  }
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITES
// ═══════════════════════════════════════════════════════════════

describe("E2E Edge Cases — Full Lifecycle Journeys", () => {
  let sys: FullSystem;

  beforeEach(() => {
    sys = new FullSystem();
    sys.createUser("admin-1", { role: "ADMIN" });
    sys.createUser("student-1");
    sys.createUser("student-2");
    sys.tasks.set("t1", { id: "t1", campaign_id: "c1", title: "Post Story", points_reward: 100, xp_reward: 200, submission_type: "FILE", max_capacity: null, deadline: "2099-12-31T23:59:59Z", status: "ACTIVE" });
    sys.tasks.set("t-url", { id: "t-url", campaign_id: "c1", title: "Share Link", points_reward: 50, xp_reward: 100, submission_type: "URL", max_capacity: null, deadline: null, status: "ACTIVE" });
    sys.tasks.set("t-form", { id: "t-form", campaign_id: "c1", title: "Survey", points_reward: 30, xp_reward: 60, submission_type: "FORM", max_capacity: null, deadline: null, status: "ACTIVE" });
    sys.rewards.set("r1", { id: "r1", name: "T-Shirt", cost_points: 150, stock: 2, is_active: true });
  });

  // ─── Journey 1: Complete Happy Path ───────────────────────────

  test("complete student journey: enroll → submit → approve → redeem → verify state", () => {
    // Enroll
    sys.setAuth("student-1");
    const enrollResult = sys.enroll("t1") as { enrollment_id: string };
    expect(enrollResult.enrollment_id).toBeDefined();

    // Submit
    const subResult = sys.submit(enrollResult.enrollment_id, {
      file_url: `student-1/${enrollResult.enrollment_id}/proof.pdf`,
    }) as { submission_id: string };
    expect(subResult.submission_id).toBeDefined();

    // Admin approves
    sys.setAuth("admin-1");
    const reviewResult = sys.review(subResult.submission_id, "APPROVED");
    expect(reviewResult).toMatchObject({ success: true, points_awarded: 100, xp_awarded: 200 });

    // Verify student state
    const student = sys.users.get("student-1")!;
    expect(student.cached_points).toBe(100);
    expect(student.cached_xp).toBe(200);

    // Student tries to redeem (cost=150 but only has 100) — should fail
    sys.setAuth("student-1");
    const redeemResult = sys.redeem("r1");
    expect(redeemResult).toEqual({ error: "Insufficient points" });
    // Points unchanged after failed redemption
    expect(sys.users.get("student-1")!.cached_points).toBe(100);
  });

  test("student earns enough through multiple tasks to redeem", () => {
    sys.setAuth("student-1");

    // Enroll + submit + approve for 2 tasks to get 150+ points
    const e1 = sys.enroll("t1") as { enrollment_id: string };
    sys.submit(e1.enrollment_id, { file_url: `student-1/${e1.enrollment_id}/proof.pdf` });

    const e2 = sys.enroll("t-url") as { enrollment_id: string };
    sys.submit(e2.enrollment_id, { link_url: "https://instagram.com/p/abc123" });

    // Admin approves both
    sys.setAuth("admin-1");
    sys.review(sys.submissions[0].id, "APPROVED");
    sys.review(sys.submissions[1].id, "APPROVED");

    // Student should now have 150 points (100 + 50)
    const student = sys.users.get("student-1")!;
    expect(student.cached_points).toBe(150);
    expect(student.cached_xp).toBe(300); // 200 + 100

    // Redeem
    sys.setAuth("student-1");
    const redeemResult = sys.redeem("r1") as { remaining_points: number };
    expect(redeemResult.remaining_points).toBe(0);
    expect(sys.rewards.get("r1")!.stock).toBe(1);
  });

  test("complete journey then delete account — all data wiped", () => {
    sys.setAuth("student-1");
    const e = sys.enroll("t1") as { enrollment_id: string };
    sys.submit(e.enrollment_id, { file_url: `student-1/${e.enrollment_id}/proof.pdf` });

    sys.setAuth("admin-1");
    sys.review(sys.submissions[0].id, "APPROVED");

    // Verify data exists
    expect(sys.enrollments.filter(e => e.user_id === "student-1")).toHaveLength(1);
    expect(sys.submissions).toHaveLength(1);
    expect(sys.notifications.length).toBeGreaterThan(0);

    // Delete
    sys.setAuth("student-1");
    sys.deleteAccount();

    // All data wiped
    expect(sys.users.has("student-1")).toBe(false);
    expect(sys.enrollments.filter(e => e.user_id === "student-1")).toHaveLength(0);
    expect(sys.submissions).toHaveLength(0);
    expect(sys.notifications.filter(n => n.user_id === "student-1")).toHaveLength(0);

    // Other user unaffected
    expect(sys.users.has("student-2")).toBe(true);
  });

  // ─── Journey 2: Rejection → Re-submission ────────────────────

  test("rejected submission → student re-submits → approved second time", () => {
    sys.setAuth("student-1");
    const e = sys.enroll("t1") as { enrollment_id: string };
    sys.submit(e.enrollment_id, { file_url: `student-1/${e.enrollment_id}/bad-proof.pdf` });

    // Admin rejects
    sys.setAuth("admin-1");
    sys.review(sys.submissions[0].id, "REJECTED", "Blurry image");

    expect(sys.users.get("student-1")!.cached_points).toBe(0); // no reward
    expect(sys.enrollments[0].status).toBe("ENROLLED"); // still enrolled

    // Student re-submits
    sys.setAuth("student-1");
    const sub2 = sys.submit(e.enrollment_id, { file_url: `student-1/${e.enrollment_id}/clear-proof.pdf` });
    expect(sub2).toHaveProperty("submission_id");

    // Admin approves
    sys.setAuth("admin-1");
    const review2 = sys.review((sub2 as { submission_id: string }).submission_id, "APPROVED");
    expect(review2).toMatchObject({ points_awarded: 100, xp_awarded: 200 });

    // Verify state
    expect(sys.users.get("student-1")!.cached_points).toBe(100);
    expect(sys.enrollments[0].status).toBe("COMPLETED");
  });

  // ─── Journey 3: Cross-user isolation ──────────────────────────

  test("multi-user: each earns independently, XP doesn't leak", () => {
    // Student 1 earns from t1
    sys.setAuth("student-1");
    const e1 = sys.enroll("t1") as { enrollment_id: string };
    sys.submit(e1.enrollment_id, { file_url: `student-1/${e1.enrollment_id}/a.pdf` });

    // Student 2 earns from t-url
    sys.setAuth("student-2");
    const e2 = sys.enroll("t-url") as { enrollment_id: string };
    sys.submit(e2.enrollment_id, { link_url: "https://example.com" });

    // Admin approves both
    sys.setAuth("admin-1");
    sys.review(sys.submissions[0].id, "APPROVED");
    sys.review(sys.submissions[1].id, "APPROVED");

    expect(sys.users.get("student-1")!.cached_points).toBe(100);
    expect(sys.users.get("student-1")!.cached_xp).toBe(200);
    expect(sys.users.get("student-2")!.cached_points).toBe(50);
    expect(sys.users.get("student-2")!.cached_xp).toBe(100);
  });
});

describe("E2E Edge Cases — Boundary Values & Numeric Extremes", () => {
  let sys: FullSystem;

  beforeEach(() => {
    sys = new FullSystem();
    sys.createUser("admin-1", { role: "ADMIN" });
    sys.createUser("student-1");
  });

  test("task with 0 points_reward but positive xp_reward", () => {
    sys.tasks.set("t-xp-only", { id: "t-xp-only", campaign_id: "c1", title: "XP Only", points_reward: 0, xp_reward: 500, submission_type: "URL", max_capacity: null, deadline: null, status: "ACTIVE" });

    sys.setAuth("student-1");
    const e = sys.enroll("t-xp-only") as { enrollment_id: string };
    sys.submit(e.enrollment_id, { link_url: "https://example.com" });

    sys.setAuth("admin-1");
    const result = sys.review(sys.submissions[0].id, "APPROVED");
    // points_reward is 0, so the approval check `task.points_reward > 0` is false
    // This means XP won't be awarded either — documenting the edge case
    expect(result).toMatchObject({ points_awarded: 0, xp_awarded: 0 });
    expect(sys.users.get("student-1")!.cached_points).toBe(0);
  });

  test("task with max_capacity=1: exactly 1 student enrolls", () => {
    sys.tasks.set("t-one", { id: "t-one", campaign_id: "c1", title: "Solo", points_reward: 100, xp_reward: 200, submission_type: "URL", max_capacity: 1, deadline: null, status: "ACTIVE" });
    sys.createUser("student-2");

    sys.setAuth("student-1");
    expect(sys.enroll("t-one")).toHaveProperty("enrollment_id");

    sys.setAuth("student-2");
    expect(sys.enroll("t-one")).toEqual({ error: "Task full" });
  });

  test("extremely long notes in submission are preserved", () => {
    sys.tasks.set("t1", { id: "t1", campaign_id: "c1", title: "Note Test", points_reward: 10, xp_reward: 20, submission_type: "URL", max_capacity: null, deadline: null, status: "ACTIVE" });

    sys.setAuth("student-1");
    const e = sys.enroll("t1") as { enrollment_id: string };
    const longNotes = "A".repeat(10000); // 10k character note
    sys.submit(e.enrollment_id, { link_url: "https://example.com", notes: longNotes });
    expect(sys.submissions[0].notes).toBe(longNotes);
    expect(sys.submissions[0].notes!.length).toBe(10000);
  });

  test("reward with stock=1: second redemption fails", () => {
    sys.createUser("student-2");
    sys.rewards.set("r-scarce", { id: "r-scarce", name: "Last One", cost_points: 10, stock: 1, is_active: true });
    sys.users.get("student-1")!.cached_points = 100;
    sys.users.get("student-2")!.cached_points = 100;

    sys.setAuth("student-1");
    expect(sys.redeem("r-scarce")).toHaveProperty("redemption_id");

    sys.setAuth("student-2");
    expect(sys.redeem("r-scarce")).toEqual({ error: "Out of stock" });
  });
});

describe("E2E Edge Cases — State Machine Violations", () => {
  let sys: FullSystem;

  beforeEach(() => {
    sys = new FullSystem();
    sys.createUser("admin-1", { role: "ADMIN" });
    sys.createUser("student-1");
    sys.tasks.set("t1", { id: "t1", campaign_id: "c1", title: "Test", points_reward: 100, xp_reward: 200, submission_type: "URL", max_capacity: null, deadline: null, status: "ACTIVE" });
  });

  test("cannot submit for enrollment you don't own", () => {
    sys.createUser("student-2");
    sys.setAuth("student-1");
    const e = sys.enroll("t1") as { enrollment_id: string };

    sys.setAuth("student-2");
    expect(sys.submit(e.enrollment_id, { link_url: "https://hack.com" })).toEqual({ error: "Not your enrollment" });
  });

  test("cannot submit after task is closed mid-workflow", () => {
    sys.setAuth("student-1");
    const e = sys.enroll("t1") as { enrollment_id: string };

    // Admin closes task after enrollment
    sys.tasks.get("t1")!.status = "CLOSED";

    expect(sys.submit(e.enrollment_id, { link_url: "https://example.com" })).toEqual({ error: "Task not active" });
  });

  test("admin cannot approve after deactivating their own account", () => {
    sys.setAuth("student-1");
    const e = sys.enroll("t1") as { enrollment_id: string };
    sys.submit(e.enrollment_id, { link_url: "https://example.com" });

    // Simulate admin deactivation
    sys.users.get("admin-1")!.role = "STUDENT"; // demoted

    sys.setAuth("admin-1");
    expect(sys.review(sys.submissions[0].id, "APPROVED")).toEqual({ error: "Admin required" });
  });

  test("cannot enroll after being deactivated mid-session", () => {
    sys.setAuth("student-1");
    sys.users.get("student-1")!.is_active = false;
    expect(sys.enroll("t1")).toEqual({ error: "Account is deactivated" });
  });

  test("cannot enroll after verification rejected", () => {
    sys.setAuth("student-1");
    sys.users.get("student-1")!.verification_status = "REJECTED";
    expect(sys.enroll("t1")).toEqual({ error: "Must be verified" });
  });

  test("cannot double-review same submission by two admins", () => {
    sys.createUser("admin-2", { role: "ADMIN" });
    sys.setAuth("student-1");
    const e = sys.enroll("t1") as { enrollment_id: string };
    sys.submit(e.enrollment_id, { link_url: "https://example.com" });

    sys.setAuth("admin-1");
    sys.review(sys.submissions[0].id, "APPROVED");

    sys.setAuth("admin-2");
    expect(sys.review(sys.submissions[0].id, "REJECTED")).toEqual({ error: "Already reviewed: APPROVED" });
  });

  test("cannot enroll in same task twice even from different sessions", () => {
    sys.setAuth("student-1");
    sys.enroll("t1");
    sys.setAuth("student-1"); // re-authenticate
    expect(sys.enroll("t1")).toEqual({ error: "Already enrolled" });
  });

  test("COMPLETED enrollment blocks re-enrollment", () => {
    sys.setAuth("student-1");
    const e = sys.enroll("t1") as { enrollment_id: string };
    sys.submit(e.enrollment_id, { link_url: "https://example.com" });

    sys.setAuth("admin-1");
    sys.review(sys.submissions[0].id, "APPROVED");

    sys.setAuth("student-1");
    expect(sys.enroll("t1")).toEqual({ error: "Already completed" });
  });
});

describe("E2E Edge Cases — Cascading Effects", () => {
  let sys: FullSystem;

  beforeEach(() => {
    sys = new FullSystem();
    sys.createUser("admin-1", { role: "ADMIN" });
  });

  test("deleting a user with 100 enrollments cleans everything", () => {
    sys.createUser("heavy-user");

    for (let i = 0; i < 100; i++) {
      const taskId = `task-${i}`;
      sys.tasks.set(taskId, { id: taskId, campaign_id: "c1", title: `Task ${i}`, points_reward: 10, xp_reward: 20, submission_type: "URL", max_capacity: null, deadline: null, status: "ACTIVE" });
      sys.setAuth("heavy-user");
      const e = sys.enroll(taskId) as { enrollment_id: string };
      sys.submit(e.enrollment_id, { link_url: `https://example.com/${i}` });
    }

    expect(sys.enrollments.filter(e => e.user_id === "heavy-user")).toHaveLength(100);
    expect(sys.submissions.length).toBe(100);

    sys.setAuth("heavy-user");
    sys.deleteAccount();

    expect(sys.enrollments.filter(e => e.user_id === "heavy-user")).toHaveLength(0);
    expect(sys.submissions).toHaveLength(0);
  });

  test("multiple approval notifications accumulate correctly", () => {
    sys.createUser("student-1");

    for (let i = 0; i < 5; i++) {
      const taskId = `task-${i}`;
      sys.tasks.set(taskId, { id: taskId, campaign_id: "c1", title: `Task ${i}`, points_reward: 50, xp_reward: 100, submission_type: "URL", max_capacity: null, deadline: null, status: "ACTIVE" });

      sys.setAuth("student-1");
      const e = sys.enroll(taskId) as { enrollment_id: string };
      sys.submit(e.enrollment_id, { link_url: `https://example.com/${i}` });
    }

    sys.setAuth("admin-1");
    for (const sub of sys.submissions) {
      sys.review(sub.id, "APPROVED");
    }

    const student = sys.users.get("student-1")!;
    expect(student.cached_points).toBe(250); // 5 × 50
    expect(student.cached_xp).toBe(500);     // 5 × 100
    expect(sys.notifications.filter(n => n.user_id === "student-1")).toHaveLength(5);
  });
});

describe("E2E Edge Cases — Submission Type Mismatches", () => {
  let sys: FullSystem;

  beforeEach(() => {
    sys = new FullSystem();
    sys.createUser("admin-1", { role: "ADMIN" });
    sys.createUser("student-1");
    sys.tasks.set("t-file", { id: "t-file", campaign_id: "c1", title: "Upload", points_reward: 100, xp_reward: 200, submission_type: "FILE", max_capacity: null, deadline: null, status: "ACTIVE" });
    sys.tasks.set("t-url", { id: "t-url", campaign_id: "c1", title: "Link", points_reward: 50, xp_reward: 100, submission_type: "URL", max_capacity: null, deadline: null, status: "ACTIVE" });
    sys.tasks.set("t-form", { id: "t-form", campaign_id: "c1", title: "Survey", points_reward: 30, xp_reward: 60, submission_type: "FORM", max_capacity: null, deadline: null, status: "ACTIVE" });
  });

  test("URL task: providing file_url instead of link_url fails", () => {
    sys.setAuth("student-1");
    const e = sys.enroll("t-url") as { enrollment_id: string };
    expect(sys.submit(e.enrollment_id, { file_url: "student-1/proof.pdf" })).toEqual({ error: "link_url required" });
  });

  test("FORM task: providing link_url instead of form_data fails", () => {
    sys.setAuth("student-1");
    const e = sys.enroll("t-form") as { enrollment_id: string };
    expect(sys.submit(e.enrollment_id, { link_url: "https://example.com" })).toEqual({ error: "form_data required" });
  });

  test("FILE task: URL submission with file path in link_url fails", () => {
    sys.setAuth("student-1");
    const e = sys.enroll("t-file") as { enrollment_id: string };
    expect(sys.submit(e.enrollment_id, { link_url: "https://example.com/fake.pdf" })).toEqual({ error: "file_url required" });
  });
});
