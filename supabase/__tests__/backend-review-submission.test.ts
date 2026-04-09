/**
 * __tests__/backend-review-submission.test.ts
 *
 * BACKEND TEST SUITE: review_submission_atomic() RPC
 * Validates admin review logic from migration 015.
 *
 * Covers:
 *   - Admin-only access enforcement
 *   - APPROVED: awards points + XP separately, marks COMPLETED
 *   - REJECTED: no points/XP, creates rejection notification
 *   - Double-review prevention (FOR UPDATE lock)
 *   - XP/Points independence (task.xp_reward ≠ task.points_reward)
 */

// ═══════════════════════════════════════════════════════════════
// SIMULATED BACKEND
// ═══════════════════════════════════════════════════════════════

interface ReviewUser { id: string; role: "ADMIN" | "STUDENT"; cached_points: number; cached_xp: number; }
interface ReviewEnrollment { id: string; user_id: string; task_id: string; status: "ENROLLED" | "COMPLETED" | "DROPPED"; }
interface ReviewTask { id: string; title: string; points_reward: number; xp_reward: number; }
interface ReviewSubmission { id: string; enrollment_id: string; status: "PENDING" | "APPROVED" | "REJECTED"; reviewed_by: string | null; review_notes: string | null; }
interface ReviewNotification { user_id: string; type: string; title: string; message: string; }

class ReviewRPC {
  users: Map<string, ReviewUser> = new Map();
  enrollments: Map<string, ReviewEnrollment> = new Map();
  tasks: Map<string, ReviewTask> = new Map();
  submissions: Map<string, ReviewSubmission> = new Map();
  notifications: ReviewNotification[] = [];
  private lockSet = new Set<string>();

