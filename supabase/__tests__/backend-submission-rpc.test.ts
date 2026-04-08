/**
 * __tests__/backend-submission-rpc.test.ts
 *
 * BACKEND TEST SUITE: student_submit_task() RPC
 * Validates the submission validation logic from migration 011.
 *
 * This RPC enforces:
 *   1. Authentication (auth.uid())
 *   2. Enrollment ownership
 *   3. Enrollment status (not COMPLETED or DROPPED)
 *   4. Task is ACTIVE and within deadline
 *   5. Submission type validation (FILE/URL/FORM)
 *   6. Path traversal protection for FILE submissions
 *   7. Duplicate active submission prevention (partial unique index)
 */

// ═══════════════════════════════════════════════════════════════
// SIMULATED BACKEND
// ═══════════════════════════════════════════════════════════════

interface SimEnrollmentSub {
  id: string;
  user_id: string;
  task_id: string;
  status: "ENROLLED" | "COMPLETED" | "DROPPED";
}

interface SimTaskSub {
  id: string;
  title: string;
  status: "DRAFT" | "ACTIVE" | "CLOSED";
  deadline: string | null;
  submission_type: "FILE" | "URL" | "FORM";
}

interface SimSubmission {
  id: string;
  enrollment_id: string;
  file_url: string | null;
  link_url: string | null;
  form_data: object | null;
  notes: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
}

class SubmissionRPC {
  private authUserId: string | null = null;
  enrollments: Map<string, SimEnrollmentSub> = new Map();
  tasks: Map<string, SimTaskSub> = new Map();
  submissions: SimSubmission[] = [];
  private counter = 0;

  setAuth(userId: string | null): void {
    this.authUserId = userId;
  }

