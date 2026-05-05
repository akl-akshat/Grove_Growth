/**
 * backend/__tests__/task.model.test.ts
 *
 * ══════════════════════════════════════════════════════════════════
 * UNIT TESTS — Task Model
 * ══════════════════════════════════════════════════════════════════
 *
 * Test cases:
 *   1.  Create task with valid data under an ACTIVE campaign
 *   2.  Missing required fields should fail
 *   3.  Invalid points_reward (negative) should fail
 *   4.  Invalid xp_reward (negative) should fail
 *   5.  Deadline in the past should fail
 *   6.  Deadline exactly now should fail (boundary)
 *   7.  Campaign not found → error, no task saved
 *   8.  Campaign not ACTIVE → error (DRAFT / ENDED / CANCELLED)
 *   9.  Task correctly linked to campaign (campaign_id stored)
 *   10. Default values: status=DRAFT, submission_type=FILE, points=0, xp=0
 *   11. Optional fields stored correctly (null when absent)
 *   12. Invalid submission_type → error
 *   13. max_capacity validation (zero, negative, non-integer)
 *   14. DB isolation — save() never called on any error
 *
 * Mocks:
 *   - TaskRepository   (jest.Mocked<T>)
 *   - CampaignLookup   (jest.Mocked<T>)
 */

import {
  TaskModel,
  TaskRecord,
  TaskRepository,
  CampaignLookup,
  CreateTaskInput,
  validateTaskInput,
} from "../models/task.model";
import { CampaignRecord } from "../models/campaign.model";

// ════════════════════════════════════════════════════════════════
// MOCK FACTORIES
// ════════════════════════════════════════════════════════════════

function mockTaskRepo(): jest.Mocked<TaskRepository> {
  return {
    save:     jest.fn(async (t: TaskRecord): Promise<TaskRecord> => t),
    findById: jest.fn(async (_id: string): Promise<TaskRecord | null> => null),
  };
}

function mockCampaignRepo(
  campaign: CampaignRecord | null = null
): jest.Mocked<CampaignLookup> {
  return {
    findById: jest.fn(async (_id: string): Promise<CampaignRecord | null> => campaign),
  };
}

// ════════════════════════════════════════════════════════════════
// FIXTURES
// ════════════════════════════════════════════════════════════════

const ADMIN_UUID    = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";
const CAMPAIGN_UUID = "c1c2c3c4-d5d6-7890-abcd-ef1234567890";

