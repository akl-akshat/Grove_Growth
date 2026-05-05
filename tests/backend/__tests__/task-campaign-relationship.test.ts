/**
 * backend/__tests__/task-campaign-relationship.test.ts
 *
 * ══════════════════════════════════════════════════════════════════
 * UNIT TESTS — Task ↔ Campaign Relationship
 * ══════════════════════════════════════════════════════════════════
 *
 * DB fact (001_schema.sql line 114):
 *   campaign_id UUID NOT NULL REFERENCES campaign(id) ON DELETE CASCADE
 *
 * What this file tests:
 *   1.  Task must belong to a valid (existing) campaign
 *   2.  Invalid campaign_id UUID format → rejected before any DB call
 *   3.  Non-existent campaign_id → rejected after lookup
 *   4.  task.campaign_id always equals the parent campaign.id
 *   5.  Multiple tasks can share the same campaign_id (1-to-many)
 *   6.  campaign_id cannot be null / empty
 *   7.  campaign_id cannot reference a non-ACTIVE campaign (DRAFT/ENDED/CANCELLED)
 *   8.  Cascade delete: deleting a campaign removes all its tasks from the store
 *   9.  After cascade delete: tasks are not findable by their IDs
 *   10. After cascade delete: other campaigns' tasks are unaffected
 *   11. Querying tasks by campaign returns only tasks for that campaign
 *
 * Mocks:
 *   - InMemoryCampaignStore  (simulates campaign table + cascade)
 *   - InMemoryTaskStore      (simulates task table with FK enforcement)
 *   - TaskModel / CampaignModel wired to these stores
 */

import { TaskModel, TaskRecord, TaskRepository, CampaignLookup } from "../models/task.model";
import { CampaignModel, CampaignRecord, CampaignRepository } from "../models/campaign.model";

// ════════════════════════════════════════════════════════════════
// IN-MEMORY STORES (simulate FK + CASCADE at application layer)
// ════════════════════════════════════════════════════════════════

/**
 * Simulates the `campaign` table.
 * deleteCampaign() enforces ON DELETE CASCADE by removing tasks too.
 */
class InMemoryCampaignStore implements CampaignRepository, CampaignLookup {
  private campaigns = new Map<string, CampaignRecord>();
  private taskStore: InMemoryTaskStore | null = null;

  /** Wire the companion task store so cascade delete works. */
  linkTaskStore(ts: InMemoryTaskStore) { this.taskStore = ts; }

  async save(c: CampaignRecord): Promise<CampaignRecord> {
    this.campaigns.set(c.id, c);
    return c;
  }

  async findById(id: string): Promise<CampaignRecord | null> {
    return this.campaigns.get(id) ?? null;
  }

  async findByTitle(title: string): Promise<CampaignRecord | null> {
    return [...this.campaigns.values()].find(c => c.title === title) ?? null;
  }

  /** ON DELETE CASCADE: removes the campaign and all its tasks. */
  deleteCampaign(id: string): void {
    if (!this.campaigns.has(id)) throw new Error(`Campaign ${id} not found`);
    this.campaigns.delete(id);
    this.taskStore?.cascadeDeleteByCampaign(id); // mirrors FK CASCADE
  }

  allCampaigns(): CampaignRecord[] {
    return [...this.campaigns.values()];
  }
}

/**
 * Simulates the `task` table.
 * Enforces NOT NULL campaign_id FK at insertion time.
 */
class InMemoryTaskStore implements TaskRepository {
  private tasks = new Map<string, TaskRecord>();

  async save(t: TaskRecord): Promise<TaskRecord> {
    if (!t.campaign_id) throw new Error("NOT NULL violation: campaign_id is required");
    this.tasks.set(t.id, t);
    return t;
  }

  async findById(id: string): Promise<TaskRecord | null> {
    return this.tasks.get(id) ?? null;
  }

  /** Called by InMemoryCampaignStore.deleteCampaign() to mirror CASCADE. */
  cascadeDeleteByCampaign(campaignId: string): void {
    for (const [id, task] of this.tasks) {
      if (task.campaign_id === campaignId) this.tasks.delete(id);
    }
  }

  findByCampaign(campaignId: string): TaskRecord[] {
    return [...this.tasks.values()].filter(t => t.campaign_id === campaignId);
  }

  allTasks(): TaskRecord[] {
    return [...this.tasks.values()];
  }
}

// ════════════════════════════════════════════════════════════════
// FIXTURES
// ════════════════════════════════════════════════════════════════

const ADMIN_UUID = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";
const FUTURE     = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

