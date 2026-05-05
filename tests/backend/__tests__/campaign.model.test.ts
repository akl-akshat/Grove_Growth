/**
 * backend/__tests__/campaign.model.test.ts
 *
 * ══════════════════════════════════════════════════════════════════
 * UNIT TESTS — Campaign Model
 * ══════════════════════════════════════════════════════════════════
 *
 * Test cases:
 *   1. Create campaign with valid data
 *   2. Missing required fields should fail
 *   3. Invalid date range (end_date before start_date) should fail
 *   4. Default status assignment (DRAFT) works
 *   5. Default bonus fields (0) work
 *   6. Optional fields handled correctly
 *   7. Validation errors handled — no DB call made
 *   8. Campaign object fields validated after creation
 *
 * Mock: CampaignRepository (jest.Mocked<T>)
 * No real DB, no real Supabase calls.
 */

import {
  CampaignModel,
  CampaignRecord,
  CampaignRepository,
  CreateCampaignInput,
  validateCampaignInput,
} from "../models/campaign.model";

// ════════════════════════════════════════════════════════════════
// MOCK FACTORY
// ════════════════════════════════════════════════════════════════

function mockRepo(): jest.Mocked<CampaignRepository> {
  return {
    save:        jest.fn(async (c: CampaignRecord): Promise<CampaignRecord> => c),
    findById:    jest.fn(async (_id: string): Promise<CampaignRecord | null> => null),
    findByTitle: jest.fn(async (_title: string): Promise<CampaignRecord | null> => null),
  };
}

// ════════════════════════════════════════════════════════════════
// FIXTURE
// ════════════════════════════════════════════════════════════════

const ADMIN_UUID = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";

const VALID_INPUT: CreateCampaignInput = {
  title:       "Grove Growth Spring Campaign",
  description: "A student engagement campaign for Spring 2026",
  brand_name:  "Grove Growth",
  start_date:  "2026-06-01",
  end_date:    "2026-08-31",
  created_by:  ADMIN_UUID,
};

// ════════════════════════════════════════════════════════════════
// 1. STANDALONE VALIDATOR UNIT TESTS
// ════════════════════════════════════════════════════════════════

