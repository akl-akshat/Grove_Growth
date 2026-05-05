/**
 * integration-flows-part1.test.ts
 *
 * INTEGRATION TESTS — Part 1
 * Full-stack flows combining multiple subsystems:
 *   Flow A: Register → Login → Enroll → Submit → Admin Approve → Points Credited
 *   Flow B: Register → Enroll Blocked (deadline passed)
 *   Flow C: Submit → Admin Reject → Resubmit → Approve
 *   Flow D: Role escalation attack end-to-end
 */

// ════════════════════════════════════════════════════════════════
// SHARED TYPES
// ════════════════════════════════════════════════════════════════

type VerificationStatus = "PENDING" | "VERIFIED" | "REJECTED";
type UserRole = "ADMIN" | "STUDENT";
type EnrollmentStatus = "ENROLLED" | "COMPLETED" | "DROPPED";
type SubmissionStatus = "PENDING" | "APPROVED" | "REJECTED";
type TaskStatus = "DRAFT" | "ACTIVE" | "CLOSED";
type SubmissionType = "FILE" | "URL" | "FORM";

interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  college_id: string | null;
  avatar_url: string | null;
  verification_status: VerificationStatus;
  is_active: boolean;
  cached_points: number;
  cached_xp: number;
  streak_days: number;
  last_checkin_date: string | null;
}

interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  deadline: string | null;
  max_capacity: number | null;
  points_reward: number;
  xp_reward: number;
  submission_type: SubmissionType;
}

interface Enrollment {
  id: string;
  user_id: string;
  task_id: string;
  status: EnrollmentStatus;
}

interface Submission {
  id: string;
  enrollment_id: string;
  file_url: string | null;
  link_url: string | null;
  form_data: object | null;
  notes: string | null;
  status: SubmissionStatus;
  reviewed_by: string | null;
  review_notes: string | null;
}

interface AppNotification {
  user_id: string;
  type: string;
  title: string;
  message: string;
}

// ════════════════════════════════════════════════════════════════
// INTEGRATED SYSTEM
// ════════════════════════════════════════════════════════════════

class IntegratedSystem {
  users = new Map<string, User>();
  tasks = new Map<string, Task>();
  enrollments = new Map<string, Enrollment>();
  submissions = new Map<string, Submission>();
  notifications: AppNotification[] = [];
  registeredEmails = new Set<string>();

  private authUserId: string | null = null;
  private counters = { user: 0, enroll: 0, sub: 0 };

  setAuth(userId: string | null) { this.authUserId = userId; }

  // ── Auth: Register ──────────────────────────────────────────

  register(email: string, fullName: string, role?: string): { user: User } | { error: string } {
    const normalizedEmail = email.toLowerCase();
    if (this.registeredEmails.has(normalizedEmail)) {
      return { error: "UNIQUE violation: email already registered" };
    }
    const user: User = {
      id: `u-${++this.counters.user}`,
      email: normalizedEmail,
      full_name: fullName || email.split("@")[0],
      role: "STUDENT", // ALWAYS forced, ignoring provided role
      college_id: null,
      avatar_url: null,
      verification_status: "PENDING",
      is_active: true,
      cached_points: 0,
      cached_xp: 0,
      streak_days: 0,
      last_checkin_date: null,
    };
    this.users.set(user.id, user);
    this.registeredEmails.add(normalizedEmail);
    return { user };
  }

  // ── Auth: Verify ────────────────────────────────────────────

  verifyUser(userId: string, adminId: string): { ok: true } | { error: string } {
    const admin = this.users.get(adminId);
    if (!admin || admin.role !== "ADMIN") return { error: "Forbidden" };
    const user = this.users.get(userId);
    if (!user) return { error: "User not found" };
    user.verification_status = "VERIFIED";
    return { ok: true };
  }

  // ── Enrollment ──────────────────────────────────────────────

  enroll(taskId: string): { enrollment_id: string } | { error: string } {
    const userId = this.authUserId;
    if (!userId) return { error: "Unauthorized: must be logged in" };

    const user = this.users.get(userId);
    if (!user) return { error: "User not found" };
    if (!user.is_active) return { error: "Account is deactivated" };
    if (user.verification_status !== "VERIFIED") {
      return { error: "Account must be verified before enrolling in tasks" };
    }

    const task = this.tasks.get(taskId);
    if (!task) return { error: "Task not found" };
    if (task.status !== "ACTIVE") return { error: "Task is not active" };
    if (task.deadline && new Date(task.deadline) < new Date()) {
      return { error: "Task deadline has passed" };
    }
    if (task.max_capacity !== null) {
      const count = [...this.enrollments.values()].filter(e => e.task_id === taskId).length;
      if (count >= task.max_capacity) return { error: "Task enrollment is full" };
    }

    const existing = [...this.enrollments.values()].find(
      e => e.user_id === userId && e.task_id === taskId
    );
    if (existing) {
      if (existing.status === "COMPLETED") return { error: "Already completed this task" };
      return { error: "Already enrolled in this task" };
    }

    const enrollId = `enroll-${++this.counters.enroll}`;
    this.enrollments.set(enrollId, {
      id: enrollId,
      user_id: userId,
      task_id: taskId,
      status: "ENROLLED",
    });
    return { enrollment_id: enrollId };
  }

