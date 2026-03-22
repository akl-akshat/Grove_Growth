/**
 * __tests__/concurrency.test.ts
 *
 * STEP 2: Concurrency Testing
 * Simulates race conditions in enrollment, submission, and review flows.
 * Tests: double enrollment, capacity race, double review, concurrent submissions.
 */

// ═══════════════════════════════════════════════════════════════
// SIMULATED DB LAYER (for concurrency testing without real DB)
// ═══════════════════════════════════════════════════════════════

class SimulatedDB {
  private enrollments: Array<{ user_id: string; task_id: string }> = [];
  private submissions: Map<string, { status: string }> = new Map();
  private taskCapacity: Map<string, number> = new Map();
  private mutex = new Set<string>(); // simple lock simulation

  setCapacity(taskId: string, capacity: number) {
    this.taskCapacity.set(taskId, capacity);
  }

  getEnrollmentCount(taskId: string): number {
    return this.enrollments.filter(e => e.task_id === taskId).length;
  }

  /**
   * Atomically enroll — simulates SELECT ... FOR UPDATE + INSERT.
   * Uses mutex to prevent concurrent duplicate enrollments (mirrors DB UNIQUE constraint).
   * BUG DISCOVERY: Without this lock, concurrent calls both pass the uniqueness
   * check before either inserts — proving DB-level constraints are essential.
   */
  async enroll(userId: string, taskId: string): Promise<{ success: boolean; error?: string }> {
    const lockKey = `enroll:${taskId}`;

    // Acquire lock (simulates SELECT ... FOR UPDATE on task row)
    while (this.mutex.has(lockKey)) {
      await new Promise(r => setTimeout(r, 1));
    }
    this.mutex.add(lockKey);

    try {
      // Check for duplicate (inside lock)
      const exists = this.enrollments.some(e => e.user_id === userId && e.task_id === taskId);
      if (exists) return { success: false, error: "Already enrolled" };

      // Check capacity
      const cap = this.taskCapacity.get(taskId);
      if (cap !== undefined) {
        const count = this.getEnrollmentCount(taskId);
        if (count >= cap) return { success: false, error: "Task is full" };
      }

      // Insert
      this.enrollments.push({ user_id: userId, task_id: taskId });
      return { success: true };
    } finally {
      this.mutex.delete(lockKey);
    }
  }

  /**
   * Review submission atomically — simulates SELECT ... FOR UPDATE
   */
  async reviewSubmission(submissionId: string, action: string): Promise<{ success: boolean; error?: string }> {
    const sub = this.submissions.get(submissionId);
    if (!sub) return { success: false, error: "Not found" };

    // Lock check
    if (this.mutex.has(submissionId)) {
      return { success: false, error: "Submission is being reviewed by another admin" };
    }

    this.mutex.add(submissionId);

    // Simulate delay
    await new Promise(r => setTimeout(r, 5));

    if (sub.status !== "PENDING") {
      this.mutex.delete(submissionId);
      return { success: false, error: "Already reviewed" };
    }

    sub.status = action;
    this.mutex.delete(submissionId);
    return { success: true };
  }

  addSubmission(id: string) {
    this.submissions.set(id, { status: "PENDING" });
  }

  getSubmission(id: string) { return this.submissions.get(id); }

  reset() {
    this.enrollments = [];
    this.submissions.clear();
    this.taskCapacity.clear();
    this.mutex.clear();
  }
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITE: Concurrency
// ═══════════════════════════════════════════════════════════════

describe("Concurrency Testing", () => {
  const db = new SimulatedDB();

  beforeEach(() => db.reset());

  // ─── Enrollment Race Conditions ──────────────────────────────

  describe("Enrollment race conditions", () => {
    test("2 users enrolling simultaneously in capacity=1 task — only 1 succeeds", async () => {
      db.setCapacity("task-limited", 1);

      const [result1, result2] = await Promise.all([
        db.enroll("user-A", "task-limited"),
        db.enroll("user-B", "task-limited"),
      ]);

      const successes = [result1, result2].filter(r => r.success);
      const failures = [result1, result2].filter(r => !r.success);

      expect(successes.length).toBe(1);
      expect(failures.length).toBe(1);
      expect(failures[0].error).toContain("full");
    });

    test("5 users enrolling in capacity=3 task — exactly 3 succeed", async () => {
      db.setCapacity("task-3spots", 3);

      const results = await Promise.all([
        db.enroll("user-1", "task-3spots"),
        db.enroll("user-2", "task-3spots"),
        db.enroll("user-3", "task-3spots"),
        db.enroll("user-4", "task-3spots"),
        db.enroll("user-5", "task-3spots"),
      ]);

      const successes = results.filter(r => r.success);
      expect(successes.length).toBe(3);
      expect(db.getEnrollmentCount("task-3spots")).toBe(3);
    });

    test("same user cannot double-enroll even under concurrency", async () => {
      db.setCapacity("task-normal", 10);

      const [r1, r2] = await Promise.all([
        db.enroll("user-X", "task-normal"),
        db.enroll("user-X", "task-normal"),
      ]);

      const successes = [r1, r2].filter(r => r.success);
      // At least one should fail (duplicate check)
      expect(successes.length).toBeLessThanOrEqual(1);
    });

    test("unlimited capacity task allows all enrollments", async () => {
      // No capacity set = unlimited

      const results = await Promise.all(
        Array.from({ length: 10 }, (_, i) => db.enroll(`user-${i}`, "task-unlimited"))
      );

      expect(results.every(r => r.success)).toBe(true);
      expect(db.getEnrollmentCount("task-unlimited")).toBe(10);
    });
  });

  // ─── Review Race Conditions ──────────────────────────────────

  describe("Review race conditions", () => {
    test("two admins reviewing same submission — only one succeeds", async () => {
      db.addSubmission("sub-race");

      const [r1, r2] = await Promise.all([
        db.reviewSubmission("sub-race", "APPROVED"),
        db.reviewSubmission("sub-race", "REJECTED"),
      ]);

      const successes = [r1, r2].filter(r => r.success);
      expect(successes.length).toBe(1);

      // Verify final status is the one from the successful review
      const sub = db.getSubmission("sub-race");
      expect(["APPROVED", "REJECTED"]).toContain(sub!.status);
    });

    test("reviewing already-reviewed submission fails", async () => {
      db.addSubmission("sub-done");
      await db.reviewSubmission("sub-done", "APPROVED");

      const result = await db.reviewSubmission("sub-done", "REJECTED");
      expect(result.success).toBe(false);
      expect(result.error).toContain("Already reviewed");
    });

    test("reviewing non-existent submission fails", async () => {
      const result = await db.reviewSubmission("sub-ghost", "APPROVED");
      expect(result.success).toBe(false);
      expect(result.error).toContain("Not found");
    });
  });

  // ─── Enrollment Count Integrity ──────────────────────────────

  describe("Enrollment count integrity", () => {
    test("enrollment count never exceeds capacity after concurrent enrollments", async () => {
      db.setCapacity("task-tight", 2);

      await Promise.all(
        Array.from({ length: 10 }, (_, i) => db.enroll(`user-${i}`, "task-tight"))
      );

      expect(db.getEnrollmentCount("task-tight")).toBe(2);
    });

    test("sequential enrollments respect capacity", async () => {
      db.setCapacity("task-seq", 3);

      for (let i = 0; i < 5; i++) {
        await db.enroll(`user-${i}`, "task-seq");
      }

      expect(db.getEnrollmentCount("task-seq")).toBe(3);
    });
  });
});