describe("validateCampaignInput() — standalone", () => {

  test("valid input → empty error array", () => {
    expect(validateCampaignInput(VALID_INPUT)).toHaveLength(0);
  });

  // ── Required fields ───────────────────────────────────────────

  test("missing title → error on 'title'", () => {
    const errors = validateCampaignInput({ ...VALID_INPUT, title: "" });
    expect(errors.some(e => e.field === "title")).toBe(true);
  });

  test("whitespace-only title → error on 'title'", () => {
    const errors = validateCampaignInput({ ...VALID_INPUT, title: "   " });
    expect(errors.some(e => e.field === "title")).toBe(true);
  });

  test("title > 255 chars → error on 'title'", () => {
    const errors = validateCampaignInput({ ...VALID_INPUT, title: "A".repeat(256) });
    expect(errors.some(e => e.field === "title")).toBe(true);
    expect(errors.find(e => e.field === "title")!.message).toContain("255");
  });

  test("missing start_date → error on 'start_date'", () => {
    const errors = validateCampaignInput({ ...VALID_INPUT, start_date: "" });
    expect(errors.some(e => e.field === "start_date")).toBe(true);
  });

  test("missing end_date → error on 'end_date'", () => {
    const errors = validateCampaignInput({ ...VALID_INPUT, end_date: "" });
    expect(errors.some(e => e.field === "end_date")).toBe(true);
  });

  test("missing created_by → error on 'created_by'", () => {
    const errors = validateCampaignInput({ ...VALID_INPUT, created_by: "" });
    expect(errors.some(e => e.field === "created_by")).toBe(true);
  });

  test("non-UUID created_by → error on 'created_by'", () => {
    const errors = validateCampaignInput({ ...VALID_INPUT, created_by: "not-a-uuid" });
    expect(errors.some(e => e.field === "created_by")).toBe(true);
    expect(errors.find(e => e.field === "created_by")!.message).toContain("UUID");
  });

  // ── Date format ───────────────────────────────────────────────

  test("invalid start_date format → error", () => {
    const errors = validateCampaignInput({ ...VALID_INPUT, start_date: "01-06-2026" });
    expect(errors.some(e => e.field === "start_date")).toBe(true);
  });

  test("invalid end_date format → error", () => {
    const errors = validateCampaignInput({ ...VALID_INPUT, end_date: "31/08/2026" });
    expect(errors.some(e => e.field === "end_date")).toBe(true);
  });

  test("non-existent date (Feb 30) → error (day overflow)", () => {
    const errors = validateCampaignInput({ ...VALID_INPUT, start_date: "2026-02-30" });
    expect(errors.some(e => e.field === "start_date")).toBe(true);
  });

  test("invalid month (13) → error", () => {
    const errors = validateCampaignInput({ ...VALID_INPUT, start_date: "2026-13-01" });
    expect(errors.some(e => e.field === "start_date")).toBe(true);
  });

  // ── Date range ────────────────────────────────────────────────

  test("end_date before start_date → error on 'end_date'", () => {
    const errors = validateCampaignInput({
      ...VALID_INPUT,
      start_date: "2026-08-31",
      end_date:   "2026-06-01",
    });
    const err = errors.find(e => e.field === "end_date");
    expect(err).toBeDefined();
    expect(err!.message).toContain("on or after start_date");
  });

  test("end_date same as start_date → valid (single-day campaign)", () => {
    const errors = validateCampaignInput({
      ...VALID_INPUT,
      start_date: "2026-06-01",
      end_date:   "2026-06-01",
    });
    expect(errors).toHaveLength(0);
  });

  test("end_date one day before start_date → error", () => {
    const errors = validateCampaignInput({
      ...VALID_INPUT,
      start_date: "2026-06-15",
      end_date:   "2026-06-14",
    });
    expect(errors.some(e => e.field === "end_date")).toBe(true);
  });

  // ── Bonus fields ──────────────────────────────────────────────

  test("negative bonus_points → error", () => {
    const errors = validateCampaignInput({ ...VALID_INPUT, bonus_points: -1 });
    expect(errors.some(e => e.field === "bonus_points")).toBe(true);
  });

  test("negative bonus_xp → error", () => {
    const errors = validateCampaignInput({ ...VALID_INPUT, bonus_xp: -100 });
    expect(errors.some(e => e.field === "bonus_xp")).toBe(true);
  });

  test("zero bonus values → valid", () => {
    const errors = validateCampaignInput({ ...VALID_INPUT, bonus_points: 0, bonus_xp: 0 });
    expect(errors).toHaveLength(0);
  });

  // ── Multiple errors ───────────────────────────────────────────

  test("multiple missing fields → multiple errors", () => {
    const errors = validateCampaignInput({
      title:      "",
      start_date: "",
      end_date:   "",
      created_by: "",
    });
    expect(errors.length).toBeGreaterThanOrEqual(3);
    const fields = errors.map(e => e.field);
    expect(fields).toContain("title");
    expect(fields).toContain("start_date");
    expect(fields).toContain("end_date");
    expect(fields).toContain("created_by");
  });
});

// ════════════════════════════════════════════════════════════════
// 2. CampaignModel.createCampaign() — SUCCESS CASES
// ════════════════════════════════════════════════════════════════