/** A fully populated ACTIVE campaign fixture. */
function activeCampaign(overrides: Partial<CampaignRecord> = {}): CampaignRecord {
  return {
    id:           CAMPAIGN_UUID,
    title:        "Spring 2026 Campaign",
    description:  null,
    brand_name:   "Grove Growth",
    status:       "ACTIVE",
    start_date:   "2026-01-01",
    end_date:     "2099-12-31",
    created_by:   ADMIN_UUID,
    bonus_points: 0,
    bonus_xp:     0,
    created_at:   "2026-01-01T00:00:00.000Z",
    updated_at:   "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

/** Returns an ISO timestamp well in the future. */
const FUTURE_DEADLINE = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

/** Returns an ISO timestamp well in the past. */
const PAST_DEADLINE = new Date(Date.now() - 1000).toISOString();

/** A minimal valid task input. */
const VALID_INPUT: CreateTaskInput = {
  campaign_id: CAMPAIGN_UUID,
  title:       "Post an Instagram Story",
  created_by:  ADMIN_UUID,
};

// ════════════════════════════════════════════════════════════════
// 1. STANDALONE VALIDATOR TESTS
// ════════════════════════════════════════════════════════════════

describe("validateTaskInput() — standalone", () => {

  test("valid minimal input → no errors", () => {
    expect(validateTaskInput(VALID_INPUT)).toHaveLength(0);
  });

  test("valid full input → no errors", () => {
    const errors = validateTaskInput({
      ...VALID_INPUT,
      description:     "Share our brand on Instagram",
      points_reward:   150,
      xp_reward:       300,
      submission_type: "FILE",
      max_capacity:    50,
      deadline:        FUTURE_DEADLINE,
    });
    expect(errors).toHaveLength(0);
  });

  // ── Required fields ───────────────────────────────────────────

  describe("Required field validation", () => {
    test("missing campaign_id → error on 'campaign_id'", () => {
      const errors = validateTaskInput({ ...VALID_INPUT, campaign_id: "" });
      expect(errors.some(e => e.field === "campaign_id")).toBe(true);
    });

    test("non-UUID campaign_id → error on 'campaign_id'", () => {
      const errors = validateTaskInput({ ...VALID_INPUT, campaign_id: "not-a-uuid" });
      expect(errors.some(e => e.field === "campaign_id")).toBe(true);
      expect(errors.find(e => e.field === "campaign_id")!.message).toContain("UUID");
    });

    test("missing title → error on 'title'", () => {
      const errors = validateTaskInput({ ...VALID_INPUT, title: "" });
      expect(errors.some(e => e.field === "title")).toBe(true);
    });

    test("whitespace-only title → error on 'title'", () => {
      const errors = validateTaskInput({ ...VALID_INPUT, title: "   " });
      expect(errors.some(e => e.field === "title")).toBe(true);
    });

    test("title > 255 chars → error on 'title'", () => {
      const errors = validateTaskInput({ ...VALID_INPUT, title: "T".repeat(256) });
      expect(errors.some(e => e.field === "title")).toBe(true);
    });

    test("missing created_by → error on 'created_by'", () => {
      const errors = validateTaskInput({ ...VALID_INPUT, created_by: "" });
      expect(errors.some(e => e.field === "created_by")).toBe(true);
    });

    test("non-UUID created_by → error on 'created_by'", () => {
      const errors = validateTaskInput({ ...VALID_INPUT, created_by: "admin" });
      expect(errors.some(e => e.field === "created_by")).toBe(true);
    });
  });

  // ── Points & XP ───────────────────────────────────────────────

  describe("Points and XP validation", () => {
    test("points_reward = 0 → valid (DB default)", () => {
      expect(validateTaskInput({ ...VALID_INPUT, points_reward: 0 })).toHaveLength(0);
    });

    test("points_reward > 0 → valid", () => {
      expect(validateTaskInput({ ...VALID_INPUT, points_reward: 100 })).toHaveLength(0);
    });

    test("points_reward = -1 → error", () => {
      const errors = validateTaskInput({ ...VALID_INPUT, points_reward: -1 });
      expect(errors.some(e => e.field === "points_reward")).toBe(true);
      expect(errors.find(e => e.field === "points_reward")!.message).toContain("non-negative");
    });

    test("points_reward = -100 → error", () => {
      const errors = validateTaskInput({ ...VALID_INPUT, points_reward: -100 });
      expect(errors.some(e => e.field === "points_reward")).toBe(true);
    });

    test("xp_reward = 0 → valid (DB default)", () => {
      expect(validateTaskInput({ ...VALID_INPUT, xp_reward: 0 })).toHaveLength(0);
    });

    test("xp_reward = -1 → error", () => {
      const errors = validateTaskInput({ ...VALID_INPUT, xp_reward: -1 });
      expect(errors.some(e => e.field === "xp_reward")).toBe(true);
    });
  });

  // ── Deadline ──────────────────────────────────────────────────

  describe("Deadline validation", () => {
    test("future deadline → valid", () => {
      expect(validateTaskInput({ ...VALID_INPUT, deadline: FUTURE_DEADLINE })).toHaveLength(0);
    });

    test("past deadline → error on 'deadline'", () => {
      const errors = validateTaskInput({ ...VALID_INPUT, deadline: PAST_DEADLINE });
      const err = errors.find(e => e.field === "deadline");
      expect(err).toBeDefined();
      expect(err!.message).toContain("future");
    });

    test("deadline exactly in the past (1 ms ago) → error", () => {
      const justPast = new Date(Date.now() - 1).toISOString();
      const errors = validateTaskInput({ ...VALID_INPUT, deadline: justPast });
      expect(errors.some(e => e.field === "deadline")).toBe(true);
    });

    test("non-ISO deadline string → error", () => {
      const errors = validateTaskInput({ ...VALID_INPUT, deadline: "next monday" });
      expect(errors.some(e => e.field === "deadline")).toBe(true);
      expect(errors.find(e => e.field === "deadline")!.message).toContain("ISO 8601");
    });

    test("no deadline provided → valid (deadline is optional)", () => {
      const { deadline: _, ...noDeadline } = { ...VALID_INPUT, deadline: undefined };
      expect(validateTaskInput(noDeadline)).toHaveLength(0);
    });
  });

  // ── Submission Type ───────────────────────────────────────────

  describe("Submission type validation", () => {
    test("FILE → valid", () => {
      expect(validateTaskInput({ ...VALID_INPUT, submission_type: "FILE" })).toHaveLength(0);
    });
    test("URL → valid", () => {
      expect(validateTaskInput({ ...VALID_INPUT, submission_type: "URL" })).toHaveLength(0);
    });
    test("FORM → valid", () => {
      expect(validateTaskInput({ ...VALID_INPUT, submission_type: "FORM" })).toHaveLength(0);
    });
    test("invalid type 'VIDEO' → error", () => {
      const errors = validateTaskInput({
        ...VALID_INPUT,
        submission_type: "VIDEO" as any,
      });
      expect(errors.some(e => e.field === "submission_type")).toBe(true);
    });
  });

  // ── Max Capacity ──────────────────────────────────────────────

  describe("Max capacity validation", () => {
    test("max_capacity = 1 → valid", () => {
      expect(validateTaskInput({ ...VALID_INPUT, max_capacity: 1 })).toHaveLength(0);
    });
    test("max_capacity = 100 → valid", () => {
      expect(validateTaskInput({ ...VALID_INPUT, max_capacity: 100 })).toHaveLength(0);
    });
    test("max_capacity = 0 → error (must be positive)", () => {
      const errors = validateTaskInput({ ...VALID_INPUT, max_capacity: 0 });
      expect(errors.some(e => e.field === "max_capacity")).toBe(true);
    });
    test("max_capacity = -5 → error", () => {
      const errors = validateTaskInput({ ...VALID_INPUT, max_capacity: -5 });
      expect(errors.some(e => e.field === "max_capacity")).toBe(true);
    });
    test("max_capacity = 1.5 (float) → error", () => {
      const errors = validateTaskInput({ ...VALID_INPUT, max_capacity: 1.5 });
      expect(errors.some(e => e.field === "max_capacity")).toBe(true);
    });
  });

  // ── Multiple errors ───────────────────────────────────────────

  test("multiple invalid fields → multiple errors returned", () => {
    const errors = validateTaskInput({
      campaign_id:   "",
      title:         "",
      created_by:    "",
      points_reward: -10,
      xp_reward:     -5,
      deadline:      PAST_DEADLINE,
    });
    expect(errors.length).toBeGreaterThanOrEqual(5);
  });
});

// ════════════════════════════════════════════════════════════════
// 2. TaskModel.createTask() — SUCCESS
// ════════════════════════════════════════════════════════════════

describe("TaskModel.createTask() — Valid task under ACTIVE campaign", () => {
  let taskRepo: jest.Mocked<TaskRepository>;
  let campaignRepo: jest.Mocked<CampaignLookup>;
  let model: TaskModel;

  beforeEach(() => {
    taskRepo     = mockTaskRepo();
    campaignRepo = mockCampaignRepo(activeCampaign());
    model        = new TaskModel(taskRepo, campaignRepo);
  });

  test("returns a task record (not errors)", async () => {
    const result = await model.createTask(VALID_INPUT);
    expect(result).toHaveProperty("task");
    expect(result).not.toHaveProperty("errors");
  });

  test("task.title is trimmed and stored correctly", async () => {
    const result = await model.createTask({ ...VALID_INPUT, title: "  My Task  " });
    expect((result as { task: TaskRecord }).task.title).toBe("My Task");
  });

  test("task is correctly linked to campaign (campaign_id matches)", async () => {
    const result = await model.createTask(VALID_INPUT);
    const { task } = result as { task: TaskRecord };
    expect(task.campaign_id).toBe(CAMPAIGN_UUID);
  });

  test("task.created_by is stored correctly", async () => {
    const result = await model.createTask(VALID_INPUT);
    expect((result as { task: TaskRecord }).task.created_by).toBe(ADMIN_UUID);
  });

  test("task has a non-empty id", async () => {
    const result = await model.createTask(VALID_INPUT);
    expect((result as { task: TaskRecord }).task.id).toBeTruthy();
  });

  test("task has valid created_at and updated_at ISO timestamps", async () => {
    const result = await model.createTask(VALID_INPUT);
    const { task } = result as { task: TaskRecord };
    expect(() => new Date(task.created_at)).not.toThrow();
    expect(new Date(task.created_at).toISOString()).toBe(task.created_at);
    expect(task.updated_at).toBe(task.created_at);
  });

  test("explicit fields stored correctly (points, xp, deadline, submission_type)", async () => {
    const result = await model.createTask({
      ...VALID_INPUT,
      points_reward:   200,
      xp_reward:       400,
      submission_type: "URL",
      max_capacity:    25,
      deadline:        FUTURE_DEADLINE,
      description:     "Post a reel",
    });
    const { task } = result as { task: TaskRecord };
    expect(task.points_reward).toBe(200);
    expect(task.xp_reward).toBe(400);
    expect(task.submission_type).toBe("URL");
    expect(task.max_capacity).toBe(25);
    expect(task.deadline).toBe(FUTURE_DEADLINE);
    expect(task.description).toBe("Post a reel");
  });

  test("taskRepo.save() called exactly once", async () => {
    await model.createTask(VALID_INPUT);
    expect(taskRepo.save).toHaveBeenCalledTimes(1);
  });

  test("taskRepo.save() called with the exact record returned", async () => {
    const result = await model.createTask(VALID_INPUT);
    const returned = (result as { task: TaskRecord }).task;
    expect(taskRepo.save.mock.calls[0][0]).toEqual(returned);
  });

  test("campaignRepo.findById() called once with the correct campaign_id", async () => {
    await model.createTask(VALID_INPUT);
    expect(campaignRepo.findById).toHaveBeenCalledTimes(1);
    expect(campaignRepo.findById).toHaveBeenCalledWith(CAMPAIGN_UUID);
  });
});

// ════════════════════════════════════════════════════════════════
// 3. DEFAULT VALUES
// ════════════════════════════════════════════════════════════════

describe("TaskModel.createTask() — Default values", () => {
  let model: TaskModel;

  beforeEach(() => {
    model = new TaskModel(mockTaskRepo(), mockCampaignRepo(activeCampaign()));
  });

  test("status defaults to 'DRAFT'", async () => {
    const result = await model.createTask(VALID_INPUT);
    expect((result as { task: TaskRecord }).task.status).toBe("DRAFT");
  });

  test("submission_type defaults to 'FILE'", async () => {
    const result = await model.createTask(VALID_INPUT);
    expect((result as { task: TaskRecord }).task.submission_type).toBe("FILE");
  });

  test("points_reward defaults to 0", async () => {
    const result = await model.createTask(VALID_INPUT);
    expect((result as { task: TaskRecord }).task.points_reward).toBe(0);
  });

  test("xp_reward defaults to 0", async () => {
    const result = await model.createTask(VALID_INPUT);
    expect((result as { task: TaskRecord }).task.xp_reward).toBe(0);
  });

  test("description defaults to null", async () => {
    const result = await model.createTask(VALID_INPUT);
    expect((result as { task: TaskRecord }).task.description).toBeNull();
  });

  test("max_capacity defaults to null (unlimited)", async () => {
    const result = await model.createTask(VALID_INPUT);
    expect((result as { task: TaskRecord }).task.max_capacity).toBeNull();
  });

  test("deadline defaults to null (no deadline)", async () => {
    const result = await model.createTask(VALID_INPUT);
    expect((result as { task: TaskRecord }).task.deadline).toBeNull();
  });

  test("explicit status=ACTIVE is preserved", async () => {
    const result = await model.createTask({ ...VALID_INPUT, status: "ACTIVE" });
    expect((result as { task: TaskRecord }).task.status).toBe("ACTIVE");
  });
});

// ════════════════════════════════════════════════════════════════
// 4. CAMPAIGN VALIDATION
// ════════════════════════════════════════════════════════════════

describe("TaskModel.createTask() — Campaign validation", () => {
  let taskRepo: jest.Mocked<TaskRepository>;

  beforeEach(() => { taskRepo = mockTaskRepo(); });

  test("campaign not found → error 'Campaign not found', no save()", async () => {
    const model = new TaskModel(taskRepo, mockCampaignRepo(null));
    const result = await model.createTask(VALID_INPUT);
    expect(result).toHaveProperty("errors");
    const { errors } = result as { errors: Array<{ field: string; message: string }> };
    expect(errors[0].message).toContain("Campaign not found");
    expect(taskRepo.save).not.toHaveBeenCalled();
  });

  test("campaign in DRAFT status → error, no save()", async () => {
    const model = new TaskModel(taskRepo, mockCampaignRepo(activeCampaign({ status: "DRAFT" })));
    const result = await model.createTask(VALID_INPUT);
    expect(result).toHaveProperty("errors");
    const { errors } = result as { errors: Array<{ field: string; message: string }> };
    expect(errors[0].message).toContain("DRAFT");
    expect(taskRepo.save).not.toHaveBeenCalled();
  });

  test("campaign ENDED → error, no save()", async () => {
    const model = new TaskModel(taskRepo, mockCampaignRepo(activeCampaign({ status: "ENDED" })));
    const result = await model.createTask(VALID_INPUT);
    const { errors } = result as { errors: Array<{ field: string; message: string }> };
    expect(errors[0].message).toContain("ENDED");
    expect(taskRepo.save).not.toHaveBeenCalled();
  });

  test("campaign CANCELLED → error, no save()", async () => {
    const model = new TaskModel(taskRepo, mockCampaignRepo(activeCampaign({ status: "CANCELLED" })));
    const result = await model.createTask(VALID_INPUT);
    const { errors } = result as { errors: Array<{ field: string; message: string }> };
    expect(errors[0].message).toContain("CANCELLED");
    expect(taskRepo.save).not.toHaveBeenCalled();
  });

  test("ACTIVE campaign → success", async () => {
    const model = new TaskModel(taskRepo, mockCampaignRepo(activeCampaign({ status: "ACTIVE" })));
    const result = await model.createTask(VALID_INPUT);
    expect(result).toHaveProperty("task");
    expect(taskRepo.save).toHaveBeenCalledTimes(1);
  });

  test("campaignRepo.findById never called if field validation fails first", async () => {
    const campaignRepo = mockCampaignRepo(activeCampaign());
    const model = new TaskModel(taskRepo, campaignRepo);
    // title is missing — field validation fails before DB call
    await model.createTask({ ...VALID_INPUT, title: "" });
    expect(campaignRepo.findById).not.toHaveBeenCalled();
    expect(taskRepo.save).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 5. POINTS / XP FAILURE — DB isolation
// ════════════════════════════════════════════════════════════════

describe("TaskModel.createTask() — Points/XP validation, no DB call", () => {
  let taskRepo: jest.Mocked<TaskRepository>;
  let campaignRepo: jest.Mocked<CampaignLookup>;

  beforeEach(() => {
    taskRepo     = mockTaskRepo();
    campaignRepo = mockCampaignRepo(activeCampaign());
  });

  test("negative points_reward → errors returned, taskRepo.save NOT called", async () => {
    const model = new TaskModel(taskRepo, campaignRepo);
    const result = await model.createTask({ ...VALID_INPUT, points_reward: -50 });
    expect(result).toHaveProperty("errors");
    expect(taskRepo.save).not.toHaveBeenCalled();
  });

  test("negative xp_reward → errors returned, taskRepo.save NOT called", async () => {
    const model = new TaskModel(taskRepo, campaignRepo);
    const result = await model.createTask({ ...VALID_INPUT, xp_reward: -1 });
    expect(result).toHaveProperty("errors");
    expect(taskRepo.save).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 6. DEADLINE FAILURE — DB isolation
// ════════════════════════════════════════════════════════════════

describe("TaskModel.createTask() — Deadline validation, no DB call", () => {
  let taskRepo: jest.Mocked<TaskRepository>;
  let campaignRepo: jest.Mocked<CampaignLookup>;

  beforeEach(() => {
    taskRepo     = mockTaskRepo();
    campaignRepo = mockCampaignRepo(activeCampaign());
  });

  test("past deadline → errors, taskRepo.save NOT called", async () => {
    const model = new TaskModel(taskRepo, campaignRepo);
    const result = await model.createTask({ ...VALID_INPUT, deadline: PAST_DEADLINE });
    expect(result).toHaveProperty("errors");
    expect(taskRepo.save).not.toHaveBeenCalled();
  });

  test("invalid deadline string → errors, taskRepo.save NOT called", async () => {
    const model = new TaskModel(taskRepo, campaignRepo);
    const result = await model.createTask({ ...VALID_INPUT, deadline: "yesterday" });
    expect(result).toHaveProperty("errors");
    expect(taskRepo.save).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 7. ERROR SHAPE VALIDATION
// ════════════════════════════════════════════════════════════════

describe("TaskModel.createTask() — Error shape", () => {
  test("errors array items have 'field' and 'message' string properties", async () => {
    const model = new TaskModel(mockTaskRepo(), mockCampaignRepo(null));
    const result = await model.createTask(VALID_INPUT);
    const { errors } = result as { errors: Array<{ field: string; message: string }> };
    expect(errors[0]).toHaveProperty("field");
    expect(errors[0]).toHaveProperty("message");
    expect(typeof errors[0].field).toBe("string");
    expect(typeof errors[0].message).toBe("string");
  });
});
