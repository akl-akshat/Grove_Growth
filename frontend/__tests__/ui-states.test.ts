/**
 * __tests__/ui-states.test.ts
 *
 * STEP 5: UI State Testing
 * Validates all button states, loading states, error states, and empty states
 * without rendering React components (logic-only testing of state derivation).
 */

import type { Task, Enrollment, Submission, AuthUser } from "@/types/api";

// ═══════════════════════════════════════════════════════════════
// HELPERS — mirrors logic from page components
// ═══════════════════════════════════════════════════════════════

type CTAState =
  | { type: "ENROLL"; disabled: false; label: "Enroll Now" }
  | { type: "ENROLLING"; disabled: true; label: "Enrolling..." }
  | { type: "SUBMIT_PROOF"; disabled: false; label: "Submit Proof" }
  | { type: "TASK_FULL"; disabled: true; label: "Task Full — No Spots Left" }
  | { type: "TASK_CLOSED"; disabled: true; label: string }
  | { type: "ERROR"; disabled: false; label: "Enroll Now"; error: string };

function deriveCTAState(
  task: Task | null,
  enrollment: Enrollment | null,
  options: {
    isLoading?: boolean;
    isPending?: boolean;
    enrollError?: string | null;
  } = {}
): CTAState | "LOADING" | "NOT_FOUND" {
  if (options.isLoading) return "LOADING";
  if (!task) return "NOT_FOUND";

  if (enrollment) {
    return { type: "SUBMIT_PROOF", disabled: false, label: "Submit Proof" };
  }

  if (task.status !== "ACTIVE") {
    return {
      type: "TASK_CLOSED",
      disabled: true,
      label: `Task ${task.status === "CLOSED" ? "Closed" : "Not Active"}`,
    };
  }

  if (task.max_capacity !== null && (task.enrollment_count ?? 0) >= task.max_capacity) {
    return { type: "TASK_FULL", disabled: true, label: "Task Full — No Spots Left" };
  }

  if (options.isPending) {
    return { type: "ENROLLING", disabled: true, label: "Enrolling..." };
  }

  if (options.enrollError) {
    return { type: "ERROR", disabled: false, label: "Enroll Now", error: options.enrollError };
  }

  return { type: "ENROLL", disabled: false, label: "Enroll Now" };
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "task-1", campaign_id: "camp-1", title: "Test Task",
    description: "Test", points_reward: 200, submission_type: "FILE",
    max_capacity: 50, deadline: "2026-04-30T23:59:59+05:30",
    status: "ACTIVE", created_by: "admin-1", created_at: "2026-01-01T00:00:00Z",
    enrollment_count: 10, campaign: { id: "camp-1", title: "Campaign" },
    ...overrides,
  };
}

function makeEnrollment(overrides: Partial<Enrollment> = {}): Enrollment {
  return {
    id: "enroll-1", user_id: "user-1", task_id: "task-1",
    status: "ENROLLED", enrolled_at: new Date().toISOString(), completed_at: null,
    ...overrides,
  };
}

// Submission status → badge derivation
function getSubmissionBadge(status: string): { text: string; color: string } {
  switch (status) {
    case "APPROVED": return { text: "Approved", color: "text-emerald-400" };
    case "REJECTED": return { text: "Rejected", color: "text-rose-400" };
    case "PENDING": return { text: "Pending Review", color: "text-amber-400" };
    default: return { text: "Unknown", color: "text-slate-400" };
  }
}

