/**
 * backend/models/task.model.ts
 *
 * Task model — mirrors the public.task table schema exactly.
 *
 * DB columns (from Schema/atrributes.json):
 *   id              uuid           NOT NULL  default gen_random_uuid()
 *   campaign_id     uuid           NOT NULL  FK → campaign.id
 *   title           text           NOT NULL
 *   description     text           nullable
 *   points_reward   integer        NOT NULL  default 0
 *   submission_type submission_type NOT NULL default 'FILE'
 *   max_capacity    integer        nullable
 *   deadline        timestamptz    nullable
 *   status          task_status    NOT NULL  default 'DRAFT'
 *   created_by      uuid           NOT NULL
 *   created_at      timestamptz    NOT NULL  default now()
 *   updated_at      timestamptz    NOT NULL  default now()
 *   xp_reward       integer        NOT NULL  default 0
 */

import { CampaignRecord } from "./campaign.model";

// ════════════════════════════════════════════════════════════════
// TYPES
// ════════════════════════════════════════════════════════════════

export type TaskStatus         = "DRAFT" | "ACTIVE" | "CLOSED";
export type SubmissionType     = "FILE"  | "URL"    | "FORM";

export interface TaskRecord {
  id:              string;
  campaign_id:     string;
  title:           string;
  description:     string | null;
  points_reward:   number;
  xp_reward:       number;
  submission_type: SubmissionType;
  max_capacity:    number | null;
  deadline:        string | null;   // ISO 8601 timestamptz
  status:          TaskStatus;
  created_by:      string;
  created_at:      string;
  updated_at:      string;
}

export interface CreateTaskInput {
  campaign_id:      string;
  title:            string;
  description?:     string;
  points_reward?:   number;
  xp_reward?:       number;
  submission_type?: SubmissionType;
  max_capacity?:    number;
  deadline?:        string;         // ISO 8601; optional
  created_by:       string;
  status?:          TaskStatus;
}

export interface TaskValidationError {
  field:   string;
  message: string;
}

// ════════════════════════════════════════════════════════════════
// REPOSITORY INTERFACES (injected — mocked in tests)
// ════════════════════════════════════════════════════════════════

export interface TaskRepository {
  save(task: TaskRecord): Promise<TaskRecord>;
  findById(id: string): Promise<TaskRecord | null>;
}

export interface CampaignLookup {
  findById(id: string): Promise<CampaignRecord | null>;
}

// ════════════════════════════════════════════════════════════════
// VALIDATION HELPERS
// ════════════════════════════════════════════════════════════════

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_SUBMISSION_TYPES: SubmissionType[] = ["FILE", "URL", "FORM"];

export function validateTaskInput(input: CreateTaskInput): TaskValidationError[] {
  const errors: TaskValidationError[] = [];

  // campaign_id — required, valid UUID
  if (!input.campaign_id?.trim()) {
    errors.push({ field: "campaign_id", message: "campaign_id is required" });
  } else if (!UUID_REGEX.test(input.campaign_id)) {
    errors.push({ field: "campaign_id", message: "campaign_id must be a valid UUID" });
  }

  // title — required, non-empty
  if (!input.title?.trim()) {
    errors.push({ field: "title", message: "title is required" });
  } else if (input.title.trim().length > 255) {
    errors.push({ field: "title", message: "title must not exceed 255 characters" });
  }

  // created_by — required, valid UUID
  if (!input.created_by?.trim()) {
    errors.push({ field: "created_by", message: "created_by is required" });
  } else if (!UUID_REGEX.test(input.created_by)) {
    errors.push({ field: "created_by", message: "created_by must be a valid UUID" });
  }

  // points_reward — must be >= 0 if provided
  if (input.points_reward !== undefined && input.points_reward < 0) {
    errors.push({ field: "points_reward", message: "points_reward must be non-negative" });
  }

  // xp_reward — must be >= 0 if provided
  if (input.xp_reward !== undefined && input.xp_reward < 0) {
    errors.push({ field: "xp_reward", message: "xp_reward must be non-negative" });
  }

  // submission_type — must be one of FILE | URL | FORM
  if (input.submission_type !== undefined &&
      !VALID_SUBMISSION_TYPES.includes(input.submission_type)) {
    errors.push({ field: "submission_type", message: "submission_type must be FILE, URL, or FORM" });
  }

  // max_capacity — must be a positive integer if provided
  if (input.max_capacity !== undefined) {
    if (!Number.isInteger(input.max_capacity) || input.max_capacity < 1) {
      errors.push({ field: "max_capacity", message: "max_capacity must be a positive integer" });
    }
  }

  // deadline — if provided, must be a future ISO 8601 timestamp
  if (input.deadline !== undefined && input.deadline !== null) {
    const parsed = Date.parse(input.deadline);
    if (isNaN(parsed)) {
      errors.push({ field: "deadline", message: "deadline must be a valid ISO 8601 timestamp" });
    } else if (parsed <= Date.now()) {
      errors.push({ field: "deadline", message: "deadline must be in the future" });
    }
  }

  return errors;
}

// ════════════════════════════════════════════════════════════════
// MODEL
// ════════════════════════════════════════════════════════════════

let _taskIdCounter = 0;

export class TaskModel {
  constructor(
    private readonly taskRepo: TaskRepository,
    private readonly campaignRepo: CampaignLookup
  ) {}

  /**
   * Creates a new task under an existing, ACTIVE campaign.
   *
   * Business rules:
   *  - All field-level validation must pass first
   *  - campaign_id must reference an existing campaign
   *  - Campaign must be ACTIVE (not DRAFT / ENDED / CANCELLED)
   *  - status defaults to DRAFT
   *  - points_reward / xp_reward default to 0
   *  - submission_type defaults to FILE
   *  - No DB save on any validation or business-rule failure
   */
  async createTask(
    input: CreateTaskInput
  ): Promise<{ task: TaskRecord } | { errors: TaskValidationError[] }> {

    // 1. Field-level validation (no DB call)
    const fieldErrors = validateTaskInput(input);
    if (fieldErrors.length > 0) return { errors: fieldErrors };

    // 2. Campaign existence check (1 DB call)
    const campaign = await this.campaignRepo.findById(input.campaign_id);
    if (!campaign) {
      return { errors: [{ field: "campaign_id", message: "Campaign not found" }] };
    }

    // 3. Campaign must be ACTIVE
    if (campaign.status !== "ACTIVE") {
      return {
        errors: [{
          field:   "campaign_id",
          message: `Cannot add tasks to a campaign with status '${campaign.status}'. Campaign must be ACTIVE.`,
        }],
      };
    }

    // 4. Build record with defaults
    const now = new Date().toISOString();
    const record: TaskRecord = {
      id:              `task-${++_taskIdCounter}`,
      campaign_id:     input.campaign_id,
      title:           input.title.trim(),
      description:     input.description?.trim() ?? null,
      points_reward:   input.points_reward   ?? 0,
      xp_reward:       input.xp_reward       ?? 0,
      submission_type: input.submission_type ?? "FILE",
      max_capacity:    input.max_capacity    ?? null,
      deadline:        input.deadline        ?? null,
      status:          input.status          ?? "DRAFT",
      created_by:      input.created_by,
      created_at:      now,
      updated_at:      now,
    };

    return { task: await this.taskRepo.save(record) };
  }
}