describe("CampaignModel.createCampaign() — Valid data", () => {
  let db: jest.Mocked<CampaignRepository>;
  let model: CampaignModel;

  beforeEach(() => {
    db = mockRepo();
    model = new CampaignModel(db);
  });

  test("returns a campaign record (not errors)", async () => {
    const result = await model.createCampaign(VALID_INPUT);
    expect(result).toHaveProperty("campaign");
    expect(result).not.toHaveProperty("errors");
  });

  test("campaign has correct title (trimmed)", async () => {
    const result = await model.createCampaign({ ...VALID_INPUT, title: "  My Campaign  " });
    const { campaign } = result as { campaign: CampaignRecord };
    expect(campaign.title).toBe("My Campaign");
  });

  test("campaign has correct start_date and end_date", async () => {
    const result = await model.createCampaign(VALID_INPUT);
    const { campaign } = result as { campaign: CampaignRecord };
    expect(campaign.start_date).toBe("2026-06-01");
    expect(campaign.end_date).toBe("2026-08-31");
  });

  test("campaign has correct created_by", async () => {
    const result = await model.createCampaign(VALID_INPUT);
    const { campaign } = result as { campaign: CampaignRecord };
    expect(campaign.created_by).toBe(ADMIN_UUID);
  });

  test("campaign has correct description and brand_name", async () => {
    const result = await model.createCampaign(VALID_INPUT);
    const { campaign } = result as { campaign: CampaignRecord };
    expect(campaign.description).toBe("A student engagement campaign for Spring 2026");
    expect(campaign.brand_name).toBe("Grove Growth");
  });

  test("repo.save() called exactly once", async () => {
    await model.createCampaign(VALID_INPUT);
    expect(db.save).toHaveBeenCalledTimes(1);
  });

  test("repo.save() called with the exact record that is returned", async () => {
    const result = await model.createCampaign(VALID_INPUT);
    const returned = (result as { campaign: CampaignRecord }).campaign;
    const saved = db.save.mock.calls[0][0] as CampaignRecord;
    expect(saved).toEqual(returned);
  });

  test("campaign has a non-empty id", async () => {
    const result = await model.createCampaign(VALID_INPUT);
    const { campaign } = result as { campaign: CampaignRecord };
    expect(campaign.id).toBeTruthy();
  });

  test("campaign has created_at and updated_at timestamps", async () => {
    const result = await model.createCampaign(VALID_INPUT);
    const { campaign } = result as { campaign: CampaignRecord };
    expect(campaign.created_at).toBeTruthy();
    expect(campaign.updated_at).toBeTruthy();
    // Must be valid ISO timestamps
    expect(new Date(campaign.created_at).toISOString()).toBe(campaign.created_at);
  });
});

// ════════════════════════════════════════════════════════════════
// 3. DEFAULT STATUS = DRAFT
// ════════════════════════════════════════════════════════════════

describe("CampaignModel.createCampaign() — Default status", () => {
  let db: jest.Mocked<CampaignRepository>;
  let model: CampaignModel;

  beforeEach(() => {
    db = mockRepo();
    model = new CampaignModel(db);
  });

  test("no status provided → defaults to 'DRAFT'", async () => {
    const result = await model.createCampaign(VALID_INPUT);
    const { campaign } = result as { campaign: CampaignRecord };
    expect(campaign.status).toBe("DRAFT");
  });

  test("explicit status=ACTIVE is preserved", async () => {
    const result = await model.createCampaign({ ...VALID_INPUT, status: "ACTIVE" });
    const { campaign } = result as { campaign: CampaignRecord };
    expect(campaign.status).toBe("ACTIVE");
  });

  test("explicit status=ENDED is preserved", async () => {
    const result = await model.createCampaign({ ...VALID_INPUT, status: "ENDED" });
    const { campaign } = result as { campaign: CampaignRecord };
    expect(campaign.status).toBe("ENDED");
  });

  test("explicit status=CANCELLED is preserved", async () => {
    const result = await model.createCampaign({ ...VALID_INPUT, status: "CANCELLED" });
    const { campaign } = result as { campaign: CampaignRecord };
    expect(campaign.status).toBe("CANCELLED");
  });
});

// ════════════════════════════════════════════════════════════════
// 4. DEFAULT BONUS FIELDS = 0
// ════════════════════════════════════════════════════════════════

describe("CampaignModel.createCampaign() — Default bonus fields", () => {
  let model: CampaignModel;

  beforeEach(() => { model = new CampaignModel(mockRepo()); });

  test("no bonus_points provided → defaults to 0", async () => {
    const result = await model.createCampaign(VALID_INPUT);
    expect((result as { campaign: CampaignRecord }).campaign.bonus_points).toBe(0);
  });

  test("no bonus_xp provided → defaults to 0", async () => {
    const result = await model.createCampaign(VALID_INPUT);
    expect((result as { campaign: CampaignRecord }).campaign.bonus_xp).toBe(0);
  });

  test("explicit bonus_points=500 is preserved", async () => {
    const result = await model.createCampaign({ ...VALID_INPUT, bonus_points: 500 });
    expect((result as { campaign: CampaignRecord }).campaign.bonus_points).toBe(500);
  });

  test("explicit bonus_xp=1000 is preserved", async () => {
    const result = await model.createCampaign({ ...VALID_INPUT, bonus_xp: 1000 });
    expect((result as { campaign: CampaignRecord }).campaign.bonus_xp).toBe(1000);
  });
});