  // ── Submission ──────────────────────────────────────────────

  submit(
    enrollmentId: string,
    fileUrl?: string | null,
    linkUrl?: string | null,
    formData?: object | null,
    notes?: string | null
  ): { submission_id: string } | { error: string } {
    const userId = this.authUserId;
    if (!userId) return { error: "Unauthorized: must be logged in" };

    const enrollment = this.enrollments.get(enrollmentId);
    if (!enrollment) return { error: "Enrollment not found" };
    if (enrollment.user_id !== userId) return { error: "Forbidden: this enrollment does not belong to you" };
    if (enrollment.status === "COMPLETED") return { error: "Task already completed" };
    if (enrollment.status === "DROPPED") return { error: "Enrollment was dropped" };

    const task = this.tasks.get(enrollment.task_id);
    if (!task) return { error: "Task not found" };
    if (task.status !== "ACTIVE") return { error: "Task is no longer active" };
    if (task.deadline && new Date(task.deadline) < new Date()) {
      return { error: "Task deadline has passed" };
    }

    if (task.submission_type === "FILE" && !fileUrl) {
      return { error: "file_url is required for FILE submissions" };
    }
    if (task.submission_type === "URL" && !linkUrl) {
      return { error: "link_url is required for URL submissions" };
    }
    if (task.submission_type === "FORM" && !formData) {
      return { error: "form_data is required for FORM submissions" };
    }

    if (task.submission_type === "FILE" && fileUrl) {
      if (!fileUrl.includes(userId)) return { error: "Invalid file path: must contain your user ID" };
      if (!fileUrl.includes(enrollmentId)) return { error: "Invalid file path: must contain the enrollment ID" };
    }

    const existingActive = [...this.submissions.values()].find(
      s => s.enrollment_id === enrollmentId && (s.status === "PENDING" || s.status === "APPROVED")
    );
    if (existingActive) {
      return { error: "You already have an active submission for this task. Wait for review or contact admin." };
    }

    const subId = `sub-${++this.counters.sub}`;
    this.submissions.set(subId, {
      id: subId,
      enrollment_id: enrollmentId,
      file_url: task.submission_type === "FILE" ? (fileUrl ?? null) : null,
      link_url: task.submission_type === "URL" ? (linkUrl ?? null) : null,
      form_data: task.submission_type === "FORM" ? (formData ?? null) : null,
      notes: notes ?? null,
      status: "PENDING",
      reviewed_by: null,
      review_notes: null,
    });
    return { submission_id: subId };
  }

  // ── Admin Review ────────────────────────────────────────────

  review(
    submissionId: string,
    adminId: string,
    action: "APPROVED" | "REJECTED",
    reviewNotes?: string | null
  ): { success: boolean; points_awarded: number; xp_awarded: number } | { error: string } {
    const admin = this.users.get(adminId);
    if (!admin || admin.role !== "ADMIN") return { error: "Forbidden: admin access required" };

    const sub = this.submissions.get(submissionId);
    if (!sub) return { error: "Submission not found" };
    if (sub.status !== "PENDING") return { error: `Submission already reviewed (status: ${sub.status})` };

    const enrollment = this.enrollments.get(sub.enrollment_id)!;
    const task = this.tasks.get(enrollment.task_id)!;
    const student = this.users.get(enrollment.user_id)!;

    sub.status = action;
    sub.reviewed_by = adminId;
    sub.review_notes = reviewNotes ?? null;

    let ptsAwarded = 0;
    let xpAwarded = 0;

    if (action === "APPROVED") {
      student.cached_points += task.points_reward;
      student.cached_xp += task.xp_reward;
      ptsAwarded = task.points_reward;
      xpAwarded = task.xp_reward;
      enrollment.status = "COMPLETED";
    }

    this.notifications.push({
      user_id: student.id,
      type: action === "APPROVED" ? "SUBMISSION_APPROVED" : "SUBMISSION_REJECTED",
      title: action === "APPROVED" ? `+${ptsAwarded} PTS · +${xpAwarded} XP` : "Submission Rejected",
      message: action === "APPROVED"
        ? `Your submission for "${task.title}" was approved.`
        : `Your submission for "${task.title}" was rejected.${reviewNotes ? ` Reason: ${reviewNotes}` : ""}`,
    });

    return { success: true, points_awarded: ptsAwarded, xp_awarded: xpAwarded };
  }
}

