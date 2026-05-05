/**
 * backend/__tests__/review.service.test.ts
 *
 * ══════════════════════════════════════════════════════════════════
 * UNIT TESTS — ReviewService (Admin Submission Review)
 * ══════════════════════════════════════════════════════════════════
 *
 * Rules under test (from review-submission/index.ts +
 * review_submission_atomic() in 015_xp_reward_column.sql):
 *
 *   1.  APPROVE a PENDING submission → success
 *   2.  REJECT  a PENDING submission → success
 *   3.  Invalid action string → INVALID_ACTION
 *   4.  Missing adminId → MISSING_ADMIN
 *   5.  Missing submissionId → MISSING_SUBMISSION
 *   6.  Admin not found → ADMIN_NOT_FOUND
 *   7.  Reviewer is STUDENT (not ADMIN) → FORBIDDEN
 *   8.  Submission not found → SUBMISSION_NOT_FOUND
 *   9.  Double-APPROVE → ALREADY_REVIEWED
 *   10. Double-REJECT  → ALREADY_REVIEWED (idempotency blocked)
 *   11. APPROVE then try REJECT → ALREADY_REVIEWED
 *   12. APPROVE → points_awarded = task.points_reward
 *   13. APPROVE → xp_awarded = task.xp_reward
 *   14. APPROVE → enrollment.markCompleted() called
 *   15. APPROVE → points.award() called with correct args
 *   16. REJECT  → points.award() NOT called
 *   17. REJECT  → enrollment.markCompleted() NOT called
 *   18. task.points_reward = 0 → points.award() NOT called even on APPROVE
 *   19. review_notes stored on REJECT
 *   20. review_notes stored on APPROVE
 *   21. result.action matches input
 *   22. result.success = true on both APPROVE and REJECT
 *   23. reviewed_by = adminId written to submission
 *   24. reviewed_at is a valid ISO timestamp
 *   25. submissions.updateStatus() NOT called on any guard failure
 */

import {
  ReviewService,
  ReviewResult,
  ReviewError,
  AdminLookup,
  AdminRecord,
  SubmissionRepository,
  SubmissionRecord,
  EnrollmentRepository,
  EnrollmentRecord,
  TaskLookup,
  TaskRecord,
  PointsGateway,
} from "../services/review.service";

// ════════════════════════════════════════════════════════════════
// FIXTURES
// ════════════════════════════════════════════════════════════════

const ADMIN_ID = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";
const USER_ID  = "u1b2c3d4-e5f6-7890-abcd-ef1234567890";
const SUB_ID   = "s1b2c3d4-e5f6-7890-abcd-ef1234567890";
const ENR_ID   = "e1b2c3d4-e5f6-7890-abcd-ef1234567890";
const TASK_ID  = "t1b2c3d4-e5f6-7890-abcd-ef1234567890";

function adminRecord(o: Partial<AdminRecord> = {}): AdminRecord {
  return { id: ADMIN_ID, role: "ADMIN", ...o };
}

function pendingSub(o: Partial<SubmissionRecord> = {}): SubmissionRecord {
  return {
    id: SUB_ID, enrollment_id: ENR_ID,
    status: "PENDING", reviewed_by: null, reviewed_at: null, review_notes: null,
    ...o,
  };
}

function enrollmentRecord(o: Partial<EnrollmentRecord> = {}): EnrollmentRecord {
  return { id: ENR_ID, user_id: USER_ID, task_id: TASK_ID, status: "ENROLLED", ...o };
}

function taskRecord(o: Partial<TaskRecord> = {}): TaskRecord {
  return { id: TASK_ID, title: "Test Task", points_reward: 100, xp_reward: 200, ...o };
}

// ════════════════════════════════════════════════════════════════
// MOCK FACTORIES
// ════════════════════════════════════════════════════════════════

function mockAdmins(rec: AdminRecord | null = null): jest.Mocked<AdminLookup> {
  return { findById: jest.fn(async (_id: string) => rec) };
}

function mockSubmissions(rec: SubmissionRecord | null = null): jest.Mocked<SubmissionRepository> {
  return {
    findById:     jest.fn(async (_id: string)     => rec),
    updateStatus: jest.fn(async (_id, patch) => ({ ...rec!, ...patch })),
  };
}

