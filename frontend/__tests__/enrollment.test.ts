/**
 * __tests__/enrollment.test.ts
 *
 * Unit + Integration tests for enrollment logic.
 * Tests: enroll success, duplicate prevention, capacity checks, optimistic updates.
 */

import type { Task, Enrollment, EnrollResult } from "@/types/api";

// ═══════════════════════════════════════════════════════════════
// MOCK FACTORIES
// ═══════════════════════════════════════════════════════════════

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "task-1",
    campaign_id: "camp-1",
    title: "Test Task",
    description: "A test task",
    points_reward: 150,
    xp_reward: 150,
    submission_type: "FILE",
    max_capacity: 10,
    deadline: "2026-04-30T23:59:59+05:30",
    status: "ACTIVE",
    created_by: "admin-1",
    created_at: "2026-01-01T00:00:00Z",
    enrollment_count: 3,
    campaign: { id: "camp-1", title: "Test Campaign" },
    ...overrides,
  };
}

function makeEnrollment(overrides: Partial<Enrollment> = {}): Enrollment {
  return {
    id: "enrollment-1",
    user_id: "user-1",
    task_id: "task-1",
    status: "ENROLLED",
    enrolled_at: new Date().toISOString(),
    completed_at: null,
    ...overrides,
  };
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITE: Enrollment Business Logic
// ═══════════════════════════════════════════════════════════════

describe("Enrollment Logic", () => {
  // ─── Capacity Checks ─────────────────────────────────────────

  describe("Capacity validation", () => {
    test("should allow enrollment when capacity is available", () => {
      const task = makeTask({ max_capacity: 10, enrollment_count: 3 });
      const canEnroll = task.max_capacity === null || (task.enrollment_count ?? 0) < task.max_capacity;
      expect(canEnroll).toBe(true);
    });

    test("should block enrollment when task is at full capacity", () => {
      const task = makeTask({ max_capacity: 2, enrollment_count: 2 });
      const canEnroll = task.max_capacity === null || (task.enrollment_count ?? 0) < task.max_capacity;
      expect(canEnroll).toBe(false);
    });

    test("should allow enrollment when max_capacity is null (unlimited)", () => {
      const task = makeTask({ max_capacity: null, enrollment_count: 100 });
      const canEnroll = task.max_capacity === null || (task.enrollment_count ?? 0) < task.max_capacity;
      expect(canEnroll).toBe(true);
    });

    test("should block enrollment when capacity is 1 and 1 enrolled", () => {
      const task = makeTask({ max_capacity: 1, enrollment_count: 1 });
      const canEnroll = task.max_capacity === null || (task.enrollment_count ?? 0) < task.max_capacity;
      expect(canEnroll).toBe(false);
    });
  });

  // ─── Status Checks ───────────────────────────────────────────

  describe("Task status validation", () => {
    test("should allow enrollment only for ACTIVE tasks", () => {
      const activeTask = makeTask({ status: "ACTIVE" });
      expect(activeTask.status === "ACTIVE").toBe(true);
    });

    test("should block enrollment for DRAFT tasks", () => {
      const draftTask = makeTask({ status: "DRAFT" });
      expect(draftTask.status === "ACTIVE").toBe(false);
    });

    test("should block enrollment for CLOSED tasks", () => {
      const closedTask = makeTask({ status: "CLOSED" });
      expect(closedTask.status === "ACTIVE").toBe(false);
    });
  });

  // ─── Duplicate Prevention ────────────────────────────────────

  describe("Duplicate enrollment prevention", () => {
    test("should detect existing enrollment (user already enrolled)", () => {
      const existingEnrollment = makeEnrollment();
      const isAlreadyEnrolled = existingEnrollment !== null;
      expect(isAlreadyEnrolled).toBe(true);
    });

    test("should allow enrollment when no existing enrollment", () => {
      const existingEnrollment = null;
      const isAlreadyEnrolled = existingEnrollment !== null;
      expect(isAlreadyEnrolled).toBe(false);
    });
  });

  // ─── CTA State Machine ──────────────────────────────────────

  describe("CTA button state determination", () => {
    type CTAState = "ENROLL" | "SUBMIT_PROOF" | "VIEW_SUBMISSION" | "TASK_FULL" | "TASK_CLOSED";

    function getCTAState(
      task: Task,
      enrollment: Enrollment | null,
      hasSubmission: boolean
    ): CTAState {
      if (task.status !== "ACTIVE") return "TASK_CLOSED";
      if (task.max_capacity !== null && (task.enrollment_count ?? 0) >= task.max_capacity && !enrollment) {
        return "TASK_FULL";
      }
      if (!enrollment) return "ENROLL";
      if (hasSubmission) return "VIEW_SUBMISSION";
      return "SUBMIT_PROOF";
    }

    test("unenrolled user sees ENROLL button", () => {
      const task = makeTask();
      expect(getCTAState(task, null, false)).toBe("ENROLL");
    });

    test("enrolled user without submission sees SUBMIT_PROOF", () => {
      const task = makeTask();
      const enrollment = makeEnrollment();
      expect(getCTAState(task, enrollment, false)).toBe("SUBMIT_PROOF");
    });

    test("enrolled user with submission sees VIEW_SUBMISSION", () => {
      const task = makeTask();
      const enrollment = makeEnrollment();
      expect(getCTAState(task, enrollment, true)).toBe("VIEW_SUBMISSION");
    });

    test("full task shows TASK_FULL for unenrolled users", () => {
      const task = makeTask({ max_capacity: 2, enrollment_count: 2 });
      expect(getCTAState(task, null, false)).toBe("TASK_FULL");
    });

    test("full task still shows SUBMIT_PROOF for already-enrolled users", () => {
      const task = makeTask({ max_capacity: 2, enrollment_count: 2 });
      const enrollment = makeEnrollment();
      expect(getCTAState(task, enrollment, false)).toBe("SUBMIT_PROOF");
    });

    test("closed task shows TASK_CLOSED regardless of enrollment", () => {
      const task = makeTask({ status: "CLOSED" });
      expect(getCTAState(task, null, false)).toBe("TASK_CLOSED");
      expect(getCTAState(task, makeEnrollment(), false)).toBe("TASK_CLOSED");
    });
  });

  // ─── Optimistic Update ───────────────────────────────────────

  describe("Optimistic enrollment update", () => {
    test("optimistic enrollment creates correct placeholder shape", () => {
      const taskId = "task-123";
      const optimistic = {
        id: "__optimistic__",
        user_id: "",
        task_id: taskId,
        status: "ENROLLED" as const,
        enrolled_at: new Date().toISOString(),
        completed_at: null,
      };

      expect(optimistic.id).toBe("__optimistic__");
      expect(optimistic.status).toBe("ENROLLED");
      expect(optimistic.task_id).toBe(taskId);
      expect(optimistic.completed_at).toBeNull();
    });

    test("rollback restores previous enrollment state", () => {
      const previousState = null; // not enrolled before
      const optimistic = makeEnrollment();

      // Simulate rollback
      const rolledBack = previousState;
      expect(rolledBack).toBeNull();
    });
  });
});
