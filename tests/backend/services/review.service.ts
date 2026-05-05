/**
 * backend/services/review.service.ts
 *
 * Pure-TypeScript extraction of review-submission edge function +
 * review_submission_atomic() Postgres function business rules.
 * Zero Supabase / Deno / DB dependencies — all I/O injected.
 *
 * Rules mirrored from:
 *   - supabase/functions/review-submission/index.ts
 *   - supabase/migrations/015_xp_reward_column.sql (review_submission_atomic)
 *
 *   1.  admin_id is required
 *   2.  submission_id is required
 *   3.  action must be exactly 'APPROVED' or 'REJECTED'
 *   4.  reviewer must exist and have role = 'ADMIN'
 *   5.  submission must exist
 *   6.  submission status must be 'PENDING' (double-review guard)
 *   7.  enrollment must exist
 *   8.  task must exist
 *   9.  on APPROVED with points_reward > 0 → award points + XP
 *   10. on APPROVED → enrollment status → 'COMPLETED'
 *   11. on REJECTED → enrollment unchanged, review_notes stored
 *   12. submission status updated to action value ('APPROVED' | 'REJECTED')
 *   13. reviewed_by = adminId, reviewed_at = now()
 */

// ════════════════════════════════════════════════════════════════
// TYPES
// ════════════════════════════════════════════════════════════════

export type ReviewAction      = "APPROVED" | "REJECTED";
export type SubmissionStatus  = "PENDING" | "APPROVED" | "REJECTED";
export type EnrollmentStatus  = "ENROLLED" | "COMPLETED" | "DROPPED";
export type UserRole          = "STUDENT" | "ADMIN";

export interface AdminRecord {
  id:   string;
  role: UserRole;
}

export interface SubmissionRecord {
  id:            string;
  enrollment_id: string;
  status:        SubmissionStatus;
  reviewed_by:   string | null;
  reviewed_at:   string | null;
  review_notes:  string | null;
}

export interface EnrollmentRecord {
  id:      string;
  user_id: string;  // student
  task_id: string;
  status:  EnrollmentStatus;
}

export interface TaskRecord {
  id:            string;
  title:         string;
  points_reward: number;
  xp_reward:     number;
}

export interface ReviewResult {
  success:        boolean;
  points_awarded: number;
  xp_awarded:     number;
  action:         ReviewAction;
}

export interface ReviewError {
  code:    string;
  message: string;
}

// ════════════════════════════════════════════════════════════════
// REPOSITORY INTERFACES
// ════════════════════════════════════════════════════════════════

export interface AdminLookup {
  findById(id: string): Promise<AdminRecord | null>;
}

export interface SubmissionRepository {
  findById(id: string): Promise<SubmissionRecord | null>;
  updateStatus(
    id: string,
    patch: Pick<SubmissionRecord, "status" | "reviewed_by" | "reviewed_at" | "review_notes">,
  ): Promise<SubmissionRecord>;
}

export interface EnrollmentRepository {
  findById(id: string): Promise<EnrollmentRecord | null>;
  markCompleted(id: string): Promise<void>;
}

export interface TaskLookup {
  findById(id: string): Promise<TaskRecord | null>;
}

export interface PointsGateway {
  award(
    studentId: string,
    points: number,
    xp: number,
    refId: string,
  ): Promise<void>;
}

// ════════════════════════════════════════════════════════════════
// SERVICE
// ════════════════════════════════════════════════════════════════

export class ReviewService {
  constructor(
    private readonly admins:      AdminLookup,
    private readonly submissions: SubmissionRepository,
    private readonly enrollments: EnrollmentRepository,
    private readonly tasks:       TaskLookup,
    private readonly points:      PointsGateway,
  ) {}

  async review(
    adminId: string,
    submissionId: string,
    action: string,
    reviewNotes?: string,
  ): Promise<{ result: ReviewResult } | { error: ReviewError }> {

    const err = (code: string, message: string) => ({ error: { code, message } });

    // ── 1. Input presence ──────────────────────────────────────
    if (!adminId?.trim())       return err("MISSING_ADMIN",      "admin_id is required");
    if (!submissionId?.trim())  return err("MISSING_SUBMISSION",  "submission_id is required");

    // ── 2. Action validation ───────────────────────────────────
    if (!["APPROVED", "REJECTED"].includes(action))
      return err("INVALID_ACTION", "action must be 'APPROVED' or 'REJECTED'");

    const typedAction = action as ReviewAction;

    // ── 3. Admin check ─────────────────────────────────────────
    const admin = await this.admins.findById(adminId);
    if (!admin)               return err("ADMIN_NOT_FOUND", "Admin not found");
    if (admin.role !== "ADMIN")
                              return err("FORBIDDEN", "Forbidden: admin access required");

    // ── 4. Submission existence + status guard ─────────────────
    const submission = await this.submissions.findById(submissionId);
    if (!submission) return err("SUBMISSION_NOT_FOUND", "Submission not found");

    if (submission.status !== "PENDING")
      return err("ALREADY_REVIEWED",
        `Submission already reviewed (status: ${submission.status})`);

    // ── 5. Enrollment + task lookup ────────────────────────────
    const enrollment = await this.enrollments.findById(submission.enrollment_id);
    if (!enrollment) return err("ENROLLMENT_NOT_FOUND", "Enrollment not found");

    const task = await this.tasks.findById(enrollment.task_id);
    if (!task) return err("TASK_NOT_FOUND", "Task not found");

    // ── 6. Update submission row ───────────────────────────────
    const now = new Date().toISOString();
    await this.submissions.updateStatus(submissionId, {
      status:       typedAction,
      reviewed_by:  adminId,
      reviewed_at:  now,
      review_notes: reviewNotes ?? null,
    });

    let ptsAwarded = 0;
    let xpAwarded  = 0;

    // ── 7. Award points + mark enrollment complete (APPROVED) ──
    if (typedAction === "APPROVED" && task.points_reward > 0) {
      await this.points.award(
        enrollment.user_id,
        task.points_reward,
        task.xp_reward,
        submissionId,
      );
      ptsAwarded = task.points_reward;
      xpAwarded  = task.xp_reward;
      await this.enrollments.markCompleted(enrollment.id);
    }

    return {
      result: {
        success:        true,
        points_awarded: ptsAwarded,
        xp_awarded:     xpAwarded,
        action:         typedAction,
      },
    };
  }
}