function mockEnrollments(rec: EnrollmentRecord | null = null): jest.Mocked<EnrollmentRepository> {
  return {
    findById:      jest.fn(async (_id: string) => rec),
    markCompleted: jest.fn(async (_id: string) => {}),
  };
}

function mockTasks(rec: TaskRecord | null = null): jest.Mocked<TaskLookup> {
  return { findById: jest.fn(async (_id: string) => rec) };
}

function mockPoints(): jest.Mocked<PointsGateway> {
  return { award: jest.fn(async (_uid, _pts, _xp, _ref) => {}) };
}

/**
 * Build a fully-wired service + exposed repos.
 * Uses 'in' checks so explicit null values are preserved.
 */
function build(opts: {
  admin?:      AdminRecord | null;
  sub?:        SubmissionRecord | null;
  enrollment?: EnrollmentRecord | null;
  task?:       TaskRecord | null;
} = {}) {
  const adminRepo  = mockAdmins     ("admin"      in opts ? opts.admin      : adminRecord());
  const subRepo    = mockSubmissions("sub"        in opts ? opts.sub        : pendingSub());
  const enrRepo    = mockEnrollments("enrollment" in opts ? opts.enrollment : enrollmentRecord());
  const taskRepo   = mockTasks      ("task"       in opts ? opts.task       : taskRecord());
  const pointsRepo = mockPoints();

  const service = new ReviewService(adminRepo, subRepo, enrRepo, taskRepo, pointsRepo);
  return { service, adminRepo, subRepo, enrRepo, taskRepo, pointsRepo };
}

// ════════════════════════════════════════════════════════════════
// 1. Input validation
// ════════════════════════════════════════════════════════════════

describe("ReviewService.review() — Input validation", () => {
  test("empty adminId → MISSING_ADMIN, no DB calls", async () => {
    const { service, adminRepo } = build();
    const res = await service.review("", SUB_ID, "APPROVED");
    expect((res as any).error.code).toBe("MISSING_ADMIN");
    expect(adminRepo.findById).not.toHaveBeenCalled();
  });

  test("whitespace adminId → MISSING_ADMIN", async () => {
    const { service } = build();
    const res = await service.review("   ", SUB_ID, "APPROVED");
    expect((res as any).error.code).toBe("MISSING_ADMIN");
  });

  test("empty submissionId → MISSING_SUBMISSION", async () => {
    const { service } = build();
    const res = await service.review(ADMIN_ID, "", "APPROVED");
    expect((res as any).error.code).toBe("MISSING_SUBMISSION");
  });

  test("action = 'PENDING' → INVALID_ACTION", async () => {
    const { service } = build();
    const res = await service.review(ADMIN_ID, SUB_ID, "PENDING");
    expect((res as any).error.code).toBe("INVALID_ACTION");
    expect((res as any).error.message).toContain("APPROVED");
  });

  test("action = '' → INVALID_ACTION", async () => {
    const { service } = build();
    const res = await service.review(ADMIN_ID, SUB_ID, "");
    expect((res as any).error.code).toBe("INVALID_ACTION");
  });

  test("action = 'approved' (lowercase) → INVALID_ACTION (case-sensitive)", async () => {
    const { service } = build();
    const res = await service.review(ADMIN_ID, SUB_ID, "approved");
    expect((res as any).error.code).toBe("INVALID_ACTION");
  });
});

// ════════════════════════════════════════════════════════════════
// 2. Admin auth checks
// ════════════════════════════════════════════════════════════════