  studentSubmitTask(
    enrollmentId: string,
    fileUrl: string | null = null,
    linkUrl: string | null = null,
    formData: object | null = null,
    notes: string | null = null
  ): { submission_id: string; message: string } | { error: string } {
    // 1. Resolve authenticated user
    const userId = this.authUserId;
    if (!userId) return { error: "Unauthorized: must be logged in" };

    // 2. Verify enrollment exists and belongs to this user
    const enrollment = this.enrollments.get(enrollmentId);
    if (!enrollment) return { error: "Enrollment not found" };
    if (enrollment.user_id !== userId) {
      return { error: "Forbidden: this enrollment does not belong to you" };
    }
    if (enrollment.status === "COMPLETED") return { error: "Task already completed" };
    if (enrollment.status === "DROPPED") return { error: "Enrollment was dropped" };

    // 3. Verify task is ACTIVE and within deadline
    const task = this.tasks.get(enrollment.task_id);
    if (!task) return { error: "Task not found" };
    if (task.status !== "ACTIVE") return { error: "Task is no longer active" };
    if (task.deadline && new Date(task.deadline) < new Date()) {
      return { error: "Task deadline has passed" };
    }

    const subType = task.submission_type;

    // 4. Validate submission type fields
    if (subType === "FILE" && (!fileUrl || fileUrl === "")) {
      return { error: "file_url is required for FILE submissions" };
    }
    if (subType === "URL" && (!linkUrl || linkUrl === "")) {
      return { error: "link_url is required for URL submissions" };
    }
    if (subType === "FORM" && !formData) {
      return { error: "form_data is required for FORM submissions" };
    }

    // 5. Path traversal protection for FILE submissions
    if (subType === "FILE" && fileUrl) {
      if (!fileUrl.includes(userId)) {
        return { error: "Invalid file path: must contain your user ID" };
      }
      if (!fileUrl.includes(enrollmentId)) {
        return { error: "Invalid file path: must contain the enrollment ID" };
      }
    }

    // 6. Check for duplicate active submission (partial unique index)
    const existingActive = this.submissions.find(
      s => s.enrollment_id === enrollmentId && (s.status === "PENDING" || s.status === "APPROVED")
    );
    if (existingActive) {
      return { error: "You already have an active submission for this task. Wait for review or contact admin." };
    }

    // 7. Clean payloads — only populate the correct type column
    const cleanFileUrl = subType === "FILE" ? fileUrl : null;
    const cleanLinkUrl = subType === "URL" ? linkUrl : null;
    const cleanFormData = subType === "FORM" ? formData : null;

    // 8. Insert submission
    const subId = `sub-${++this.counter}`;
    this.submissions.push({
      id: subId,
      enrollment_id: enrollmentId,
      file_url: cleanFileUrl,
      link_url: cleanLinkUrl,
      form_data: cleanFormData,
      notes,
      status: "PENDING",
    });

    return { submission_id: subId, message: "Submission created successfully" };
  }
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITE
// ═══════════════════════════════════════════════════════════════

describe("Backend Submission RPC (migration 011)", () => {
  let rpc: SubmissionRPC;

  beforeEach(() => {
    rpc = new SubmissionRPC();
    rpc.tasks.set("task-file", { id: "task-file", title: "Upload Proof", status: "ACTIVE", deadline: "2099-12-31T23:59:59Z", submission_type: "FILE" });
    rpc.tasks.set("task-url", { id: "task-url", title: "Share Link", status: "ACTIVE", deadline: null, submission_type: "URL" });
    rpc.tasks.set("task-form", { id: "task-form", title: "Fill Survey", status: "ACTIVE", deadline: null, submission_type: "FORM" });
    rpc.tasks.set("task-closed", { id: "task-closed", title: "Old Task", status: "CLOSED", deadline: null, submission_type: "FILE" });
    rpc.tasks.set("task-expired", { id: "task-expired", title: "Past Due", status: "ACTIVE", deadline: "2020-01-01T00:00:00Z", submission_type: "FILE" });

    rpc.enrollments.set("e1", { id: "e1", user_id: "student-1", task_id: "task-file", status: "ENROLLED" });
    rpc.enrollments.set("e2", { id: "e2", user_id: "student-1", task_id: "task-url", status: "ENROLLED" });
    rpc.enrollments.set("e3", { id: "e3", user_id: "student-1", task_id: "task-form", status: "ENROLLED" });
    rpc.enrollments.set("e-completed", { id: "e-completed", user_id: "student-1", task_id: "task-file", status: "COMPLETED" });
    rpc.enrollments.set("e-dropped", { id: "e-dropped", user_id: "student-1", task_id: "task-file", status: "DROPPED" });
    rpc.enrollments.set("e-other", { id: "e-other", user_id: "student-2", task_id: "task-file", status: "ENROLLED" });
    rpc.enrollments.set("e-closed", { id: "e-closed", user_id: "student-1", task_id: "task-closed", status: "ENROLLED" });
    rpc.enrollments.set("e-expired", { id: "e-expired", user_id: "student-1", task_id: "task-expired", status: "ENROLLED" });
  });

  // ─── Authentication ───────────────────────────────────────────

  describe("Authentication", () => {
    test("unauthenticated → Unauthorized", () => {
      rpc.setAuth(null);
      expect(rpc.studentSubmitTask("e1")).toEqual({ error: "Unauthorized: must be logged in" });
    });
  });

  // ─── Enrollment Ownership ─────────────────────────────────────

  describe("Enrollment ownership", () => {
    test("enrollment not found → error", () => {
      rpc.setAuth("student-1");
      expect(rpc.studentSubmitTask("nonexistent")).toEqual({ error: "Enrollment not found" });
    });

    test("wrong user's enrollment → Forbidden", () => {
      rpc.setAuth("student-1");
      expect(rpc.studentSubmitTask("e-other")).toEqual({
        error: "Forbidden: this enrollment does not belong to you",
      });
    });

    test("completed enrollment → Task already completed", () => {
      rpc.setAuth("student-1");
      expect(rpc.studentSubmitTask("e-completed")).toEqual({ error: "Task already completed" });
    });

    test("dropped enrollment → Enrollment was dropped", () => {
      rpc.setAuth("student-1");
      expect(rpc.studentSubmitTask("e-dropped")).toEqual({ error: "Enrollment was dropped" });
    });
  });

  // ─── Task Validation ──────────────────────────────────────────

  describe("Task validation", () => {
    test("closed task → Task is no longer active", () => {
      rpc.setAuth("student-1");
      expect(rpc.studentSubmitTask("e-closed")).toEqual({ error: "Task is no longer active" });
    });

    test("expired deadline → Task deadline has passed", () => {
      rpc.setAuth("student-1");
      expect(rpc.studentSubmitTask("e-expired", "student-1/e-expired/proof.pdf")).toEqual({
        error: "Task deadline has passed",
      });
    });
  });

  // ─── Submission Type Validation ───────────────────────────────

  describe("Submission type validation", () => {
    test("FILE task without file_url → error", () => {
      rpc.setAuth("student-1");
      expect(rpc.studentSubmitTask("e1", null, null, null)).toEqual({
        error: "file_url is required for FILE submissions",
      });
    });

    test("FILE task with empty string file_url → error", () => {
      rpc.setAuth("student-1");
      expect(rpc.studentSubmitTask("e1", "")).toEqual({
        error: "file_url is required for FILE submissions",
      });
    });

    test("URL task without link_url → error", () => {
      rpc.setAuth("student-1");
      expect(rpc.studentSubmitTask("e2", null, null)).toEqual({
        error: "link_url is required for URL submissions",
      });
    });

    test("FORM task without form_data → error", () => {
      rpc.setAuth("student-1");
      expect(rpc.studentSubmitTask("e3", null, null, null)).toEqual({
        error: "form_data is required for FORM submissions",
      });
    });
  });

  // ─── Path Traversal Protection ────────────────────────────────

  describe("Path traversal protection (FILE submissions)", () => {
    test("file_url missing user_id → error", () => {
      rpc.setAuth("student-1");
      expect(rpc.studentSubmitTask("e1", "other-user/e1/exploit.pdf")).toEqual({
        error: "Invalid file path: must contain your user ID",
      });
    });

    test("file_url missing enrollment_id → error", () => {
      rpc.setAuth("student-1");
      expect(rpc.studentSubmitTask("e1", "student-1/wrong-enrollment/proof.pdf")).toEqual({
        error: "Invalid file path: must contain the enrollment ID",
      });
    });

    test("valid path passes traversal check", () => {
      rpc.setAuth("student-1");
      const result = rpc.studentSubmitTask("e1", "student-1/e1/proof.pdf");
      expect(result).toHaveProperty("submission_id");
    });
  });

  // ─── Duplicate Prevention ─────────────────────────────────────

  describe("Duplicate active submission prevention", () => {
    test("submitting twice with PENDING first → error", () => {
      rpc.setAuth("student-1");
      rpc.studentSubmitTask("e1", "student-1/e1/proof.pdf");
      expect(rpc.studentSubmitTask("e1", "student-1/e1/proof2.pdf")).toEqual({
        error: "You already have an active submission for this task. Wait for review or contact admin.",
      });
    });

    test("re-submission allowed after REJECTED", () => {
      rpc.setAuth("student-1");
      rpc.studentSubmitTask("e1", "student-1/e1/proof.pdf");
      // Simulate rejection
      rpc.submissions[0].status = "REJECTED";
      const result = rpc.studentSubmitTask("e1", "student-1/e1/proof2.pdf");
      expect(result).toHaveProperty("submission_id");
    });
  });

  // ─── Payload Cleaning ─────────────────────────────────────────

  describe("Payload cleaning (non-matching type fields set to NULL)", () => {
    test("FILE submission: link_url and form_data are null", () => {
      rpc.setAuth("student-1");
      rpc.studentSubmitTask("e1", "student-1/e1/proof.pdf", "http://extra-link.com", { answer: "yes" });
      const sub = rpc.submissions[0];
      expect(sub.file_url).toBe("student-1/e1/proof.pdf");
      expect(sub.link_url).toBeNull();
      expect(sub.form_data).toBeNull();
    });

    test("URL submission: file_url and form_data are null", () => {
      rpc.setAuth("student-1");
      rpc.studentSubmitTask("e2", null, "https://example.com/proof");
      const sub = rpc.submissions[0];
      expect(sub.link_url).toBe("https://example.com/proof");
      expect(sub.file_url).toBeNull();
      expect(sub.form_data).toBeNull();
    });

    test("FORM submission: file_url and link_url are null", () => {
      rpc.setAuth("student-1");
      rpc.studentSubmitTask("e3", null, null, { rating: 5, feedback: "Great!" });
      const sub = rpc.submissions[0];
      expect(sub.form_data).toEqual({ rating: 5, feedback: "Great!" });
      expect(sub.file_url).toBeNull();
      expect(sub.link_url).toBeNull();
    });
  });

  // ─── Successful Submission ────────────────────────────────────

  describe("Successful submission", () => {
    test("FILE submission returns submission_id and message", () => {
      rpc.setAuth("student-1");
      const result = rpc.studentSubmitTask("e1", "student-1/e1/proof.pdf", null, null, "My notes");
      expect(result).toHaveProperty("submission_id");
      expect(result).toHaveProperty("message", "Submission created successfully");
    });

    test("notes are preserved", () => {
      rpc.setAuth("student-1");
      rpc.studentSubmitTask("e1", "student-1/e1/proof.pdf", null, null, "Check page 3");
      expect(rpc.submissions[0].notes).toBe("Check page 3");
    });

    test("submission status is PENDING", () => {
      rpc.setAuth("student-1");
      rpc.studentSubmitTask("e1", "student-1/e1/proof.pdf");
      expect(rpc.submissions[0].status).toBe("PENDING");
    });
  });
});
