/**
 * backend/__tests__/enrollment.service.test.ts
 *
 * ══════════════════════════════════════════════════════════════════
 * UNIT TESTS — EnrollmentService
 * ══════════════════════════════════════════════════════════════════
 *
 * Business rules under test (from enroll-in-task/index.ts):
 *   1.  Successful enrollment (happy path)
 *   2.  Missing user_id / task_id
 *   3.  User not found
 *   4.  Deactivated user cannot enroll
 *   5.  Unverified (PENDING / REJECTED) user cannot enroll
 *   6.  Task not found
 *   7.  Task not ACTIVE (DRAFT / CLOSED)
 *   8.  Deadline already passed
 *   9.  Deadline = exact moment in the past (boundary)
 *   10. Campaign ENDED → blocked
 *   11. Campaign end_date passed → blocked
 *   12. Capacity full → blocked
 *   13. Capacity = 1, 1 existing → full
 *   14. Duplicate enrollment (ENROLLED) → blocked
 *   15. Duplicate enrollment (COMPLETED) → distinct message
 *   16. Unlimited capacity (null) → always allowed
 *   17. Correct status returned on success
 *   18. Correct user_id / task_id stored
 *   19. enrollments.save() NOT called on any failure
 *   20. Campaign check skipped when campaign_id is null
 */

import {
  EnrollmentService,
  EnrollmentRecord,
  EnrollmentRepository,
  UserLookup,
  TaskLookup,
  CampaignLookup,
  UserRecord,
  TaskRecord,
  CampaignRecord,
} from "../services/enrollment.service";

// ════════════════════════════════════════════════════════════════
// MOCK FACTORIES
// ════════════════════════════════════════════════════════════════

function mockUsers(user: UserRecord | null = null): jest.Mocked<UserLookup> {
  return { findById: jest.fn(async (_id: string) => user) };
}

function mockTasks(task: TaskRecord | null = null): jest.Mocked<TaskLookup> {
  return { findById: jest.fn(async (_id: string) => task) };
}

function mockCampaigns(campaign: CampaignRecord | null = null): jest.Mocked<CampaignLookup> {
  return { findById: jest.fn(async (_id: string) => campaign) };
}

let _eId = 0;
function mockEnrollments(opts: {
  existing?: EnrollmentRecord | null;
  count?: number;
} = {}): jest.Mocked<EnrollmentRepository> {
  return {
    findByUserAndTask: jest.fn(async (_u: string, _t: string) => opts.existing ?? null),
    countByTask:       jest.fn(async (_t: string)             => opts.count    ?? 0),
    save:              jest.fn(async (r) => ({
      id:          `enr-${++_eId}`,
      enrolled_at: new Date().toISOString(),
      ...r,
    } as EnrollmentRecord)),
  };
}

// ════════════════════════════════════════════════════════════════
// FIXTURES
// ════════════════════════════════════════════════════════════════

const USER_ID = "u1b2c3d4-e5f6-7890-abcd-ef1234567890";
const TASK_ID = "t1b2c3d4-e5f6-7890-abcd-ef1234567890";
const CAM_ID  = "c1b2c3d4-e5f6-7890-abcd-ef1234567890";

const FUTURE = new Date(Date.now() + 30 * 86_400_000).toISOString();
const PAST   = new Date(Date.now() - 1_000).toISOString();

function verifiedUser(o: Partial<UserRecord> = {}): UserRecord {
  return { id: USER_ID, verification_status: "VERIFIED", is_active: true, ...o };
}

function activeTask(o: Partial<TaskRecord> = {}): TaskRecord {
  return { id: TASK_ID, status: "ACTIVE", deadline: null, max_capacity: null, campaign_id: null, ...o };
}

function activeCampaign(o: Partial<CampaignRecord> = {}): CampaignRecord {
  return { id: CAM_ID, status: "ACTIVE", end_date: "2099-12-31", ...o };
}

function existingEnrollment(status: "ENROLLED" | "COMPLETED" = "ENROLLED"): EnrollmentRecord {
  return { id: "enr-old", user_id: USER_ID, task_id: TASK_ID, status, enrolled_at: new Date().toISOString() };
}