describe("ReviewService.review() — Admin checks", () => {
  test("admin not found → ADMIN_NOT_FOUND", async () => {
    const { service } = build({ admin: null });
    const res = await service.review(ADMIN_ID, SUB_ID, "APPROVED");
    expect((res as any).error.code).toBe("ADMIN_NOT_FOUND");
  });

  test("reviewer has STUDENT role → FORBIDDEN", async () => {
    const { service } = build({ admin: adminRecord({ role: "STUDENT" }) });
    const res = await service.review(ADMIN_ID, SUB_ID, "APPROVED");
    expect((res as any).error.code).toBe("FORBIDDEN");
    expect((res as any).error.message).toContain("admin access");
  });

  test("non-admin → submissions.findById NOT called", async () => {
    const { service, subRepo } = build({ admin: adminRecord({ role: "STUDENT" }) });
    await service.review(ADMIN_ID, SUB_ID, "APPROVED");
    expect(subRepo.findById).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 3. Submission existence + double-review guard
// ════════════════════════════════════════════════════════════════

describe("ReviewService.review() — Submission guards", () => {
  test("submission not found → SUBMISSION_NOT_FOUND", async () => {
    const { service } = build({ sub: null });
    const res = await service.review(ADMIN_ID, SUB_ID, "APPROVED");
    expect((res as any).error.code).toBe("SUBMISSION_NOT_FOUND");
  });

  test("status = APPROVED already → ALREADY_REVIEWED (double-approval blocked)", async () => {
    const { service } = build({ sub: pendingSub({ status: "APPROVED" }) });
    const res = await service.review(ADMIN_ID, SUB_ID, "APPROVED");
    expect((res as any).error.code).toBe("ALREADY_REVIEWED");
    expect((res as any).error.message).toContain("already reviewed");
  });

  test("status = REJECTED already → ALREADY_REVIEWED", async () => {
    const { service } = build({ sub: pendingSub({ status: "REJECTED" }) });
    const res = await service.review(ADMIN_ID, SUB_ID, "REJECTED");
    expect((res as any).error.code).toBe("ALREADY_REVIEWED");
  });

  test("APPROVE already-APPROVED → ALREADY_REVIEWED (double-approve blocked)", async () => {
    const { service } = build({ sub: pendingSub({ status: "APPROVED" }) });
    const res = await service.review(ADMIN_ID, SUB_ID, "APPROVED");
    expect((res as any).error.code).toBe("ALREADY_REVIEWED");
  });

  test("REJECT already-APPROVED → ALREADY_REVIEWED (approve then reject blocked)", async () => {
    const { service } = build({ sub: pendingSub({ status: "APPROVED" }) });
    const res = await service.review(ADMIN_ID, SUB_ID, "REJECTED");
    expect((res as any).error.code).toBe("ALREADY_REVIEWED");
  });

  test("already reviewed → updateStatus() NOT called", async () => {
    const { service, subRepo } = build({ sub: pendingSub({ status: "APPROVED" }) });
    await service.review(ADMIN_ID, SUB_ID, "APPROVED");
    expect(subRepo.updateStatus).not.toHaveBeenCalled();
  });

  test("stateful: second call after APPROVE → ALREADY_REVIEWED", async () => {
    // Simulate a store that reflects the update
    let storedStatus: SubmissionRecord["status"] = "PENDING";
    const subRepo: SubmissionRepository = {
      findById:     jest.fn(async () => pendingSub({ status: storedStatus })),
      updateStatus: jest.fn(async (_id, patch) => {
        storedStatus = patch.status;
        return pendingSub({ ...patch });
      }),
    };
    const service = new ReviewService(
      mockAdmins(adminRecord()),
      subRepo,
      mockEnrollments(enrollmentRecord()),
      mockTasks(taskRecord()),
      mockPoints(),
    );

    await service.review(ADMIN_ID, SUB_ID, "APPROVED"); // first → succeeds
    const second = await service.review(ADMIN_ID, SUB_ID, "APPROVED"); // second → must fail
    expect((second as any).error.code).toBe("ALREADY_REVIEWED");
  });
});

// ════════════════════════════════════════════════════════════════
// 4. APPROVE path
// ════════════════════════════════════════════════════════════════

describe("ReviewService.review() — APPROVE path", () => {
  test("returns success result (not error)", async () => {
    const { service } = build();
    const res = await service.review(ADMIN_ID, SUB_ID, "APPROVED");
    expect(res).toHaveProperty("result");
    expect(res).not.toHaveProperty("error");
  });

  test("result.success = true", async () => {
    const { service } = build();
    const { result } = (await service.review(ADMIN_ID, SUB_ID, "APPROVED")) as { result: ReviewResult };
    expect(result.success).toBe(true);
  });

  test("result.action = 'APPROVED'", async () => {
    const { service } = build();
    const { result } = (await service.review(ADMIN_ID, SUB_ID, "APPROVED")) as { result: ReviewResult };
    expect(result.action).toBe("APPROVED");
  });

  test("result.points_awarded = task.points_reward", async () => {
    const { service } = build({ task: taskRecord({ points_reward: 150 }) });
    const { result } = (await service.review(ADMIN_ID, SUB_ID, "APPROVED")) as { result: ReviewResult };
    expect(result.points_awarded).toBe(150);
  });

  test("result.xp_awarded = task.xp_reward", async () => {
    const { service } = build({ task: taskRecord({ xp_reward: 300 }) });
    const { result } = (await service.review(ADMIN_ID, SUB_ID, "APPROVED")) as { result: ReviewResult };
    expect(result.xp_awarded).toBe(300);
  });

  test("points.award() called with student_id, points, xp, submissionId", async () => {
    const { service, pointsRepo } = build({
      task: taskRecord({ points_reward: 100, xp_reward: 200 }),
    });
    await service.review(ADMIN_ID, SUB_ID, "APPROVED");
    expect(pointsRepo.award).toHaveBeenCalledTimes(1);
    expect(pointsRepo.award).toHaveBeenCalledWith(USER_ID, 100, 200, SUB_ID);
  });

  test("enrollment.markCompleted() called once on APPROVE", async () => {
    const { service, enrRepo } = build();
    await service.review(ADMIN_ID, SUB_ID, "APPROVED");
    expect(enrRepo.markCompleted).toHaveBeenCalledTimes(1);
    expect(enrRepo.markCompleted).toHaveBeenCalledWith(ENR_ID);
  });

  test("updateStatus() called with status = 'APPROVED'", async () => {
    const { service, subRepo } = build();
    await service.review(ADMIN_ID, SUB_ID, "APPROVED");
    expect(subRepo.updateStatus).toHaveBeenCalledWith(
      SUB_ID,
      expect.objectContaining({ status: "APPROVED" }),
    );
  });

  test("reviewed_by = adminId stored on submission", async () => {
    const { service, subRepo } = build();
    await service.review(ADMIN_ID, SUB_ID, "APPROVED");
    expect(subRepo.updateStatus).toHaveBeenCalledWith(
      SUB_ID,
      expect.objectContaining({ reviewed_by: ADMIN_ID }),
    );
  });

  test("reviewed_at is a valid ISO timestamp", async () => {
    const { service, subRepo } = build();
    await service.review(ADMIN_ID, SUB_ID, "APPROVED");
    const patch = (subRepo.updateStatus as jest.Mock).mock.calls[0][1];
    expect(new Date(patch.reviewed_at).toISOString()).toBe(patch.reviewed_at);
  });

  test("review_notes stored when provided with APPROVE", async () => {
    const { service, subRepo } = build();
    await service.review(ADMIN_ID, SUB_ID, "APPROVED", "Great work!");
    const patch = (subRepo.updateStatus as jest.Mock).mock.calls[0][1];
    expect(patch.review_notes).toBe("Great work!");
  });

  test("points_reward = 0 → points.award() NOT called (zero-points task)", async () => {
    const { service, pointsRepo } = build({ task: taskRecord({ points_reward: 0 }) });
    await service.review(ADMIN_ID, SUB_ID, "APPROVED");
    expect(pointsRepo.award).not.toHaveBeenCalled();
  });

  test("points_reward = 0 → result.points_awarded = 0", async () => {
    const { service } = build({ task: taskRecord({ points_reward: 0 }) });
    const { result } = (await service.review(ADMIN_ID, SUB_ID, "APPROVED")) as { result: ReviewResult };
    expect(result.points_awarded).toBe(0);
  });

  test("points_reward = 0 → enrollment.markCompleted() still NOT called", async () => {
    const { service, enrRepo } = build({ task: taskRecord({ points_reward: 0 }) });
    await service.review(ADMIN_ID, SUB_ID, "APPROVED");
    expect(enrRepo.markCompleted).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 5. REJECT path
// ════════════════════════════════════════════════════════════════

describe("ReviewService.review() — REJECT path", () => {
  test("returns success result (not error)", async () => {
    const { service } = build();
    const res = await service.review(ADMIN_ID, SUB_ID, "REJECTED");
    expect(res).toHaveProperty("result");
    expect(res).not.toHaveProperty("error");
  });

  test("result.success = true", async () => {
    const { service } = build();
    const { result } = (await service.review(ADMIN_ID, SUB_ID, "REJECTED")) as { result: ReviewResult };
    expect(result.success).toBe(true);
  });

  test("result.action = 'REJECTED'", async () => {
    const { service } = build();
    const { result } = (await service.review(ADMIN_ID, SUB_ID, "REJECTED")) as { result: ReviewResult };
    expect(result.action).toBe("REJECTED");
  });

  test("result.points_awarded = 0 on REJECT", async () => {
    const { service } = build();
    const { result } = (await service.review(ADMIN_ID, SUB_ID, "REJECTED")) as { result: ReviewResult };
    expect(result.points_awarded).toBe(0);
  });

  test("result.xp_awarded = 0 on REJECT", async () => {
    const { service } = build();
    const { result } = (await service.review(ADMIN_ID, SUB_ID, "REJECTED")) as { result: ReviewResult };
    expect(result.xp_awarded).toBe(0);
  });

  test("points.award() NOT called on REJECT", async () => {
    const { service, pointsRepo } = build();
    await service.review(ADMIN_ID, SUB_ID, "REJECTED");
    expect(pointsRepo.award).not.toHaveBeenCalled();
  });

  test("enrollment.markCompleted() NOT called on REJECT", async () => {
    const { service, enrRepo } = build();
    await service.review(ADMIN_ID, SUB_ID, "REJECTED");
    expect(enrRepo.markCompleted).not.toHaveBeenCalled();
  });

  test("updateStatus() called with status = 'REJECTED'", async () => {
    const { service, subRepo } = build();
    await service.review(ADMIN_ID, SUB_ID, "REJECTED");
    expect(subRepo.updateStatus).toHaveBeenCalledWith(
      SUB_ID,
      expect.objectContaining({ status: "REJECTED" }),
    );
  });

  test("review_notes stored on REJECT", async () => {
    const { service, subRepo } = build();
    await service.review(ADMIN_ID, SUB_ID, "REJECTED", "Proof is blurry");
    const patch = (subRepo.updateStatus as jest.Mock).mock.calls[0][1];
    expect(patch.review_notes).toBe("Proof is blurry");
  });

  test("review_notes undefined → null stored", async () => {
    const { service, subRepo } = build();
    await service.review(ADMIN_ID, SUB_ID, "REJECTED");
    const patch = (subRepo.updateStatus as jest.Mock).mock.calls[0][1];
    expect(patch.review_notes).toBeNull();
  });
});

// ════════════════════════════════════════════════════════════════
// 6. DB isolation — updateStatus() never called on any guard failure
// ════════════════════════════════════════════════════════════════

describe("ReviewService.review() — updateStatus() never called on failure", () => {
  const cases: Array<[string, Parameters<typeof build>[0], [string, string, string]]> = [
    ["missing adminId",        {},                                              ["",       SUB_ID, "APPROVED"]],
    ["missing submissionId",   {},                                              [ADMIN_ID, "",     "APPROVED"]],
    ["invalid action",         {},                                              [ADMIN_ID, SUB_ID, "PENDING"]],
    ["admin not found",        { admin: null },                                 [ADMIN_ID, SUB_ID, "APPROVED"]],
    ["admin is STUDENT",       { admin: adminRecord({ role: "STUDENT" }) },     [ADMIN_ID, SUB_ID, "APPROVED"]],
    ["submission not found",   { sub: null },                                   [ADMIN_ID, SUB_ID, "APPROVED"]],
    ["already reviewed",       { sub: pendingSub({ status: "APPROVED" }) },     [ADMIN_ID, SUB_ID, "APPROVED"]],
  ];

  cases.forEach(([label, buildOpts, args]) => {
    test(`${label} → updateStatus() NOT called`, async () => {
      const { service, subRepo } = build(buildOpts);
      await service.review(...args);
      expect(subRepo.updateStatus).not.toHaveBeenCalled();
    });
  });
});