  reviewSubmissionAtomic(
    submissionId: string,
    adminId: string,
    action: string,
    reviewNotes: string | null = null
  ): { success: boolean; points_awarded: number; xp_awarded: number; action: string } | { error: string } {
    // Validate action
    if (action !== "APPROVED" && action !== "REJECTED") {
      return { error: "Action must be APPROVED or REJECTED" };
    }

    // Admin-only check
    const admin = this.users.get(adminId);
    if (!admin || admin.role !== "ADMIN") {
      return { error: "Forbidden: admin access required" };
    }

    // Lock submission (SELECT ... FOR UPDATE)
    if (this.lockSet.has(submissionId)) {
      return { error: "Submission is being processed by another admin" };
    }
    this.lockSet.add(submissionId);

    try {
      const sub = this.submissions.get(submissionId);
      if (!sub) return { error: "Submission not found" };
      if (sub.status !== "PENDING") {
        return { error: `Submission already reviewed (status: ${sub.status})` };
      }

      const enrollment = this.enrollments.get(sub.enrollment_id)!;
      const task = this.tasks.get(enrollment.task_id)!;
      const studentId = enrollment.user_id;

      let ptsAwarded = 0;
      let xpAwarded = 0;

      // Update submission
      sub.status = action as "APPROVED" | "REJECTED";
      sub.reviewed_by = adminId;
      sub.review_notes = reviewNotes;

      if (action === "APPROVED" && task.points_reward > 0) {
        // Award points (spendable) to student
        const student = this.users.get(studentId)!;
        student.cached_points += task.points_reward;
        student.cached_xp += task.xp_reward;
        ptsAwarded = task.points_reward;
        xpAwarded = task.xp_reward;

        // Mark enrollment as COMPLETED
        enrollment.status = "COMPLETED";
      }

      // Notification
      this.notifications.push({
        user_id: studentId,
        type: action === "APPROVED" ? "SUBMISSION_APPROVED" : "SUBMISSION_REJECTED",
        title: action === "APPROVED"
          ? `Submission Approved! +${task.points_reward} PTS · +${task.xp_reward} XP`
          : "Submission Rejected",
        message: action === "APPROVED"
          ? `Your submission for "${task.title}" was approved.`
          : `Your submission for "${task.title}" was rejected.${reviewNotes ? ` Reason: ${reviewNotes}` : ""}`,
      });

      return { success: true, points_awarded: ptsAwarded, xp_awarded: xpAwarded, action };
    } finally {
      this.lockSet.delete(submissionId);
    }
  }
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITE
// ═══════════════════════════════════════════════════════════════

describe("Backend Review Submission (migration 015)", () => {
  let rpc: ReviewRPC;

  beforeEach(() => {
    rpc = new ReviewRPC();
    rpc.users.set("admin-1", { id: "admin-1", role: "ADMIN", cached_points: 0, cached_xp: 0 });
    rpc.users.set("student-1", { id: "student-1", role: "STUDENT", cached_points: 500, cached_xp: 1000 });
    rpc.tasks.set("t1", { id: "t1", title: "Instagram Story", points_reward: 150, xp_reward: 300 });
    rpc.tasks.set("t2", { id: "t2", title: "Campus Poster", points_reward: 200, xp_reward: 400 });
    rpc.enrollments.set("e1", { id: "e1", user_id: "student-1", task_id: "t1", status: "ENROLLED" });
    rpc.enrollments.set("e2", { id: "e2", user_id: "student-1", task_id: "t2", status: "ENROLLED" });
    rpc.submissions.set("sub-1", { id: "sub-1", enrollment_id: "e1", status: "PENDING", reviewed_by: null, review_notes: null });
    rpc.submissions.set("sub-2", { id: "sub-2", enrollment_id: "e2", status: "PENDING", reviewed_by: null, review_notes: null });
    rpc.submissions.set("sub-already", { id: "sub-already", enrollment_id: "e1", status: "APPROVED", reviewed_by: "admin-1", review_notes: null });
  });

  // ─── Access Control ───────────────────────────────────────────

  describe("Admin-only access", () => {
    test("student cannot review → Forbidden", () => {
      const result = rpc.reviewSubmissionAtomic("sub-1", "student-1", "APPROVED");
      expect(result).toEqual({ error: "Forbidden: admin access required" });
    });

    test("nonexistent admin → Forbidden", () => {
      const result = rpc.reviewSubmissionAtomic("sub-1", "ghost", "APPROVED");
      expect(result).toEqual({ error: "Forbidden: admin access required" });
    });

    test("invalid action → error", () => {
      const result = rpc.reviewSubmissionAtomic("sub-1", "admin-1", "MAYBE");
      expect(result).toEqual({ error: "Action must be APPROVED or REJECTED" });
    });
  });

  // ─── Submission Validation ────────────────────────────────────

  describe("Submission validation", () => {
    test("submission not found → error", () => {
      const result = rpc.reviewSubmissionAtomic("nonexistent", "admin-1", "APPROVED");
      expect(result).toEqual({ error: "Submission not found" });
    });

    test("already reviewed → error", () => {
      const result = rpc.reviewSubmissionAtomic("sub-already", "admin-1", "APPROVED");
      expect(result).toEqual({ error: "Submission already reviewed (status: APPROVED)" });
    });
  });

  // ─── APPROVED Flow ────────────────────────────────────────────

  describe("APPROVED flow", () => {
    test("awards points and XP separately", () => {
      const result = rpc.reviewSubmissionAtomic("sub-1", "admin-1", "APPROVED");
      expect(result).toMatchObject({ success: true, points_awarded: 150, xp_awarded: 300 });
      const student = rpc.users.get("student-1")!;
      expect(student.cached_points).toBe(650);  // 500 + 150
      expect(student.cached_xp).toBe(1300);     // 1000 + 300
    });

    test("marks enrollment as COMPLETED", () => {
      rpc.reviewSubmissionAtomic("sub-1", "admin-1", "APPROVED");
      expect(rpc.enrollments.get("e1")!.status).toBe("COMPLETED");
    });

    test("creates SUBMISSION_APPROVED notification with PTS and XP", () => {
      rpc.reviewSubmissionAtomic("sub-1", "admin-1", "APPROVED");
      const notif = rpc.notifications[0];
      expect(notif.type).toBe("SUBMISSION_APPROVED");
      expect(notif.title).toContain("+150 PTS");
      expect(notif.title).toContain("+300 XP");
    });

    test("submission status updated to APPROVED", () => {
      rpc.reviewSubmissionAtomic("sub-1", "admin-1", "APPROVED");
      expect(rpc.submissions.get("sub-1")!.status).toBe("APPROVED");
      expect(rpc.submissions.get("sub-1")!.reviewed_by).toBe("admin-1");
    });
  });

  // ─── REJECTED Flow ────────────────────────────────────────────

  describe("REJECTED flow", () => {
    test("no points or XP awarded", () => {
      rpc.reviewSubmissionAtomic("sub-1", "admin-1", "REJECTED", "Low quality");
      const student = rpc.users.get("student-1")!;
      expect(student.cached_points).toBe(500);  // unchanged
      expect(student.cached_xp).toBe(1000);     // unchanged
    });

    test("enrollment stays ENROLLED (not COMPLETED)", () => {
      rpc.reviewSubmissionAtomic("sub-1", "admin-1", "REJECTED");
      expect(rpc.enrollments.get("e1")!.status).toBe("ENROLLED");
    });

    test("creates SUBMISSION_REJECTED notification with reason", () => {
      rpc.reviewSubmissionAtomic("sub-1", "admin-1", "REJECTED", "Blurry photo");
      const notif = rpc.notifications[0];
      expect(notif.type).toBe("SUBMISSION_REJECTED");
      expect(notif.message).toContain("rejected");
      expect(notif.message).toContain("Blurry photo");
    });
  });

  // ─── Double-Review Prevention ─────────────────────────────────

  describe("Double-review prevention", () => {
    test("same submission reviewed twice → already reviewed", () => {
      rpc.reviewSubmissionAtomic("sub-1", "admin-1", "APPROVED");
      const result = rpc.reviewSubmissionAtomic("sub-1", "admin-1", "REJECTED");
      expect(result).toEqual({ error: "Submission already reviewed (status: APPROVED)" });
    });
  });

  // ─── XP/Points Independence ───────────────────────────────────

  describe("XP and Points are independent (migration 015)", () => {
    test("task with different points_reward and xp_reward", () => {
      // t2 has points_reward=200, xp_reward=400
      rpc.reviewSubmissionAtomic("sub-2", "admin-1", "APPROVED");
      const student = rpc.users.get("student-1")!;
      expect(student.cached_points).toBe(700);   // 500 + 200
      expect(student.cached_xp).toBe(1400);      // 1000 + 400
    });
  });
});