function buildStores() {
  const campaignStore = new InMemoryCampaignStore();
  const taskStore     = new InMemoryTaskStore();
  campaignStore.linkTaskStore(taskStore);
  const taskModel = new TaskModel(taskStore, campaignStore);
  return { campaignStore, taskStore, taskModel };
}

/** Helper: create + activate a campaign with a real UUID id, return its ID. */
async function createActiveCampaign(
  campaignStore: InMemoryCampaignStore,
  title = "Test Campaign"
): Promise<string> {
  const id = `c${Math.random().toString(36).slice(2,10)}-${Math.random().toString(36).slice(2,6)}-4${Math.random().toString(36).slice(2,5)}-a${Math.random().toString(36).slice(2,5)}-${Math.random().toString(36).slice(2,14)}`;
  // Use a well-formed UUID v4 pattern
  const campaignId = "c1c2c3c4-d5d6-4890-abcd-ef" + String(Math.floor(Math.random() * 1e10)).padStart(10, "0");
  const now = new Date().toISOString();
  const campaign: CampaignRecord = {
    id:           campaignId,
    title,
    description:  null,
    brand_name:   null,
    status:       "ACTIVE",
    start_date:   "2026-01-01",
    end_date:     "2099-12-31",
    created_by:   ADMIN_UUID,
    bonus_points: 0,
    bonus_xp:     0,
    created_at:   now,
    updated_at:   now,
  };
  await campaignStore.save(campaign);
  return campaignId;
}

/** Helper: create a task under a campaign. */
async function createTask(taskModel: TaskModel, campaignId: string, title = "My Task") {
  return taskModel.createTask({ campaign_id: campaignId, title, created_by: ADMIN_UUID });
}

// ════════════════════════════════════════════════════════════════
// 1. FOREIGN KEY ENFORCEMENT (task must belong to valid campaign)
// ════════════════════════════════════════════════════════════════

describe("Task ↔ Campaign: FK enforcement", () => {
  test("task created with valid campaign_id is linked correctly", async () => {
    const { campaignStore, taskModel } = buildStores();
    const campaignId = await createActiveCampaign(campaignStore);

    const result = await createTask(taskModel, campaignId);
    const { task } = result as { task: TaskRecord };
    expect(task.campaign_id).toBe(campaignId);
  });

  test("task.campaign_id matches the parent campaign.id exactly", async () => {
    const { campaignStore, taskModel } = buildStores();
    const campaignId = await createActiveCampaign(campaignStore);

    const result = await createTask(taskModel, campaignId);
    const { task } = result as { task: TaskRecord };
    const campaign = await campaignStore.findById(campaignId);
    expect(task.campaign_id).toBe(campaign!.id);
  });

  test("invalid UUID campaign_id → validation error, no DB lookup", async () => {
    const { campaignStore, taskModel } = buildStores();
    const lookupSpy = jest.spyOn(campaignStore, "findById");

    const result = await taskModel.createTask({
      campaign_id: "not-a-uuid",
      title:       "Bad Task",
      created_by:  ADMIN_UUID,
    });
    expect(result).toHaveProperty("errors");
    const { errors } = result as { errors: Array<{ field: string; message: string }> };
    expect(errors.some(e => e.field === "campaign_id")).toBe(true);
    expect(lookupSpy).not.toHaveBeenCalled(); // FK check skipped — validation failed first
  });

  test("empty campaign_id → validation error, no DB lookup", async () => {
    const { campaignStore, taskModel } = buildStores();
    const lookupSpy = jest.spyOn(campaignStore, "findById");

    const result = await taskModel.createTask({
      campaign_id: "",
      title:       "Bad Task",
      created_by:  ADMIN_UUID,
    });
    expect(result).toHaveProperty("errors");
    expect(lookupSpy).not.toHaveBeenCalled();
  });

  test("valid UUID but campaign does not exist → 'Campaign not found'", async () => {
    const { taskStore, taskModel } = buildStores();
    const ghostId = "deadbeef-dead-beef-dead-beefdeadbeef";

    const result = await taskModel.createTask({
      campaign_id: ghostId,
      title:       "Ghost Task",
      created_by:  ADMIN_UUID,
    });

    expect(result).toHaveProperty("errors");
    const { errors } = result as { errors: Array<{ field: string; message: string }> };
    expect(errors[0].message).toContain("Campaign not found");
    expect(taskStore.allTasks()).toHaveLength(0); // nothing stored
  });

  test("task cannot be saved with null campaign_id (store-level NOT NULL)", async () => {
    const taskStore = new InMemoryTaskStore();
    const badRecord: TaskRecord = {
      id: "t-bad", campaign_id: "", title: "Bad",
      description: null, points_reward: 0, xp_reward: 0,
      submission_type: "FILE", max_capacity: null, deadline: null,
      status: "DRAFT", created_by: ADMIN_UUID,
      created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    };
    await expect(taskStore.save(badRecord)).rejects.toThrow("NOT NULL violation");
  });
});

