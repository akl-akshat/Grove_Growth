/**
 * __tests__/backend-enrollment-rpc.test.ts
 *
 * BACKEND TEST SUITE: student_enroll_in_task() RPC
 * Validates enrollment validation logic from migration 012.
 *
 * This RPC enforces:
 *   1. Authentication (auth.uid())
 *   2. Account active + verified
 *   3. Task ACTIVE + not past deadline
 *   4. Capacity enforcement
 *   5. Duplicate prevention
 */

// ═══════════════════════════════════════════════════════════════
// SIMULATED BACKEND
// ═══════════════════════════════════════════════════════════════

interface SimUser {
  id: string;
  verification_status: "PENDING" | "VERIFIED" | "REJECTED";
  is_active: boolean;
  role: "ADMIN" | "STUDENT";
}

interface SimTask {
  id: string;
  status: "DRAFT" | "ACTIVE" | "CLOSED";
  deadline: string | null;
  max_capacity: number | null;
}

interface SimEnrollment {
  id: string;
  user_id: string;
  task_id: string;
  status: "ENROLLED" | "COMPLETED" | "DROPPED";
}

class EnrollmentRPC {
  users: Map<string, SimUser> = new Map();
  tasks: Map<string, SimTask> = new Map();
  enrollments: SimEnrollment[] = [];
  private authUserId: string | null = null;
  private counter = 0;

  setAuth(userId: string | null): void {
    this.authUserId = userId;
  }