// ════════════════════════════════════════════════════════════════
// TEST SUITES
// ════════════════════════════════════════════════════════════════

describe("Integration: Full Student Lifecycle", () => {
  let sys: IntegratedSystem;
  let adminId: string;

  beforeEach(() => {
    sys = new IntegratedSystem();
    // Seed admin directly (not via self-signup)
    const admin: User = {
      id: "admin-seed",
      email: "admin@grove.com",
      full_name: "Admin",
      role: "ADMIN",
      college_id: null,
      avatar_url: null,
      verification_status: "VERIFIED",
      is_active: true,
      cached_points: 0,
      cached_xp: 0,
      streak_days: 0,
      last_checkin_date: null,
    };
    sys.users.set(admin.id, admin);
    adminId = admin.id;

    sys.tasks.set("task-1", {
      id: "task-1",
      title: "Instagram Story",
      status: "ACTIVE",
      deadline: "2099-12-31T23:59:59Z",
      max_capacity: 50,
      points_reward: 150,
      xp_reward: 300,
      submission_type: "FILE",
    });

    sys.tasks.set("task-expired", {
      id: "task-expired",
      title: "Old Campaign",
      status: "ACTIVE",
      deadline: "2020-01-01T00:00:00Z",
      max_capacity: null,
      points_reward: 100,
      xp_reward: 200,
      submission_type: "FILE",
    });
  });

  // ─── Flow A: Happy Path ──────────────────────────────────────

  describe("Flow A: Register → Verify → Enroll → Submit → Approve → Points Credited", () => {
    test("complete happy path awards correct points and XP", () => {
      // Step 1: Register
      const reg = sys.register("akshat@college.edu", "Akshat Kumar");
      expect(reg).toHaveProperty("user");
      const student = (reg as { user: User }).user;
      expect(student.role).toBe("STUDENT");
      expect(student.verification_status).toBe("PENDING");
      expect(student.cached_points).toBe(0);

      // Step 2: Admin verifies the student
      const verify = sys.verifyUser(student.id, adminId);
      expect(verify).toHaveProperty("ok", true);
      expect(sys.users.get(student.id)!.verification_status).toBe("VERIFIED");

      // Step 3: Student enrolls
      sys.setAuth(student.id);
      const enroll = sys.enroll("task-1");
      expect(enroll).toHaveProperty("enrollment_id");
      const enrollId = (enroll as { enrollment_id: string }).enrollment_id;

      // Step 4: Student submits
      const fileUrl = `${student.id}/${enrollId}/proof.jpg`;
      const sub = sys.submit(enrollId, fileUrl);
      expect(sub).toHaveProperty("submission_id");
      const subId = (sub as { submission_id: string }).submission_id;

      // Verify submission is PENDING (points NOT yet credited)
      expect(sys.submissions.get(subId)!.status).toBe("PENDING");
      expect(sys.users.get(student.id)!.cached_points).toBe(0);

      // Step 5: Admin approves
      const review = sys.review(subId, adminId, "APPROVED");
      expect(review).toMatchObject({ success: true, points_awarded: 150, xp_awarded: 300 });

      // Step 6: Verify points credited ONLY after approval
      const updatedStudent = sys.users.get(student.id)!;
      expect(updatedStudent.cached_points).toBe(150);
      expect(updatedStudent.cached_xp).toBe(300);
      expect(sys.enrollments.get(enrollId)!.status).toBe("COMPLETED");

      // Step 7: Notification sent
      const notif = sys.notifications.find(n => n.user_id === student.id && n.type === "SUBMISSION_APPROVED");
      expect(notif).toBeDefined();
      expect(notif!.title).toContain("+150 PTS");
    });

    test("points are NOT credited before admin approval", () => {
      const reg = sys.register("pending@test.com", "Pending Student") as { user: User };
      sys.verifyUser(reg.user.id, adminId);
      sys.setAuth(reg.user.id);

      const enroll = sys.enroll("task-1") as { enrollment_id: string };
      const fileUrl = `${reg.user.id}/${enroll.enrollment_id}/proof.jpg`;
      sys.submit(enroll.enrollment_id, fileUrl);

      // Points still 0 — submission is PENDING
      expect(sys.users.get(reg.user.id)!.cached_points).toBe(0);
    });
  });

  // ─── Flow B: Deadline Enforcement ────────────────────────────

  describe("Flow B: Enrollment blocked when deadline has passed", () => {
    test("cannot enroll in task with expired deadline", () => {
      const reg = sys.register("lateuser@test.com", "Late User") as { user: User };
      sys.verifyUser(reg.user.id, adminId);
      sys.setAuth(reg.user.id);

      const result = sys.enroll("task-expired");
      expect(result).toEqual({ error: "Task deadline has passed" });
    });

    test("cannot submit to task with expired deadline", () => {
      // Manually inject enrollment for expired task (bypass enrollment check)
      const reg = sys.register("expuser@test.com", "Exp User") as { user: User };
      sys.verifyUser(reg.user.id, adminId);
      sys.setAuth(reg.user.id);

      sys.enrollments.set("e-exp", {
        id: "e-exp",
        user_id: reg.user.id,
        task_id: "task-expired",
        status: "ENROLLED",
      });

      const fileUrl = `${reg.user.id}/e-exp/proof.jpg`;
      const result = sys.submit("e-exp", fileUrl);
      expect(result).toEqual({ error: "Task deadline has passed" });
    });
  });

  // ─── Flow C: Reject → Resubmit → Approve ─────────────────────

  describe("Flow C: Submit → Reject → Resubmit → Approve", () => {
    test("student can resubmit after rejection and earn points on re-approval", () => {
      const reg = sys.register("retry@test.com", "Retry Student") as { user: User };
      sys.verifyUser(reg.user.id, adminId);
      sys.setAuth(reg.user.id);

      const enroll = sys.enroll("task-1") as { enrollment_id: string };
      const enrollId = enroll.enrollment_id;

      // First submission
      const sub1 = sys.submit(enrollId, `${reg.user.id}/${enrollId}/v1.jpg`) as { submission_id: string };
      const subId1 = sub1.submission_id;

      // Admin rejects
      sys.review(subId1, adminId, "REJECTED", "Blurry image");
      expect(sys.submissions.get(subId1)!.status).toBe("REJECTED");
      expect(sys.users.get(reg.user.id)!.cached_points).toBe(0); // no points on reject
      expect(sys.enrollments.get(enrollId)!.status).toBe("ENROLLED"); // still enrolled

      // Second submission (allowed after rejection)
      sys.setAuth(reg.user.id);
      const sub2 = sys.submit(enrollId, `${reg.user.id}/${enrollId}/v2.jpg`) as { submission_id: string };
      expect(sub2).toHaveProperty("submission_id");

      // Admin approves second submission
      sys.review(sub2.submission_id, adminId, "APPROVED");
      expect(sys.users.get(reg.user.id)!.cached_points).toBe(150);
      expect(sys.enrollments.get(enrollId)!.status).toBe("COMPLETED");
    });

    test("cannot double-submit while first is PENDING", () => {
      const reg = sys.register("dup@test.com", "Dup Student") as { user: User };
      sys.verifyUser(reg.user.id, adminId);
      sys.setAuth(reg.user.id);

      const enroll = sys.enroll("task-1") as { enrollment_id: string };
      const enrollId = enroll.enrollment_id;

      sys.submit(enrollId, `${reg.user.id}/${enrollId}/v1.jpg`);
      const result = sys.submit(enrollId, `${reg.user.id}/${enrollId}/v2.jpg`);
      expect(result).toEqual({
        error: "You already have an active submission for this task. Wait for review or contact admin.",
      });
    });
  });

  // ─── Flow D: Role Escalation Attack ──────────────────────────

  describe("Flow D: Role escalation attack is blocked end-to-end", () => {
    test("attacker cannot gain admin powers through self-signup", () => {
      // Attacker tries to register as ADMIN
      const reg = sys.register("attacker@test.com", "Hacker", "ADMIN");
      expect(reg).toHaveProperty("user");
      const attacker = (reg as { user: User }).user;
      expect(attacker.role).toBe("STUDENT"); // blocked

      // Admin verifies attacker (for completeness)
      sys.verifyUser(attacker.id, adminId);
      sys.setAuth(attacker.id);

      // Attacker tries to approve their own submission — must be blocked
      const enroll = sys.enroll("task-1") as { enrollment_id: string };
      const fileUrl = `${attacker.id}/${enroll.enrollment_id}/proof.jpg`;
      const sub = sys.submit(enroll.enrollment_id, fileUrl) as { submission_id: string };

      const reviewResult = sys.review(sub.submission_id, attacker.id, "APPROVED");
      expect(reviewResult).toEqual({ error: "Forbidden: admin access required" });

      // Points never awarded
      expect(sys.users.get(attacker.id)!.cached_points).toBe(0);
    });
  });

  // ─── Flow E: Unverified Account Blocked Everywhere ───────────

  describe("Flow E: Unverified account cannot enroll", () => {
    test("PENDING user cannot enroll", () => {
      const reg = sys.register("unverified@test.com", "Unverified") as { user: User };
      // Skip verification
      sys.setAuth(reg.user.id);
      const result = sys.enroll("task-1");
      expect(result).toEqual({ error: "Account must be verified before enrolling in tasks" });
    });

    test("REJECTED user also cannot enroll", () => {
      const reg = sys.register("rejected@test.com", "Rejected") as { user: User };
      sys.users.get(reg.user.id)!.verification_status = "REJECTED";
      sys.setAuth(reg.user.id);
      const result = sys.enroll("task-1");
      expect(result).toEqual({ error: "Account must be verified before enrolling in tasks" });
    });
  });

  // ─── Flow F: Capacity Enforcement ────────────────────────────

  describe("Flow F: Task capacity enforcement across multiple students", () => {
    test("only max_capacity students can enroll", () => {
      sys.tasks.set("task-limited", {
        id: "task-limited",
        title: "Limited Task",
        status: "ACTIVE",
        deadline: null,
        max_capacity: 2,
        points_reward: 100,
        xp_reward: 200,
        submission_type: "URL",
      });

      const results: Array<{ enrollment_id: string } | { error: string }> = [];

      for (let i = 0; i < 3; i++) {
        const reg = sys.register(`cap${i}@test.com`, `Cap Student ${i}`) as { user: User };
        sys.verifyUser(reg.user.id, adminId);
        sys.setAuth(reg.user.id);
        results.push(sys.enroll("task-limited") as { enrollment_id: string } | { error: string });
      }

      const successes = results.filter(r => "enrollment_id" in r);
      const failures = results.filter(r => "error" in r);
      expect(successes).toHaveLength(2);
      expect(failures).toHaveLength(1);
      expect((failures[0] as { error: string }).error).toBe("Task enrollment is full");
    });
  });

  // ─── Flow G: Duplicate Registration ──────────────────────────

  describe("Flow G: Duplicate email prevention", () => {
    test("same email cannot register twice (case-insensitive)", () => {
      sys.register("same@test.com", "Student A");
      const result = sys.register("SAME@TEST.COM", "Student B");
      expect(result).toEqual({ error: "UNIQUE violation: email already registered" });
    });
  });

  // ─── Flow H: Invalid Submission Types ────────────────────────

  describe("Flow H: Invalid file type / missing required submission field", () => {
    test("FILE task with no file_url fails", () => {
      const reg = sys.register("filefail@test.com", "File Fail") as { user: User };
      sys.verifyUser(reg.user.id, adminId);
      sys.setAuth(reg.user.id);
      const enroll = sys.enroll("task-1") as { enrollment_id: string };
      const result = sys.submit(enroll.enrollment_id, null);
      expect(result).toEqual({ error: "file_url is required for FILE submissions" });
    });

    test("FILE task with wrong path (no user ID) fails", () => {
      const reg = sys.register("wrongpath@test.com", "Wrong Path") as { user: User };
      sys.verifyUser(reg.user.id, adminId);
      sys.setAuth(reg.user.id);
      const enroll = sys.enroll("task-1") as { enrollment_id: string };
      const result = sys.submit(enroll.enrollment_id, "other-user/wrong/file.jpg");
      expect(result).toEqual({ error: "Invalid file path: must contain your user ID" });
    });
  });

  // ─── Flow I: Admin Double-Review Prevention ───────────────────

  describe("Flow I: Admin cannot review same submission twice", () => {
    test("reviewing an already-approved submission returns error", () => {
      const reg = sys.register("review2x@test.com", "Review Student") as { user: User };
      sys.verifyUser(reg.user.id, adminId);
      sys.setAuth(reg.user.id);

      const enroll = sys.enroll("task-1") as { enrollment_id: string };
      const fileUrl = `${reg.user.id}/${enroll.enrollment_id}/proof.jpg`;
      const sub = sys.submit(enroll.enrollment_id, fileUrl) as { submission_id: string };

      sys.review(sub.submission_id, adminId, "APPROVED");
      const secondReview = sys.review(sub.submission_id, adminId, "REJECTED");
      expect(secondReview).toEqual({ error: "Submission already reviewed (status: APPROVED)" });
    });
  });
});