// ════════════════════════════════════════════════════════════════
// 2. INVALID CAMPAIGN STATUS (DRAFT / ENDED / CANCELLED)
// ════════════════════════════════════════════════════════════════

describe("Task ↔ Campaign: campaign must be ACTIVE", () => {
  const STATUSES = ["DRAFT", "ENDED", "CANCELLED"] as const;

  STATUSES.forEach(status => {
    test(`campaign in '${status}' → task creation fails, nothing saved`, async () => {
      const { campaignStore, taskStore, taskModel } = buildStores();

      // Build a campaign record with the target status directly
      const campaignId = await createActiveCampaign(campaignStore, `${status} Campaign`);
      // Override status in store
      const existing = await campaignStore.findById(campaignId) as CampaignRecord;
      await campaignStore.save({ ...existing, status });

      const result = await taskModel.createTask({
        campaign_id: campaignId, title: "Task", created_by: ADMIN_UUID,
      });

      expect(result).toHaveProperty("errors");
      const { errors } = result as { errors: Array<{ field: string; message: string }> };
      expect(errors[0].message).toContain(status);
      expect(taskStore.allTasks()).toHaveLength(0);
    });
  });
});

// ════════════════════════════════════════════════════════════════
// 3. ONE-TO-MANY: multiple tasks per campaign
// ════════════════════════════════════════════════════════════════

describe("Task ↔ Campaign: one-to-many relationship", () => {
  test("multiple tasks can reference the same campaign_id", async () => {
    const { campaignStore, taskStore, taskModel } = buildStores();
    const campaignId = await createActiveCampaign(campaignStore);

    await createTask(taskModel, campaignId, "Task A");
    await createTask(taskModel, campaignId, "Task B");
    await createTask(taskModel, campaignId, "Task C");

    const tasks = taskStore.findByCampaign(campaignId);
    expect(tasks).toHaveLength(3);
    tasks.forEach(t => expect(t.campaign_id).toBe(campaignId));
  });

  test("tasks under different campaigns have different campaign_ids", async () => {
    const { campaignStore, taskStore, taskModel } = buildStores();
    const idA = await createActiveCampaign(campaignStore, "Campaign A");
    const idB = await createActiveCampaign(campaignStore, "Campaign B");

    await createTask(taskModel, idA, "Task for A");
    await createTask(taskModel, idB, "Task for B");

    expect(taskStore.findByCampaign(idA)).toHaveLength(1);
    expect(taskStore.findByCampaign(idB)).toHaveLength(1);
    expect(taskStore.findByCampaign(idA)[0].campaign_id).toBe(idA);
    expect(taskStore.findByCampaign(idB)[0].campaign_id).toBe(idB);
  });

  test("querying tasks by campaign returns ONLY that campaign's tasks", async () => {
    const { campaignStore, taskStore, taskModel } = buildStores();
    const idA = await createActiveCampaign(campaignStore, "Campaign A");
    const idB = await createActiveCampaign(campaignStore, "Campaign B");

    await createTask(taskModel, idA, "A-Task-1");
    await createTask(taskModel, idA, "A-Task-2");
    await createTask(taskModel, idB, "B-Task-1");

    const tasksForA = taskStore.findByCampaign(idA);
    expect(tasksForA).toHaveLength(2);
    expect(tasksForA.every(t => t.campaign_id === idA)).toBe(true);
  });
});

// ════════════════════════════════════════════════════════════════
// 4. CASCADE DELETE (ON DELETE CASCADE)
// ════════════════════════════════════════════════════════════════

