/**
 * backend/services/enrollment.service.ts
 *
 * Pure-TypeScript extraction of the enroll-in-task edge function business rules.
 * All external I/O is injected — zero Supabase / Deno dependencies.
 *
 * Business rules (mirrored from supabase/functions/enroll-in-task/index.ts):
 *   1. user must exist, be active, and verification_status = 'VERIFIED'
 *   2. task must exist and have status = 'ACTIVE'
 *   3. task.deadline must not have passed
 *   4. campaign (if present) must not be ENDED, and end_date must not have passed
 *   5. task enrollment count must be < max_capacity (if set)
 *   6. no duplicate enrollment (user_id + task_id unique)
 *   7. if duplicate exists with status COMPLETED → distinct message
 */

// ════════════════════════════════════════════════════════════════
// TYPES
// ════════════════════════════════════════════════════════════════

export type VerificationStatus  = "PENDING" | "VERIFIED" | "REJECTED";
export type EnrollmentStatus    = "ENROLLED" | "COMPLETED" | "DROPPED";
export type TaskStatus          = "DRAFT" | "ACTIVE" | "CLOSED";
export type CampaignStatus      = "DRAFT" | "ACTIVE" | "ENDED" | "CANCELLED";

export interface UserRecord {
  id:                  string;
  verification_status: VerificationStatus;
  is_active:           boolean;
}

export interface TaskRecord {
  id:           string;
  status:       TaskStatus;
  deadline:     string | null;   // ISO 8601 | null
  max_capacity: number | null;
  campaign_id:  string | null;
}

export interface CampaignRecord {
  id:       string;
  status:   CampaignStatus;
  end_date: string;              // YYYY-MM-DD
}

export interface EnrollmentRecord {
  id:          string;
  user_id:     string;
  task_id:     string;
  status:      EnrollmentStatus;
  enrolled_at: string;
}

export interface EnrollmentError {
  code:    string;   // machine-readable key
  message: string;
}

// ════════════════════════════════════════════════════════════════
// REPOSITORY INTERFACES
// ════════════════════════════════════════════════════════════════

export interface UserLookup {
  findById(id: string): Promise<UserRecord | null>;
}

export interface TaskLookup {
  findById(id: string): Promise<TaskRecord | null>;
}

export interface CampaignLookup {
  findById(id: string): Promise<CampaignRecord | null>;
}

export interface EnrollmentRepository {
  findByUserAndTask(userId: string, taskId: string): Promise<EnrollmentRecord | null>;
  countByTask(taskId: string): Promise<number>;
  save(record: Omit<EnrollmentRecord, "id" | "enrolled_at">): Promise<EnrollmentRecord>;
}

// ════════════════════════════════════════════════════════════════
// SERVICE
// ════════════════════════════════════════════════════════════════

let _enrollCounter = 0;

export class EnrollmentService {
  constructor(
    private readonly users:       UserLookup,
    private readonly tasks:       TaskLookup,
    private readonly campaigns:   CampaignLookup,
    private readonly enrollments: EnrollmentRepository,
  ) {}

  async enroll(
    userId: string,
    taskId: string,
  ): Promise<{ enrollment: EnrollmentRecord } | { error: EnrollmentError }> {

    const err = (code: string, message: string) => ({ error: { code, message } });

    // ── Input presence ──────────────────────────────────────────
    if (!userId?.trim()) return err("MISSING_USER",   "user_id is required");
    if (!taskId?.trim()) return err("MISSING_TASK",   "task_id is required");

    // ── 1. User checks ──────────────────────────────────────────
    const user = await this.users.findById(userId);
    if (!user)            return err("USER_NOT_FOUND",   "User not found");
    if (!user.is_active)  return err("DEACTIVATED",      "Account is deactivated");
    if (user.verification_status !== "VERIFIED")
                          return err("NOT_VERIFIED",     "Account must be verified before enrolling");

    // ── 2. Task checks ──────────────────────────────────────────
    const task = await this.tasks.findById(taskId);
    if (!task)                    return err("TASK_NOT_FOUND", "Task not found");
    if (task.status !== "ACTIVE") return err("TASK_INACTIVE",  "Task is not active");

    if (task.deadline && new Date(task.deadline) < new Date())
                                  return err("DEADLINE_PASSED", "Task deadline has passed");

    // ── 3. Campaign checks ──────────────────────────────────────
    if (task.campaign_id) {
      const campaign = await this.campaigns.findById(task.campaign_id);
      if (campaign) {
        if (campaign.status === "ENDED")
          return err("CAMPAIGN_ENDED", "This campaign has ended");
        if (campaign.end_date && new Date(campaign.end_date) < new Date())
          return err("CAMPAIGN_EXPIRED", "This campaign's deadline has passed");
      }
    }

    // ── 4. Capacity check ───────────────────────────────────────
    if (task.max_capacity !== null) {
      const count = await this.enrollments.countByTask(taskId);
      if (count >= task.max_capacity)
        return err("CAPACITY_FULL", "Task enrollment is full");
    }

    // ── 5. Duplicate check ──────────────────────────────────────
    const existing = await this.enrollments.findByUserAndTask(userId, taskId);
    if (existing) {
      if (existing.status === "COMPLETED")
        return err("ALREADY_COMPLETED", "Already completed this task");
      return err("ALREADY_ENROLLED", "Already enrolled in this task");
    }

    // ── 6. Insert ───────────────────────────────────────────────
    const record = await this.enrollments.save({
      user_id: userId,
      task_id: taskId,
      status:  "ENROLLED",
    });

    return { enrollment: record };
  }
}