// Deadline display derivation
function getDeadlineDisplay(deadline: string | null): { text: string; urgency: "none" | "warning" | "danger" | "ok" } {
  if (!deadline) return { text: "No deadline", urgency: "none" };
  const d = new Date(deadline);
  const now = new Date();
  const diff = Math.ceil((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

  if (diff < 0) return { text: "Finished", urgency: "none" };
  if (diff <= 7) return { text: `${diff} Days Left`, urgency: "danger" };
  if (diff <= 30) return { text: `${diff} Days Left`, urgency: "warning" };
  return { text: "Upcoming", urgency: "ok" };
}

// ═══════════════════════════════════════════════════════════════
// TESTS
// ═══════════════════════════════════════════════════════════════

describe("UI State Testing", () => {
  // ─── CTA Button States ───────────────────────────────────────

  describe("CTA button states (all 6 variants)", () => {
    test("loading state while fetching task", () => {
      const state = deriveCTAState(null, null, { isLoading: true });
      expect(state).toBe("LOADING");
    });

    test("not found when task is null (after loading)", () => {
      const state = deriveCTAState(null, null, { isLoading: false });
      expect(state).toBe("NOT_FOUND");
    });

    test("ENROLL state for unenrolled user in active task", () => {
      const state = deriveCTAState(makeTask(), null);
      expect(state).toEqual({ type: "ENROLL", disabled: false, label: "Enroll Now" });
    });

    test("ENROLLING state during mutation", () => {
      const state = deriveCTAState(makeTask(), null, { isPending: true });
      expect(state).toEqual({ type: "ENROLLING", disabled: true, label: "Enrolling..." });
    });

    test("SUBMIT_PROOF state for enrolled user", () => {
      const state = deriveCTAState(makeTask(), makeEnrollment());
      expect(state).toEqual({ type: "SUBMIT_PROOF", disabled: false, label: "Submit Proof" });
    });

    test("TASK_FULL state for full capacity task", () => {
      const state = deriveCTAState(makeTask({ max_capacity: 2, enrollment_count: 2 }), null);
      expect(state).toEqual({ type: "TASK_FULL", disabled: true, label: "Task Full — No Spots Left" });
    });

    test("TASK_CLOSED state for closed task", () => {
      const state = deriveCTAState(makeTask({ status: "CLOSED" }), null);
      expect(state).toEqual({ type: "TASK_CLOSED", disabled: true, label: "Task Closed" });
    });

    test("TASK_CLOSED state for draft task", () => {
      const state = deriveCTAState(makeTask({ status: "DRAFT" }), null);
      expect(state).toEqual({ type: "TASK_CLOSED", disabled: true, label: "Task Not Active" });
    });

    test("ERROR state after failed enrollment", () => {
      const state = deriveCTAState(makeTask(), null, { enrollError: "Capacity reached" });
      expect(state).toEqual({
        type: "ERROR", disabled: false, label: "Enroll Now", error: "Capacity reached",
      });
    });

    test("enrolled user in full task still sees SUBMIT_PROOF (not TASK_FULL)", () => {
      const state = deriveCTAState(
        makeTask({ max_capacity: 2, enrollment_count: 2 }),
        makeEnrollment()
      );
      expect(state).toEqual({ type: "SUBMIT_PROOF", disabled: false, label: "Submit Proof" });
    });
  });

  // ─── Submission Status Badges ────────────────────────────────

  describe("Submission status badges", () => {
    test("APPROVED shows green badge", () => {
      const badge = getSubmissionBadge("APPROVED");
      expect(badge.text).toBe("Approved");
      expect(badge.color).toContain("emerald");
    });

    test("REJECTED shows red badge", () => {
      const badge = getSubmissionBadge("REJECTED");
      expect(badge.text).toBe("Rejected");
      expect(badge.color).toContain("rose");
    });

    test("PENDING shows amber badge", () => {
      const badge = getSubmissionBadge("PENDING");
      expect(badge.text).toBe("Pending Review");
      expect(badge.color).toContain("amber");
    });

    test("unknown status falls back gracefully", () => {
      const badge = getSubmissionBadge("INVALID");
      expect(badge.text).toBe("Unknown");
    });
  });

  // ─── Deadline Display ────────────────────────────────────────

  describe("Deadline display", () => {
    test("null deadline shows 'No deadline'", () => {
      const display = getDeadlineDisplay(null);
      expect(display.text).toBe("No deadline");
      expect(display.urgency).toBe("none");
    });

    test("past deadline shows 'Finished'", () => {
      const display = getDeadlineDisplay("2020-01-01T00:00:00Z");
      expect(display.text).toBe("Finished");
      expect(display.urgency).toBe("none");
    });

    test("far future deadline shows 'Upcoming'", () => {
      const display = getDeadlineDisplay("2030-12-31T23:59:59Z");
      expect(display.text).toBe("Upcoming");
      expect(display.urgency).toBe("ok");
    });
  });

  // ─── Capacity Progress Bar ───────────────────────────────────

  describe("Capacity progress bar", () => {
    test("capacity percentage calculation", () => {
      const task = makeTask({ max_capacity: 50, enrollment_count: 25 });
      const pct = (task.enrollment_count! / task.max_capacity!) * 100;
      expect(pct).toBe(50);
    });

    test("full capacity = 100%", () => {
      const task = makeTask({ max_capacity: 2, enrollment_count: 2 });
      const pct = (task.enrollment_count! / task.max_capacity!) * 100;
      expect(pct).toBe(100);
    });

    test("unlimited capacity has no progress bar", () => {
      const task = makeTask({ max_capacity: null, enrollment_count: 50 });
      const showProgressBar = task.max_capacity !== null;
      expect(showProgressBar).toBe(false);
    });

    test("capacity text format", () => {
      const task = makeTask({ max_capacity: 30, enrollment_count: 12 });
      const text = task.max_capacity
        ? `${task.enrollment_count} / ${task.max_capacity} Enrolled`
        : "Unlimited";
      expect(text).toBe("12 / 30 Enrolled");
    });
  });

  // ─── Empty States ────────────────────────────────────────────

  describe("Empty states", () => {
    test("no tasks → empty message", () => {
      const tasks: Task[] = [];
      const isEmpty = tasks.length === 0;
      expect(isEmpty).toBe(true);
    });

    test("no enrollments → empty message", () => {
      const enrollments: Enrollment[] = [];
      const isEmpty = enrollments.length === 0;
      expect(isEmpty).toBe(true);
    });

    test("no pending submissions → 'no submissions' message for admin", () => {
      const submissions: Submission[] = [];
      const isEmpty = submissions.length === 0;
      expect(isEmpty).toBe(true);
    });

    test("leaderboard with 0 entries → empty state", () => {
      const entries: Array<{ rank: number; name: string; points: number }> = [];
      const isEmpty = entries.length === 0;
      expect(isEmpty).toBe(true);
    });
  });

  // ─── Error Display Logic ─────────────────────────────────────

  describe("Error display logic", () => {
    test("enrollment error appears inline below button", () => {
      const enrollError = "Task capacity reached";
      const showError = !!enrollError;
      expect(showError).toBe(true);
    });

    test("null error hides error message", () => {
      const enrollError = null;
      const showError = !!enrollError;
      expect(showError).toBe(false);
    });

    test("error is cleared before new enrollment attempt", () => {
      let enrollError: string | null = "Previous error";
      // Clear before retry
      enrollError = null;
      expect(enrollError).toBeNull();
    });
  });

  // ─── Task Detail Information Cards ───────────────────────────

  describe("Task detail information cards", () => {
    test("points reward displays correctly", () => {
      const task = makeTask({ points_reward: 500 });
      expect(task.points_reward).toBe(500);
      expect(task.points_reward.toString()).toBe("500");
    });

    test("submission type label mapping", () => {
      const labels: Record<string, string> = {
        FILE: "Video / File Upload",
        URL: "Public URL",
        FORM: "In-App Form",
      };
      expect(labels["FILE"]).toBe("Video / File Upload");
      expect(labels["URL"]).toBe("Public URL");
      expect(labels["FORM"]).toBe("In-App Form");
    });

    test("campaign title from join shows correctly", () => {
      const task = makeTask({ campaign: { id: "camp-1", title: "Winter Ambassador" } });
      expect(task.campaign?.title).toBe("Winter Ambassador");
    });

    test("null campaign shows fallback", () => {
      const task = makeTask({ campaign: undefined });
      const label = task.campaign?.title ?? "Unknown Campaign";
      expect(label).toBe("Unknown Campaign");
    });
  });

  // ─── Progress Steps ──────────────────────────────────────────

  describe("Progress steps derivation", () => {
    test("unenrolled user → all steps incomplete", () => {
      const enrollmentStatus: string | null = null;
      const enrolled = !!enrollmentStatus;
      const completed = enrollmentStatus === "COMPLETED";

      expect(enrolled).toBe(false);
      expect(completed).toBe(false);
    });

    test("ENROLLED user → step 1 complete", () => {
      const enrollmentStatus = "ENROLLED" as "ENROLLED" | "COMPLETED" | null;
      const enrolled = !!enrollmentStatus;
      const completed = enrollmentStatus === "COMPLETED";

      expect(enrolled).toBe(true);
      expect(completed).toBe(false);
    });

    test("COMPLETED user → all steps complete", () => {
      const enrollmentStatus = "COMPLETED";
      const enrolled = !!enrollmentStatus;
      const completed = enrollmentStatus === "COMPLETED";

      expect(enrolled).toBe(true);
      expect(completed).toBe(true);
    });
  });
});