// Shortcut builder — uses 'in' so null is preserved (null ≠ undefined)
function svc(opts: {
  user?:     UserRecord | null;
  task?:     TaskRecord | null;
  campaign?: CampaignRecord | null;
  existing?: EnrollmentRecord | null;
  count?:    number;
}) {
  return new EnrollmentService(
    mockUsers    ("user"     in opts ? opts.user     : verifiedUser()),
    mockTasks    ("task"     in opts ? opts.task     : activeTask()),
    mockCampaigns("campaign" in opts ? opts.campaign : null),
    mockEnrollments({ existing: opts.existing, count: opts.count }),
  );
}

// ════════════════════════════════════════════════════════════════
// 1. HAPPY PATH
// ════════════════════════════════════════════════════════════════

describe("EnrollmentService.enroll() — Successful enrollment", () => {
  test("returns enrollment record (not error)", async () => {
    const result = await svc({}).enroll(USER_ID, TASK_ID);
    expect(result).toHaveProperty("enrollment");
    expect(result).not.toHaveProperty("error");
  });

  test("enrollment.status = 'ENROLLED'", async () => {
    const { enrollment } = (await svc({}).enroll(USER_ID, TASK_ID)) as { enrollment: EnrollmentRecord };
    expect(enrollment.status).toBe("ENROLLED");
  });

  test("enrollment.user_id matches provided user", async () => {
    const { enrollment } = (await svc({}).enroll(USER_ID, TASK_ID)) as { enrollment: EnrollmentRecord };
    expect(enrollment.user_id).toBe(USER_ID);
  });

  test("enrollment.task_id matches provided task", async () => {
    const { enrollment } = (await svc({}).enroll(USER_ID, TASK_ID)) as { enrollment: EnrollmentRecord };
    expect(enrollment.task_id).toBe(TASK_ID);
  });

  test("enrollment has a non-empty id", async () => {
    const { enrollment } = (await svc({}).enroll(USER_ID, TASK_ID)) as { enrollment: EnrollmentRecord };
    expect(enrollment.id).toBeTruthy();
  });

  test("enrollment has enrolled_at timestamp", async () => {
    const { enrollment } = (await svc({}).enroll(USER_ID, TASK_ID)) as { enrollment: EnrollmentRecord };
    expect(new Date(enrollment.enrolled_at).toISOString()).toBe(enrollment.enrolled_at);
  });

  test("task with future deadline → success", async () => {
    const result = await svc({ task: activeTask({ deadline: FUTURE }) }).enroll(USER_ID, TASK_ID);
    expect(result).toHaveProperty("enrollment");
  });

  test("task with null max_capacity (unlimited) → success", async () => {
    const result = await svc({ task: activeTask({ max_capacity: null }) }).enroll(USER_ID, TASK_ID);
    expect(result).toHaveProperty("enrollment");
  });
});

// ════════════════════════════════════════════════════════════════
// 2. INPUT VALIDATION
// ════════════════════════════════════════════════════════════════

describe("EnrollmentService.enroll() — Input validation", () => {
  test("empty user_id → MISSING_USER, no DB calls", async () => {
    const users = mockUsers(verifiedUser());
    const service = new EnrollmentService(users, mockTasks(activeTask()), mockCampaigns(), mockEnrollments());
    const result = await service.enroll("", TASK_ID);
    expect((result as any).error.code).toBe("MISSING_USER");
    expect(users.findById).not.toHaveBeenCalled();
  });

  test("empty task_id → MISSING_TASK", async () => {
    const result = await svc({}).enroll(USER_ID, "");
    expect((result as any).error.code).toBe("MISSING_TASK");
  });

  test("whitespace-only user_id → MISSING_USER", async () => {
    const result = await svc({}).enroll("   ", TASK_ID);
    expect((result as any).error.code).toBe("MISSING_USER");
  });
});

// ════════════════════════════════════════════════════════════════
// 3. USER CHECKS
// ════════════════════════════════════════════════════════════════