// ════════════════════════════════════════════════════════════════
// 5. OPTIONAL FIELDS
// ════════════════════════════════════════════════════════════════

describe("CampaignModel.createCampaign() — Optional fields", () => {
  let model: CampaignModel;

  beforeEach(() => { model = new CampaignModel(mockRepo()); });

  test("no description → stored as null", async () => {
    const result = await model.createCampaign({
      title: "Minimal Campaign", start_date: "2026-06-01",
      end_date: "2026-08-31", created_by: ADMIN_UUID,
    });
    expect((result as { campaign: CampaignRecord }).campaign.description).toBeNull();
  });

  test("no brand_name → stored as null", async () => {
    const result = await model.createCampaign({
      title: "Minimal Campaign", start_date: "2026-06-01",
      end_date: "2026-08-31", created_by: ADMIN_UUID,
    });
    expect((result as { campaign: CampaignRecord }).campaign.brand_name).toBeNull();
  });

  test("description is trimmed before storage", async () => {
    const result = await model.createCampaign({ ...VALID_INPUT, description: "  My Desc  " });
    expect((result as { campaign: CampaignRecord }).campaign.description).toBe("My Desc");
  });
});

// ════════════════════════════════════════════════════════════════
// 6. FAILURE CASES — No DB call on validation error
// ════════════════════════════════════════════════════════════════

describe("CampaignModel.createCampaign() — Validation errors, no DB call", () => {
  let db: jest.Mocked<CampaignRepository>;
  let model: CampaignModel;

  beforeEach(() => {
    db = mockRepo();
    model = new CampaignModel(db);
  });

  test("missing title → returns errors, repo.save NOT called", async () => {
    const result = await model.createCampaign({ ...VALID_INPUT, title: "" });
    expect(result).toHaveProperty("errors");
    expect(db.save).not.toHaveBeenCalled();
  });

  test("missing start_date → returns errors, repo.save NOT called", async () => {
    const result = await model.createCampaign({ ...VALID_INPUT, start_date: "" });
    expect(result).toHaveProperty("errors");
    expect(db.save).not.toHaveBeenCalled();
  });

  test("missing end_date → returns errors, repo.save NOT called", async () => {
    const result = await model.createCampaign({ ...VALID_INPUT, end_date: "" });
    expect(result).toHaveProperty("errors");
    expect(db.save).not.toHaveBeenCalled();
  });

  test("missing created_by → returns errors, repo.save NOT called", async () => {
    const result = await model.createCampaign({ ...VALID_INPUT, created_by: "" });
    expect(result).toHaveProperty("errors");
    expect(db.save).not.toHaveBeenCalled();
  });

  test("end_date before start_date → returns errors, repo.save NOT called", async () => {
    const result = await model.createCampaign({
      ...VALID_INPUT,
      start_date: "2026-08-31",
      end_date:   "2026-06-01",
    });
    expect(result).toHaveProperty("errors");
    const { errors } = result as { errors: Array<{ field: string; message: string }> };
    expect(errors.some(e => e.field === "end_date")).toBe(true);
    expect(db.save).not.toHaveBeenCalled();
  });

  test("negative bonus_points → returns errors, repo.save NOT called", async () => {
    const result = await model.createCampaign({ ...VALID_INPUT, bonus_points: -50 });
    expect(result).toHaveProperty("errors");
    expect(db.save).not.toHaveBeenCalled();
  });

  test("errors array contains field and message", async () => {
    const result = await model.createCampaign({ ...VALID_INPUT, title: "" });
    const { errors } = result as { errors: Array<{ field: string; message: string }> };
    expect(errors[0]).toHaveProperty("field");
    expect(errors[0]).toHaveProperty("message");
    expect(typeof errors[0].field).toBe("string");
    expect(typeof errors[0].message).toBe("string");
  });
});