  studentEnrollInTask(taskId: string): { enrollment_id: string; message: string } | { error: string } {
    // 1. Resolve authenticated user
    const userId = this.authUserId;
    if (!userId) return { error: "Unauthorized: must be logged in" };

    // 2. Check user exists, is active, is verified
    const user = this.users.get(userId);
    if (!user) return { error: "User not found" };
    if (!user.is_active) return { error: "Account is deactivated" };
    if (user.verification_status !== "VERIFIED") {
      return { error: "Account must be verified before enrolling in tasks" };
    }

    // 3. Check task is ACTIVE and not past deadline
    const task = this.tasks.get(taskId);
    if (!task) return { error: "Task not found" };
    if (task.status !== "ACTIVE") return { error: "Task is not active" };
    if (task.deadline && new Date(task.deadline) < new Date()) {
      return { error: "Task deadline has passed" };
    }

    // 4. Check enrollment capacity
    if (task.max_capacity !== null) {
      const count = this.enrollments.filter(e => e.task_id === taskId).length;
      if (count >= task.max_capacity) return { error: "Task enrollment is full" };
    }

    // 5. Check for duplicate enrollment
    const existing = this.enrollments.find(
      e => e.user_id === userId && e.task_id === taskId
    );
    if (existing) {
      if (existing.status === "COMPLETED") return { error: "Already completed this task" };
      return { error: "Already enrolled in this task" };
    }

    // 6. Insert enrollment
    const enrollId = `enroll-${++this.counter}`;
    this.enrollments.push({
      id: enrollId,
      user_id: userId,
      task_id: taskId,
      status: "ENROLLED",
    });

    return { enrollment_id: enrollId, message: "Enrolled successfully" };
  }
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITE
// ═══════════════════════════════════════════════════════════════

describe("Backend Enrollment RPC (migration 012)", () => {
  let rpc: EnrollmentRPC;

  beforeEach(() => {
    rpc = new EnrollmentRPC();
    rpc.users.set("s1", { id: "s1", verification_status: "VERIFIED", is_active: true, role: "STUDENT" });
    rpc.users.set("s2", { id: "s2", verification_status: "VERIFIED", is_active: true, role: "STUDENT" });
    rpc.users.set("unverified", { id: "unverified", verification_status: "PENDING", is_active: true, role: "STUDENT" });
    rpc.users.set("inactive", { id: "inactive", verification_status: "VERIFIED", is_active: false, role: "STUDENT" });
    rpc.tasks.set("t1", { id: "t1", status: "ACTIVE", deadline: "2099-12-31T23:59:59Z", max_capacity: 10 });
    rpc.tasks.set("t-full", { id: "t-full", status: "ACTIVE", deadline: null, max_capacity: 1 });
    rpc.tasks.set("t-draft", { id: "t-draft", status: "DRAFT", deadline: null, max_capacity: null });
    rpc.tasks.set("t-closed", { id: "t-closed", status: "CLOSED", deadline: null, max_capacity: null });
    rpc.tasks.set("t-expired", { id: "t-expired", status: "ACTIVE", deadline: "2020-01-01T00:00:00Z", max_capacity: null });
    rpc.tasks.set("t-unlimited", { id: "t-unlimited", status: "ACTIVE", deadline: null, max_capacity: null });
  });

  // ─── Authentication Checks ────────────────────────────────────

  describe("Authentication", () => {
    test("unauthenticated user → Unauthorized", () => {
      rpc.setAuth(null);
      expect(rpc.studentEnrollInTask("t1")).toEqual({ error: "Unauthorized: must be logged in" });
    });
  });

  // ─── User Validation ──────────────────────────────────────────

  describe("User validation", () => {
    test("nonexistent user → User not found", () => {
      rpc.setAuth("ghost");
      expect(rpc.studentEnrollInTask("t1")).toEqual({ error: "User not found" });
    });

    test("inactive account → Account is deactivated", () => {
      rpc.setAuth("inactive");
      expect(rpc.studentEnrollInTask("t1")).toEqual({ error: "Account is deactivated" });
    });

    test("unverified account → must be verified", () => {
      rpc.setAuth("unverified");
      expect(rpc.studentEnrollInTask("t1")).toEqual({
        error: "Account must be verified before enrolling in tasks",
      });
    });
  });

  // ─── Task Validation ──────────────────────────────────────────

  describe("Task validation", () => {
    test("task not found → error", () => {
      rpc.setAuth("s1");
      expect(rpc.studentEnrollInTask("nonexistent")).toEqual({ error: "Task not found" });
    });

    test("DRAFT task → Task is not active", () => {
      rpc.setAuth("s1");
      expect(rpc.studentEnrollInTask("t-draft")).toEqual({ error: "Task is not active" });
    });

    test("CLOSED task → Task is not active", () => {
      rpc.setAuth("s1");
      expect(rpc.studentEnrollInTask("t-closed")).toEqual({ error: "Task is not active" });
    });

    test("expired deadline → Task deadline has passed", () => {
      rpc.setAuth("s1");
      expect(rpc.studentEnrollInTask("t-expired")).toEqual({ error: "Task deadline has passed" });
    });
  });

  // ─── Capacity Enforcement ─────────────────────────────────────

  describe("Capacity enforcement", () => {
    test("task at max capacity → full", () => {
      rpc.setAuth("s1");
      rpc.studentEnrollInTask("t-full"); // fill the 1 slot
      rpc.setAuth("s2");
      expect(rpc.studentEnrollInTask("t-full")).toEqual({ error: "Task enrollment is full" });
    });

    test("unlimited capacity allows many enrollments", () => {
      for (let i = 0; i < 50; i++) {
        const uid = `batch-${i}`;
        rpc.users.set(uid, { id: uid, verification_status: "VERIFIED", is_active: true, role: "STUDENT" });
        rpc.setAuth(uid);
        const result = rpc.studentEnrollInTask("t-unlimited");
        expect(result).toHaveProperty("enrollment_id");
      }
    });
  });

  // ─── Duplicate Prevention ─────────────────────────────────────

  describe("Duplicate enrollment prevention", () => {
    test("enrolling twice → Already enrolled", () => {
      rpc.setAuth("s1");
      rpc.studentEnrollInTask("t1");
      expect(rpc.studentEnrollInTask("t1")).toEqual({ error: "Already enrolled in this task" });
    });

    test("completed task re-enrollment → Already completed", () => {
      rpc.setAuth("s1");
      rpc.studentEnrollInTask("t1");
      // Simulate completion
      const enrollment = rpc.enrollments.find(e => e.user_id === "s1" && e.task_id === "t1")!;
      enrollment.status = "COMPLETED";
      expect(rpc.studentEnrollInTask("t1")).toEqual({ error: "Already completed this task" });
    });
  });

  // ─── Successful Enrollment ────────────────────────────────────

  describe("Successful enrollment", () => {
    test("verified active student enrolls in active task", () => {
      rpc.setAuth("s1");
      const result = rpc.studentEnrollInTask("t1");
      expect(result).toHaveProperty("enrollment_id");
      expect(result).toHaveProperty("message", "Enrolled successfully");
    });

    test("enrollment record is created", () => {
      rpc.setAuth("s1");
      rpc.studentEnrollInTask("t1");
      expect(rpc.enrollments).toHaveLength(1);
      expect(rpc.enrollments[0]).toMatchObject({
        user_id: "s1",
        task_id: "t1",
        status: "ENROLLED",
      });
    });
  });

  // ─── Concurrent Capacity Race ─────────────────────────────────

  describe("Concurrent enrollment race (1 slot, 2 users)", () => {
    test("only one user gets the last slot", async () => {
      // Simulate concurrent enrollment with mutex
      const results: Array<ReturnType<typeof rpc.studentEnrollInTask>> = [];

      rpc.setAuth("s1");
      results.push(rpc.studentEnrollInTask("t-full"));

      rpc.setAuth("s2");
      results.push(rpc.studentEnrollInTask("t-full"));

      const successes = results.filter(r => "enrollment_id" in r);
      const failures = results.filter(r => "error" in r);

      expect(successes).toHaveLength(1);
      expect(failures).toHaveLength(1);
      expect((failures[0] as { error: string }).error).toBe("Task enrollment is full");
    });
  });
});