describe("EnrollmentService.enroll() — User checks", () => {
  test("user not found → USER_NOT_FOUND", async () => {
    const result = await svc({ user: null }).enroll(USER_ID, TASK_ID);
    expect((result as any).error.code).toBe("USER_NOT_FOUND");
  });

  test("is_active = false → DEACTIVATED", async () => {
    const result = await svc({ user: verifiedUser({ is_active: false }) }).enroll(USER_ID, TASK_ID);
    expect((result as any).error.code).toBe("DEACTIVATED");
    expect((result as any).error.message).toContain("deactivated");
  });

  test("verification_status = PENDING → NOT_VERIFIED", async () => {
    const result = await svc({ user: verifiedUser({ verification_status: "PENDING" }) }).enroll(USER_ID, TASK_ID);
    expect((result as any).error.code).toBe("NOT_VERIFIED");
    expect((result as any).error.message).toContain("verified");
  });

  test("verification_status = REJECTED → NOT_VERIFIED", async () => {
    const result = await svc({ user: verifiedUser({ verification_status: "REJECTED" }) }).enroll(USER_ID, TASK_ID);
    expect((result as any).error.code).toBe("NOT_VERIFIED");
  });

  test("unverified user → tasks.findById NOT called", async () => {
    const tasks = mockTasks(activeTask());
    const service = new EnrollmentService(
      mockUsers(verifiedUser({ verification_status: "PENDING" })),
      tasks, mockCampaigns(), mockEnrollments(),
    );
    await service.enroll(USER_ID, TASK_ID);
    expect(tasks.findById).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 4. TASK CHECKS
// ════════════════════════════════════════════════════════════════

describe("EnrollmentService.enroll() — Task checks", () => {
  test("task not found → TASK_NOT_FOUND", async () => {
    const result = await svc({ task: null }).enroll(USER_ID, TASK_ID);
    expect((result as any).error.code).toBe("TASK_NOT_FOUND");
  });

  test("task status = DRAFT → TASK_INACTIVE", async () => {
    const result = await svc({ task: activeTask({ status: "DRAFT" }) }).enroll(USER_ID, TASK_ID);
    expect((result as any).error.code).toBe("TASK_INACTIVE");
    expect((result as any).error.message).toContain("not active");
  });

  test("task status = CLOSED → TASK_INACTIVE", async () => {
    const result = await svc({ task: activeTask({ status: "CLOSED" }) }).enroll(USER_ID, TASK_ID);
    expect((result as any).error.code).toBe("TASK_INACTIVE");
  });

  test("deadline already passed → DEADLINE_PASSED", async () => {
    const result = await svc({ task: activeTask({ deadline: PAST }) }).enroll(USER_ID, TASK_ID);
    expect((result as any).error.code).toBe("DEADLINE_PASSED");
    expect((result as any).error.message).toContain("deadline");
  });

  test("deadline 1 ms in the past → DEADLINE_PASSED (boundary)", async () => {
    const justPast = new Date(Date.now() - 1).toISOString();
    const result = await svc({ task: activeTask({ deadline: justPast }) }).enroll(USER_ID, TASK_ID);
    expect((result as any).error.code).toBe("DEADLINE_PASSED");
  });

  test("deadline 1 s in the future → success", async () => {
    const justFuture = new Date(Date.now() + 1_000).toISOString();
    const result = await svc({ task: activeTask({ deadline: justFuture }) }).enroll(USER_ID, TASK_ID);
    expect(result).toHaveProperty("enrollment");
  });

  test("task deadline passed → enrollments.save() NOT called", async () => {
    const enrollments = mockEnrollments();
    const service = new EnrollmentService(mockUsers(verifiedUser()), mockTasks(activeTask({ deadline: PAST })), mockCampaigns(), enrollments);
    await service.enroll(USER_ID, TASK_ID);
    expect(enrollments.save).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 5. CAMPAIGN CHECKS
// ════════════════════════════════════════════════════════════════

describe("EnrollmentService.enroll() — Campaign checks", () => {
  test("campaign ENDED → CAMPAIGN_ENDED", async () => {
    const result = await svc({
      task:     activeTask({ campaign_id: CAM_ID }),
      campaign: activeCampaign({ status: "ENDED" }),
    }).enroll(USER_ID, TASK_ID);
    expect((result as any).error.code).toBe("CAMPAIGN_ENDED");
    expect((result as any).error.message).toContain("ended");
  });

  test("campaign end_date in past → CAMPAIGN_EXPIRED", async () => {
    const result = await svc({
      task:     activeTask({ campaign_id: CAM_ID }),
      campaign: activeCampaign({ end_date: "2000-01-01" }),
    }).enroll(USER_ID, TASK_ID);
    expect((result as any).error.code).toBe("CAMPAIGN_EXPIRED");
    expect((result as any).error.message).toContain("deadline");
  });

  test("campaign null (no campaign_id on task) → campaign check skipped", async () => {
    // campaign repo should never be called
    const campaigns = mockCampaigns(null);
    const service = new EnrollmentService(mockUsers(verifiedUser()), mockTasks(activeTask({ campaign_id: null })), campaigns, mockEnrollments());
    const result = await service.enroll(USER_ID, TASK_ID);
    expect(result).toHaveProperty("enrollment");
    expect(campaigns.findById).not.toHaveBeenCalled();
  });

  test("campaign not found in DB → enrollment still succeeds (permissive)", async () => {
    // If campaign row is missing we allow enrollment (matches edge function behaviour)
    const result = await svc({
      task:     activeTask({ campaign_id: CAM_ID }),
      campaign: null,
    }).enroll(USER_ID, TASK_ID);
    expect(result).toHaveProperty("enrollment");
  });

  test("ACTIVE campaign within end_date → success", async () => {
    const result = await svc({
      task:     activeTask({ campaign_id: CAM_ID }),
      campaign: activeCampaign(),
    }).enroll(USER_ID, TASK_ID);
    expect(result).toHaveProperty("enrollment");
  });
});

// ════════════════════════════════════════════════════════════════
// 6. CAPACITY CHECKS
// ════════════════════════════════════════════════════════════════

describe("EnrollmentService.enroll() — Capacity checks", () => {
  test("max_capacity = 10, count = 9 → success (one slot remains)", async () => {
    const result = await svc({ task: activeTask({ max_capacity: 10 }), count: 9 }).enroll(USER_ID, TASK_ID);
    expect(result).toHaveProperty("enrollment");
  });

  test("max_capacity = 10, count = 10 → CAPACITY_FULL", async () => {
    const result = await svc({ task: activeTask({ max_capacity: 10 }), count: 10 }).enroll(USER_ID, TASK_ID);
    expect((result as any).error.code).toBe("CAPACITY_FULL");
    expect((result as any).error.message).toContain("full");
  });

  test("max_capacity = 1, count = 1 → CAPACITY_FULL (tight boundary)", async () => {
    const result = await svc({ task: activeTask({ max_capacity: 1 }), count: 1 }).enroll(USER_ID, TASK_ID);
    expect((result as any).error.code).toBe("CAPACITY_FULL");
  });

  test("max_capacity = 1, count = 0 → success (last slot)", async () => {
    const result = await svc({ task: activeTask({ max_capacity: 1 }), count: 0 }).enroll(USER_ID, TASK_ID);
    expect(result).toHaveProperty("enrollment");
  });

  test("max_capacity = null → countByTask never called", async () => {
    const enrollments = mockEnrollments();
    const service = new EnrollmentService(mockUsers(verifiedUser()), mockTasks(activeTask({ max_capacity: null })), mockCampaigns(), enrollments);
    await service.enroll(USER_ID, TASK_ID);
    expect(enrollments.countByTask).not.toHaveBeenCalled();
  });

  test("capacity full → enrollments.save() NOT called", async () => {
    const enrollments = mockEnrollments({ count: 5 });
    const service = new EnrollmentService(mockUsers(verifiedUser()), mockTasks(activeTask({ max_capacity: 5 })), mockCampaigns(), enrollments);
    await service.enroll(USER_ID, TASK_ID);
    expect(enrollments.save).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 7. DUPLICATE ENROLLMENT (unique constraint)
// ════════════════════════════════════════════════════════════════

describe("EnrollmentService.enroll() — Duplicate enrollment (unique constraint)", () => {
  test("existing ENROLLED record → ALREADY_ENROLLED", async () => {
    const result = await svc({ existing: existingEnrollment("ENROLLED") }).enroll(USER_ID, TASK_ID);
    expect((result as any).error.code).toBe("ALREADY_ENROLLED");
    expect((result as any).error.message).toContain("Already enrolled");
  });

  test("existing COMPLETED record → ALREADY_COMPLETED (distinct message)", async () => {
    const result = await svc({ existing: existingEnrollment("COMPLETED") }).enroll(USER_ID, TASK_ID);
    expect((result as any).error.code).toBe("ALREADY_COMPLETED");
    expect((result as any).error.message).toContain("completed");
  });

  test("duplicate → enrollments.save() NOT called (unique constraint enforced)", async () => {
    const enrollments = mockEnrollments({ existing: existingEnrollment() });
    const service = new EnrollmentService(mockUsers(verifiedUser()), mockTasks(activeTask()), mockCampaigns(), enrollments);
    await service.enroll(USER_ID, TASK_ID);
    expect(enrollments.save).not.toHaveBeenCalled();
  });

  test("no existing record → findByUserAndTask called once with correct args", async () => {
    const enrollments = mockEnrollments();
    const service = new EnrollmentService(mockUsers(verifiedUser()), mockTasks(activeTask()), mockCampaigns(), enrollments);
    await service.enroll(USER_ID, TASK_ID);
    expect(enrollments.findByUserAndTask).toHaveBeenCalledTimes(1);
    expect(enrollments.findByUserAndTask).toHaveBeenCalledWith(USER_ID, TASK_ID);
  });

  test("second enroll call with same ids → ALREADY_ENROLLED", async () => {
    // Simulate a stateful store
    let stored: EnrollmentRecord | null = null;
    const enrollments: EnrollmentRepository = {
      findByUserAndTask: jest.fn(async () => stored),
      countByTask:       jest.fn(async () => stored ? 1 : 0),
      save: jest.fn(async (r) => {
        stored = { id: "enr-1", enrolled_at: new Date().toISOString(), ...r };
        return stored;
      }),
    };
    const service = new EnrollmentService(mockUsers(verifiedUser()), mockTasks(activeTask()), mockCampaigns(), enrollments);

    await service.enroll(USER_ID, TASK_ID); // first — succeeds
    const second = await service.enroll(USER_ID, TASK_ID); // second — must fail
    expect((second as any).error.code).toBe("ALREADY_ENROLLED");
  });

  test("same user, different task → both succeed (no false duplicate)", async () => {
    const TASK_ID_2 = "t2b2c3d4-e5f6-7890-abcd-ef1234567890";
    const enrollments: EnrollmentRepository = {
      findByUserAndTask: jest.fn(async () => null),
      countByTask:       jest.fn(async () => 0),
      save: jest.fn(async (r) => ({ id: "enr-x", enrolled_at: new Date().toISOString(), ...r } as EnrollmentRecord)),
    };
    const tasks: TaskLookup = {
      findById: jest.fn(async (id) => activeTask({ id })),
    };
    const service = new EnrollmentService(mockUsers(verifiedUser()), tasks, mockCampaigns(), enrollments);

    const r1 = await service.enroll(USER_ID, TASK_ID);
    const r2 = await service.enroll(USER_ID, TASK_ID_2);
    expect(r1).toHaveProperty("enrollment");
    expect(r2).toHaveProperty("enrollment");
    expect(enrollments.save).toHaveBeenCalledTimes(2);
  });
});

// ════════════════════════════════════════════════════════════════
// 8. DB CALL ISOLATION — save() never called on failure
// ════════════════════════════════════════════════════════════════

describe("EnrollmentService.enroll() — save() never called on any failure", () => {
  const failureCases: Array<[string, Parameters<typeof svc>[0]]> = [
    ["user not found",       { user: null }],
    ["user deactivated",     { user: verifiedUser({ is_active: false }) }],
    ["user unverified",      { user: verifiedUser({ verification_status: "PENDING" }) }],
    ["task not found",       { task: null }],
    ["task not active",      { task: activeTask({ status: "DRAFT" }) }],
    ["deadline passed",      { task: activeTask({ deadline: PAST }) }],
    ["capacity full",        { task: activeTask({ max_capacity: 1 }), count: 1 }],
    ["duplicate enrolled",   { existing: existingEnrollment("ENROLLED") }],
    ["duplicate completed",  { existing: existingEnrollment("COMPLETED") }],
  ];

  failureCases.forEach(([label, opts]) => {
    test(`${label} → save() NOT called`, async () => {
      const enrollments = mockEnrollments(opts);
      const service = new EnrollmentService(
        mockUsers(opts.user       !== undefined ? opts.user       : verifiedUser()),
        mockTasks(opts.task       !== undefined ? opts.task       : activeTask()),
        mockCampaigns(null),
        enrollments,
      );
      await service.enroll(USER_ID, TASK_ID);
      expect(enrollments.save).not.toHaveBeenCalled();
    });
  });
});