describe("Task ↔ Campaign: ON DELETE CASCADE", () => {
  test("deleting a campaign removes all its tasks", async () => {
    const { campaignStore, taskStore, taskModel } = buildStores();
    const campaignId = await createActiveCampaign(campaignStore);

    const r1 = await createTask(taskModel, campaignId, "Task 1");
    const r2 = await createTask(taskModel, campaignId, "Task 2");
    expect(taskStore.allTasks()).toHaveLength(2);

    campaignStore.deleteCampaign(campaignId); // triggers CASCADE

    expect(taskStore.allTasks()).toHaveLength(0);
    const t1Id = (r1 as { task: TaskRecord }).task.id;
    const t2Id = (r2 as { task: TaskRecord }).task.id;
    expect(await taskStore.findById(t1Id)).toBeNull();
    expect(await taskStore.findById(t2Id)).toBeNull();
  });

  test("deleted campaign is no longer findable", async () => {
    const { campaignStore } = buildStores();
    const campaignId = await createActiveCampaign(campaignStore);
    campaignStore.deleteCampaign(campaignId);
    expect(await campaignStore.findById(campaignId)).toBeNull();
  });

  test("cascade delete does NOT affect tasks of other campaigns", async () => {
    const { campaignStore, taskStore, taskModel } = buildStores();
    const idA = await createActiveCampaign(campaignStore, "Campaign A");
    const idB = await createActiveCampaign(campaignStore, "Campaign B");

    await createTask(taskModel, idA, "A-Task");
    const bResult = await createTask(taskModel, idB, "B-Task");
    const bTaskId = (bResult as { task: TaskRecord }).task.id;

    campaignStore.deleteCampaign(idA);

    expect(taskStore.findByCampaign(idB)).toHaveLength(1);
    expect(await taskStore.findById(bTaskId)).not.toBeNull();
    expect(taskStore.findByCampaign(idA)).toHaveLength(0);
  });

  test("cascade deletes ALL tasks (not just the first)", async () => {
    const { campaignStore, taskStore, taskModel } = buildStores();
    const campaignId = await createActiveCampaign(campaignStore);

    for (let i = 1; i <= 5; i++) {
      await createTask(taskModel, campaignId, `Task ${i}`);
    }
    expect(taskStore.allTasks()).toHaveLength(5);

    campaignStore.deleteCampaign(campaignId);
    expect(taskStore.allTasks()).toHaveLength(0);
  });

  test("deleting non-existent campaign throws an error", () => {
    const { campaignStore } = buildStores();
    expect(() =>
      campaignStore.deleteCampaign("deadbeef-dead-beef-dead-beefdeadbeef")
    ).toThrow("not found");
  });

  test("new task cannot be created for a deleted campaign", async () => {
    const { campaignStore, taskModel } = buildStores();
    const campaignId = await createActiveCampaign(campaignStore);
    campaignStore.deleteCampaign(campaignId);

    const result = await taskModel.createTask({
      campaign_id: campaignId,
      title:       "Post-delete Task",
      created_by:  ADMIN_UUID,
    });
    expect(result).toHaveProperty("errors");
    const { errors } = result as { errors: Array<{ field: string; message: string }> };
    expect(errors[0].message).toContain("Campaign not found");
  });
});

// ════════════════════════════════════════════════════════════════
// 5. DATA INTEGRITY AFTER CREATION
// ════════════════════════════════════════════════════════════════

describe("Task ↔ Campaign: data integrity", () => {
  test("task is findable by its ID after creation", async () => {
    const { campaignStore, taskStore, taskModel } = buildStores();
    const campaignId = await createActiveCampaign(campaignStore);

    const result = await createTask(taskModel, campaignId, "Findable Task");
    const { task } = result as { task: TaskRecord };

    const found = await taskStore.findById(task.id);
    expect(found).not.toBeNull();
    expect(found!.id).toBe(task.id);
    expect(found!.campaign_id).toBe(campaignId);
  });

  test("task record stores the exact campaign.id value — no truncation", async () => {
    const { campaignStore, taskStore, taskModel } = buildStores();
    const campaignId = await createActiveCampaign(campaignStore);

    const result = await createTask(taskModel, campaignId);
    const { task } = result as { task: TaskRecord };

    const stored = await taskStore.findById(task.id);
    expect(stored!.campaign_id).toBe(campaignId);
    expect(stored!.campaign_id.length).toBe(campaignId.length);
  });

  test("two tasks for the same campaign both store the same campaign_id", async () => {
    const { campaignStore, taskStore, taskModel } = buildStores();
    const campaignId = await createActiveCampaign(campaignStore);

    const r1 = await createTask(taskModel, campaignId, "Task 1");
    const r2 = await createTask(taskModel, campaignId, "Task 2");
    const t1 = (r1 as { task: TaskRecord }).task;
    const t2 = (r2 as { task: TaskRecord }).task;

    expect(t1.campaign_id).toBe(t2.campaign_id);
    expect(t1.id).not.toBe(t2.id);
  });
});
