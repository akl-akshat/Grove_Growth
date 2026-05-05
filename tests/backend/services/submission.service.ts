/**
 * backend/services/submission.service.ts
 *
 * Pure-TypeScript extraction of submit-task/index.ts business rules.
 * Zero Supabase / Deno dependencies — all I/O injected.
 *
 * Rules mirrored from the edge function:
 *   1. enrollment_id is required
 *   2. enrollment must exist
 *   3. enrollment must belong to the requesting user (ownership)
 *   4. enrollment status must not be COMPLETED or DROPPED
 *   5. linked task must be ACTIVE
 *   6. task deadline must not have passed
 *   7. submission_type field matching:
 *        FILE  → file_url required
 *        URL   → link_url required
 *        FORM  → form_data required
 *   8. FILE: storage path must contain userId + enrollmentId (path validation)
 *   9. no active (PENDING/APPROVED) submission already exists per enrollment
 *      (partial unique index — checked at service layer too)
 *  10. result status = 'PENDING', linked to enrollment_id
 */

// ════════════════════════════════════════════════════════════════
// TYPES  (mirrored from DB schema)
// ════════════════════════════════════════════════════════════════

export type EnrollmentStatus  = "ENROLLED" | "COMPLETED" | "DROPPED";
export type TaskStatus        = "DRAFT" | "ACTIVE" | "CLOSED";
export type SubmissionType    = "FILE" | "URL" | "FORM";
export type SubmissionStatus  = "PENDING" | "APPROVED" | "REJECTED";

export interface EnrollmentRecord {
  id:      string;
  user_id: string;
  task_id: string;
  status:  EnrollmentStatus;
}

export interface TaskRecord {
  id:              string;
  status:          TaskStatus;
  deadline:        string | null;
  submission_type: SubmissionType;
}

export interface SubmissionRecord {
  id:            string;
  enrollment_id: string;
  file_url:      string | null;
  link_url:      string | null;
  form_data:     Record<string, unknown> | null;
  notes:         string | null;
  status:        SubmissionStatus;   // always 'PENDING' on creation
  submitted_at:  string;
}

export interface CreateSubmissionInput {
  enrollment_id: string;
  file_url?:     string;
  link_url?:     string;
  form_data?:    Record<string, unknown>;
  notes?:        string;
}

export interface SubmissionError {
  code:    string;
  message: string;
}

// ════════════════════════════════════════════════════════════════
// REPOSITORY / LOOKUP INTERFACES
// ════════════════════════════════════════════════════════════════

export interface EnrollmentLookup {
  findById(id: string): Promise<EnrollmentRecord | null>;
}

export interface TaskLookup {
  findById(id: string): Promise<TaskRecord | null>;
}

export interface SubmissionRepository {
  /** Returns existing PENDING or APPROVED submission for an enrollment, if any. */
  findActiveByEnrollment(enrollmentId: string): Promise<SubmissionRecord | null>;
  save(record: Omit<SubmissionRecord, "id" | "submitted_at">): Promise<SubmissionRecord>;
}

// ════════════════════════════════════════════════════════════════
// STORAGE PATH VALIDATOR  (ported from edge function)
// ════════════════════════════════════════════════════════════════

export function validateStoragePath(
  fileUrl: string,
  userId: string,
  enrollmentId: string,
): { valid: boolean; reason?: string } {
  const parts = fileUrl.split("/");
  const uidIdx = parts.indexOf(userId);
  if (uidIdx === -1)
    return { valid: false, reason: "File path must contain your user ID" };
  if (parts[uidIdx + 1] !== enrollmentId)
    return { valid: false, reason: "File path must be in format: {user_id}/{enrollment_id}/filename" };
  if (!fileUrl.includes("submissions"))
    return { valid: false, reason: "File must be in the 'submissions' bucket" };
  return { valid: true };
}

// ════════════════════════════════════════════════════════════════
// SERVICE
// ════════════════════════════════════════════════════════════════

let _subCounter = 0;

export class SubmissionService {
  constructor(
    private readonly enrollments: EnrollmentLookup,
    private readonly tasks:       TaskLookup,
    private readonly submissions: SubmissionRepository,
  ) {}

  async submit(
    userId: string,
    input: CreateSubmissionInput,
  ): Promise<{ submission: SubmissionRecord } | { error: SubmissionError }> {

    const err = (code: string, message: string) => ({ error: { code, message } });

    // ── 1. Input presence ──────────────────────────────────────
    if (!userId?.trim())              return err("MISSING_USER",       "user_id is required");
    if (!input.enrollment_id?.trim()) return err("MISSING_ENROLLMENT", "enrollment_id is required");

    // ── 2. Enrollment existence ────────────────────────────────
    const enrollment = await this.enrollments.findById(input.enrollment_id);
    if (!enrollment) return err("ENROLLMENT_NOT_FOUND", "Enrollment not found");

    // ── 3. Ownership (never trust client) ─────────────────────
    if (enrollment.user_id !== userId)
      return err("FORBIDDEN", "Forbidden: enrollment does not belong to you");

    // ── 4. Enrollment status guards ───────────────────────────
    if (enrollment.status === "COMPLETED")
      return err("ALREADY_COMPLETED", "Task already completed");
    if (enrollment.status === "DROPPED")
      return err("ENROLLMENT_DROPPED", "Enrollment was dropped");

    // ── 5. Task checks ────────────────────────────────────────
    const task = await this.tasks.findById(enrollment.task_id);
    if (!task) return err("TASK_NOT_FOUND", "Task not found");
    if (task.status !== "ACTIVE")
      return err("TASK_INACTIVE", "Task is no longer active");
    if (task.deadline && new Date(task.deadline) < new Date())
      return err("DEADLINE_PASSED", "Task deadline has passed");

    // ── 6. Submission-type field matching ─────────────────────
    const subType = task.submission_type;
    if (subType === "FILE" && !input.file_url)
      return err("MISSING_FILE_URL", "file_url is required for FILE submissions");
    if (subType === "URL" && !input.link_url)
      return err("MISSING_LINK_URL", "link_url is required for URL submissions");
    if (subType === "FORM" && !input.form_data)
      return err("MISSING_FORM_DATA", "form_data is required for FORM submissions");

    // ── 7. Storage path validation (FILE only) ────────────────
    if (subType === "FILE" && input.file_url) {
      const check = validateStoragePath(input.file_url, userId, input.enrollment_id);
      if (!check.valid)
        return err("INVALID_FILE_PATH", `Invalid file path: ${check.reason}`);
    }

    // ── 8. Duplicate active submission check ──────────────────
    const active = await this.submissions.findActiveByEnrollment(input.enrollment_id);
    if (active)
      return err("DUPLICATE_SUBMISSION",
        "You already have an active submission for this task. Wait for review or contact admin.");

    // ── 9. Persist ────────────────────────────────────────────
    const record = await this.submissions.save({
      enrollment_id: input.enrollment_id,
      file_url:  subType === "FILE" ? (input.file_url ?? null) : null,
      link_url:  subType === "URL"  ? (input.link_url ?? null) : null,
      form_data: subType === "FORM" ? (input.form_data ?? null) : null,
      notes:     input.notes ?? null,
      status:    "PENDING",
    });

    return { submission: record };
  }
}
