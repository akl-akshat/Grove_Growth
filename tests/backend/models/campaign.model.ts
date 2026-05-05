/**
 * backend/models/campaign.model.ts
 *
 * Campaign model — mirrors the public.campaign table schema exactly.
 *
 * DB columns (from Schema/atrributes.json + add_campaign_bonus.sql):
 *   id           uuid           NOT NULL  default gen_random_uuid()
 *   title        text           NOT NULL
 *   description  text           nullable
 *   brand_name   text           nullable
 *   status       campaign_status NOT NULL default 'DRAFT'
 *   start_date   date           NOT NULL
 *   end_date     date           NOT NULL
 *   created_by   uuid           NOT NULL
 *   bonus_points integer        NOT NULL  default 0
 *   bonus_xp     integer        NOT NULL  default 0
 *   created_at   timestamptz    NOT NULL  default now()
 *   updated_at   timestamptz    NOT NULL  default now()
 */

// ════════════════════════════════════════════════════════════════
// TYPES
// ════════════════════════════════════════════════════════════════

export type CampaignStatus = "DRAFT" | "ACTIVE" | "ENDED" | "CANCELLED";

export interface CampaignRecord {
  id:           string;
  title:        string;
  description:  string | null;
  brand_name:   string | null;
  status:       CampaignStatus;
  start_date:   string;   // "YYYY-MM-DD"
  end_date:     string;   // "YYYY-MM-DD"
  created_by:   string;   // admin user UUID
  bonus_points: number;
  bonus_xp:     number;
  created_at:   string;
  updated_at:   string;
}

export interface CreateCampaignInput {
  title:        string;
  description?: string;
  brand_name?:  string;
  start_date:   string;
  end_date:     string;
  created_by:   string;
  bonus_points?: number;
  bonus_xp?:    number;
  status?:      CampaignStatus; // optional override; defaults to DRAFT
}

export interface ValidationError {
  field: string;
  message: string;
}

// ════════════════════════════════════════════════════════════════
// REPOSITORY INTERFACE (injected — mocked in tests)
// ════════════════════════════════════════════════════════════════

export interface CampaignRepository {
  save(campaign: CampaignRecord): Promise<CampaignRecord>;
  findById(id: string): Promise<CampaignRecord | null>;
  findByTitle(title: string): Promise<CampaignRecord | null>;
}

// ════════════════════════════════════════════════════════════════
// VALIDATION
// ════════════════════════════════════════════════════════════════

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Returns true only if the string is YYYY-MM-DD with a valid calendar day. */
function isValidCalendarDate(s: string): boolean {
  if (!DATE_REGEX.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  if (m < 1 || m > 12) return false;
  // Build a Date and check no overflow happened
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth()   === m - 1 &&
    dt.getUTCDate()    === d
  );
}


export function validateCampaignInput(input: CreateCampaignInput): ValidationError[] {
  const errors: ValidationError[] = [];

  // title — required, non-empty
  if (!input.title || !input.title.trim()) {
    errors.push({ field: "title", message: "Title is required" });
  } else if (input.title.trim().length > 255) {
    errors.push({ field: "title", message: "Title must not exceed 255 characters" });
  }

  // created_by — required, must be a valid UUID
  if (!input.created_by || !input.created_by.trim()) {
    errors.push({ field: "created_by", message: "created_by (admin UUID) is required" });
  } else if (!UUID_REGEX.test(input.created_by)) {
    errors.push({ field: "created_by", message: "created_by must be a valid UUID" });
  }

  // start_date — required, must be YYYY-MM-DD valid calendar date
  if (!input.start_date) {
    errors.push({ field: "start_date", message: "start_date is required" });
  } else if (!isValidCalendarDate(input.start_date)) {
    errors.push({ field: "start_date", message: "start_date must be a valid date (YYYY-MM-DD)" });
  }

  // end_date — required, must be YYYY-MM-DD valid calendar date
  if (!input.end_date) {
    errors.push({ field: "end_date", message: "end_date is required" });
  } else if (!isValidCalendarDate(input.end_date)) {
    errors.push({ field: "end_date", message: "end_date must be a valid date (YYYY-MM-DD)" });
  }

  // date range — end_date must be >= start_date (only if both are valid calendar dates)
  if (isValidCalendarDate(input.start_date) && isValidCalendarDate(input.end_date)) {
    if (new Date(input.end_date) < new Date(input.start_date)) {
      errors.push({ field: "end_date", message: "end_date must be on or after start_date" });
    }
  }

  // bonus_points / bonus_xp — must not be negative if provided
  if (input.bonus_points !== undefined && input.bonus_points < 0) {
    errors.push({ field: "bonus_points", message: "bonus_points must be non-negative" });
  }
  if (input.bonus_xp !== undefined && input.bonus_xp < 0) {
    errors.push({ field: "bonus_xp", message: "bonus_xp must be non-negative" });
  }

  return errors;
}

// ════════════════════════════════════════════════════════════════
// MODEL
// ════════════════════════════════════════════════════════════════

let _idCounter = 0;

export class CampaignModel {
  constructor(private readonly db: CampaignRepository) {}

  /**
   * Creates a new campaign record.
   *
   * Rules:
   *  - title, start_date, end_date, created_by are required
   *  - end_date must be >= start_date
   *  - status defaults to DRAFT
   *  - bonus_points / bonus_xp default to 0
   *  - No real DB call on validation failure
   */
  async createCampaign(
    input: CreateCampaignInput
  ): Promise<{ campaign: CampaignRecord } | { errors: ValidationError[] }> {
    const errors = validateCampaignInput(input);
    if (errors.length > 0) return { errors };

    const now = new Date().toISOString();
    const record: CampaignRecord = {
      id:           `campaign-${++_idCounter}`,
      title:        input.title.trim(),
      description:  input.description?.trim() ?? null,
      brand_name:   input.brand_name?.trim() ?? null,
      status:       input.status ?? "DRAFT",         // default: DRAFT
      start_date:   input.start_date,
      end_date:     input.end_date,
      created_by:   input.created_by,
      bonus_points: input.bonus_points ?? 0,          // default: 0
      bonus_xp:     input.bonus_xp    ?? 0,          // default: 0
      created_at:   now,
      updated_at:   now,
    };

    return { campaign: await this.db.save(record) };
  }
}
