/**
 * backend/__tests__/submission.service.test.ts
 *
 * ══════════════════════════════════════════════════════════════════
 * UNIT TESTS — SubmissionService
 * ══════════════════════════════════════════════════════════════════
 *
 * Rules under test (mirrored from submit-task/index.ts):
 *   1.  Valid FILE submission → status PENDING, linked to enrollment
 *   2.  Valid URL submission
 *   3.  Valid FORM submission
 *   4.  Missing enrollment_id
 *   5.  Enrollment not found (no active enrollment)
 *   6.  Enrollment belongs to different user (ownership)
 *   7.  Enrollment status = COMPLETED
 *   8.  Enrollment status = DROPPED
 *   9.  Task not found
 *   10. Task status ≠ ACTIVE
 *   11. Deadline already passed
 *   12. Deadline boundary (1 ms past / 1 s future)
 *   13. FILE task — file_url missing → error
 *   14. URL task — link_url missing → error
 *   15. FORM task — form_data missing → error
 *   16. FILE — invalid storage path (no userId)
 *   17. FILE — path missing enrollmentId segment
 *   18. FILE — path not in 'submissions' bucket
 *   19. Duplicate active (PENDING) submission → error
 *   20. save() never called on any failure
 *   21. Submission correctly nulls out non-matching type fields
 */

import {
  SubmissionService,
  SubmissionRecord,
  SubmissionRepository,
  EnrollmentLookup,
  TaskLookup,
  EnrollmentRecord,
  TaskRecord,
  CreateSubmissionInput,
  validateStoragePath,
} from "../services/submission.service";

// ════════════════════════════════════════════════════════════════
// FIXTURES
// ════════════════════════════════════════════════════════════════

const USER_ID  = "u1b2c3d4-e5f6-7890-abcd-ef1234567890";
const OTHER_ID = "o1b2c3d4-e5f6-7890-abcd-ef1234567890";
const ENR_ID   = "e1b2c3d4-e5f6-7890-abcd-ef1234567890";
const TASK_ID  = "t1b2c3d4-e5f6-7890-abcd-ef1234567890";

const FUTURE = new Date(Date.now() + 30 * 86_400_000).toISOString();
const PAST   = new Date(Date.now() - 1_000).toISOString();

/** Valid storage path for FILE submissions */
const VALID_FILE_URL =
  `https://xyz.supabase.co/storage/v1/object/submissions/${USER_ID}/${ENR_ID}/proof.jpg`;

function enrollment(o: Partial<EnrollmentRecord> = {}): EnrollmentRecord {
  return { id: ENR_ID, user_id: USER_ID, task_id: TASK_ID, status: "ENROLLED", ...o };
}

function task(o: Partial<TaskRecord> = {}): TaskRecord {
  return { id: TASK_ID, status: "ACTIVE", deadline: null, submission_type: "FILE", ...o };
}

// ════════════════════════════════════════════════════════════════
// MOCK FACTORIES
// ════════════════════════════════════════════════════════════════

let _id = 0;

function mockEnrollments(rec: EnrollmentRecord | null = null): jest.Mocked<EnrollmentLookup> {
  return { findById: jest.fn(async (_id: string) => rec) };
}

function mockTasks(rec: TaskRecord | null = null): jest.Mocked<TaskLookup> {
  return { findById: jest.fn(async (_id: string) => rec) };
}

function mockSubmissions(existing: SubmissionRecord | null = null): jest.Mocked<SubmissionRepository> {
  return {
    findActiveByEnrollment: jest.fn(async (_eid: string) => existing),
    save: jest.fn(async (r) => ({
      id:           `sub-${++_id}`,
      submitted_at: new Date().toISOString(),
      ...r,
    } as SubmissionRecord)),
  };
}

/** Build a service with sensible defaults; override any layer. */
function svc(opts: {
  enrollment?: EnrollmentRecord | null;
  task?:       TaskRecord | null;
  existing?:   SubmissionRecord | null;
} = {}) {
  return {
    service: new SubmissionService(
      mockEnrollments("enrollment" in opts ? opts.enrollment : enrollment()),
      mockTasks      ("task"       in opts ? opts.task       : task()),
      mockSubmissions("existing"   in opts ? opts.existing   : null),
    ),
    subRepo: mockSubmissions("existing" in opts ? opts.existing : null),
  };
}

/** Shorthand to get a full service+repo pair with full mocks accessible */
function build(opts: {
  enrollment?: EnrollmentRecord | null;
  task?:       TaskRecord | null;
  existing?:   SubmissionRecord | null;
} = {}) {
  const enrollRepo = mockEnrollments("enrollment" in opts ? opts.enrollment : enrollment());
  const taskRepo   = mockTasks      ("task"       in opts ? opts.task       : task());
  const subRepo    = mockSubmissions("existing"   in opts ? opts.existing   : null);
  return { service: new SubmissionService(enrollRepo, taskRepo, subRepo), enrollRepo, taskRepo, subRepo };
}

const validFileInput: CreateSubmissionInput = {
  enrollment_id: ENR_ID,
  file_url:      VALID_FILE_URL,
};

// ════════════════════════════════════════════════════════════════
// 1. validateStoragePath() — unit tests for the pure helper
// ════════════════════════════════════════════════════════════════

describe("validateStoragePath()", () => {
  test("valid path → { valid: true }", () => {
    expect(validateStoragePath(VALID_FILE_URL, USER_ID, ENR_ID)).toEqual({ valid: true });
  });

  test("userId missing from path → invalid", () => {
    const res = validateStoragePath(
      `https://host/storage/v1/object/submissions/OTHER/${ENR_ID}/f.jpg`,
      USER_ID, ENR_ID,
    );
    expect(res.valid).toBe(false);
    expect(res.reason).toContain("user ID");
  });

  test("enrollmentId not immediately after userId → invalid", () => {
    const res = validateStoragePath(
      `https://host/storage/v1/object/submissions/${USER_ID}/wrong-id/f.jpg`,
      USER_ID, ENR_ID,
    );
    expect(res.valid).toBe(false);
    expect(res.reason).toContain("enrollment_id");
  });

  test("'submissions' missing from URL → invalid", () => {
    const res = validateStoragePath(
      `https://host/storage/v1/object/avatars/${USER_ID}/${ENR_ID}/f.jpg`,
      USER_ID, ENR_ID,
    );
    expect(res.valid).toBe(false);
    expect(res.reason).toContain("submissions");
  });

  test("correct bucket + segments → valid regardless of host", () => {
    const url = `https://other.host/submissions/${USER_ID}/${ENR_ID}/photo.png`;
    expect(validateStoragePath(url, USER_ID, ENR_ID).valid).toBe(true);
  });
});

// ════════════════════════════════════════════════════════════════
// 2. Input validation
// ════════════════════════════════════════════════════════════════

describe("SubmissionService.submit() — Input validation", () => {
  test("empty userId → MISSING_USER, no DB calls", async () => {
    const { service, enrollRepo } = build();
    const res = await service.submit("", validFileInput);
    expect((res as any).error.code).toBe("MISSING_USER");
    expect(enrollRepo.findById).not.toHaveBeenCalled();
  });

  test("whitespace userId → MISSING_USER", async () => {
    const { service } = build();
    const res = await service.submit("   ", validFileInput);
    expect((res as any).error.code).toBe("MISSING_USER");
  });

  test("empty enrollment_id → MISSING_ENROLLMENT", async () => {
    const { service } = build();
    const res = await service.submit(USER_ID, { enrollment_id: "" });
    expect((res as any).error.code).toBe("MISSING_ENROLLMENT");
  });
});

// ════════════════════════════════════════════════════════════════
// 3. Enrollment checks
// ════════════════════════════════════════════════════════════════

describe("SubmissionService.submit() — Enrollment checks", () => {
  test("enrollment not found → ENROLLMENT_NOT_FOUND", async () => {
    const { service } = build({ enrollment: null });
    const res = await service.submit(USER_ID, validFileInput);
    expect((res as any).error.code).toBe("ENROLLMENT_NOT_FOUND");
    expect((res as any).error.message).toContain("not found");
  });

  test("enrollment belongs to different user → FORBIDDEN", async () => {
    const { service } = build({ enrollment: enrollment({ user_id: OTHER_ID }) });
    const res = await service.submit(USER_ID, validFileInput);
    expect((res as any).error.code).toBe("FORBIDDEN");
    expect((res as any).error.message).toContain("belong");
  });

  test("enrollment status = COMPLETED → ALREADY_COMPLETED", async () => {
    const { service } = build({ enrollment: enrollment({ status: "COMPLETED" }) });
    const res = await service.submit(USER_ID, validFileInput);
    expect((res as any).error.code).toBe("ALREADY_COMPLETED");
    expect((res as any).error.message).toContain("completed");
  });

  test("enrollment status = DROPPED → ENROLLMENT_DROPPED", async () => {
    const { service } = build({ enrollment: enrollment({ status: "DROPPED" }) });
    const res = await service.submit(USER_ID, validFileInput);
    expect((res as any).error.code).toBe("ENROLLMENT_DROPPED");
    expect((res as any).error.message).toContain("dropped");
  });

  test("COMPLETED enrollment → tasks.findById NOT called", async () => {
    const { service, taskRepo } = build({ enrollment: enrollment({ status: "COMPLETED" }) });
    await service.submit(USER_ID, validFileInput);
    expect(taskRepo.findById).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 4. Task checks
// ════════════════════════════════════════════════════════════════

describe("SubmissionService.submit() — Task checks", () => {
  test("task not found → TASK_NOT_FOUND", async () => {
    const { service } = build({ task: null });
    const res = await service.submit(USER_ID, validFileInput);
    expect((res as any).error.code).toBe("TASK_NOT_FOUND");
  });

  test("task status = DRAFT → TASK_INACTIVE", async () => {
    const { service } = build({ task: task({ status: "DRAFT" }) });
    const res = await service.submit(USER_ID, validFileInput);
    expect((res as any).error.code).toBe("TASK_INACTIVE");
    expect((res as any).error.message).toContain("active");
  });

  test("task status = CLOSED → TASK_INACTIVE", async () => {
    const { service } = build({ task: task({ status: "CLOSED" }) });
    const res = await service.submit(USER_ID, validFileInput);
    expect((res as any).error.code).toBe("TASK_INACTIVE");
  });

  test("deadline passed → DEADLINE_PASSED", async () => {
    const { service } = build({ task: task({ deadline: PAST }) });
    const res = await service.submit(USER_ID, validFileInput);
    expect((res as any).error.code).toBe("DEADLINE_PASSED");
    expect((res as any).error.message).toContain("deadline");
  });

  test("deadline 1 ms in the past → DEADLINE_PASSED (boundary)", async () => {
    const justPast = new Date(Date.now() - 1).toISOString();
    const { service } = build({ task: task({ deadline: justPast }) });
    const res = await service.submit(USER_ID, validFileInput);
    expect((res as any).error.code).toBe("DEADLINE_PASSED");
  });

  test("deadline 1 s in the future → success", async () => {
    const justFuture = new Date(Date.now() + 1_000).toISOString();
    const { service } = build({ task: task({ deadline: justFuture }) });
    const res = await service.submit(USER_ID, validFileInput);
    expect(res).toHaveProperty("submission");
  });

  test("no deadline (null) → always passes", async () => {
    const { service } = build({ task: task({ deadline: null }) });
    const res = await service.submit(USER_ID, validFileInput);
    expect(res).toHaveProperty("submission");
  });
});

// ════════════════════════════════════════════════════════════════
// 5. Submission type validation
// ════════════════════════════════════════════════════════════════

describe("SubmissionService.submit() — Submission type field matching", () => {
  test("FILE task — file_url provided → success", async () => {
    const { service } = build({ task: task({ submission_type: "FILE" }) });
    const res = await service.submit(USER_ID, { enrollment_id: ENR_ID, file_url: VALID_FILE_URL });
    expect(res).toHaveProperty("submission");
  });

  test("FILE task — file_url missing → MISSING_FILE_URL", async () => {
    const { service } = build({ task: task({ submission_type: "FILE" }) });
    const res = await service.submit(USER_ID, { enrollment_id: ENR_ID });
    expect((res as any).error.code).toBe("MISSING_FILE_URL");
    expect((res as any).error.message).toContain("file_url");
  });

  test("URL task — link_url provided → success", async () => {
    const { service } = build({ task: task({ submission_type: "URL" }) });
    const res = await service.submit(USER_ID, {
      enrollment_id: ENR_ID,
      link_url: "https://instagram.com/post/abc123",
    });
    expect(res).toHaveProperty("submission");
  });

  test("URL task — link_url missing → MISSING_LINK_URL", async () => {
    const { service } = build({ task: task({ submission_type: "URL" }) });
    const res = await service.submit(USER_ID, { enrollment_id: ENR_ID });
    expect((res as any).error.code).toBe("MISSING_LINK_URL");
    expect((res as any).error.message).toContain("link_url");
  });

  test("FORM task — form_data provided → success", async () => {
    const { service } = build({ task: task({ submission_type: "FORM" }) });
    const res = await service.submit(USER_ID, {
      enrollment_id: ENR_ID,
      form_data: { answer: "My response" },
    });
    expect(res).toHaveProperty("submission");
  });

  test("FORM task — form_data missing → MISSING_FORM_DATA", async () => {
    const { service } = build({ task: task({ submission_type: "FORM" }) });
    const res = await service.submit(USER_ID, { enrollment_id: ENR_ID });
    expect((res as any).error.code).toBe("MISSING_FORM_DATA");
    expect((res as any).error.message).toContain("form_data");
  });
});

// ════════════════════════════════════════════════════════════════
// 6. Storage path validation
// ════════════════════════════════════════════════════════════════

describe("SubmissionService.submit() — Storage path validation", () => {
  test("invalid path (no userId) → INVALID_FILE_PATH", async () => {
    const { service } = build({ task: task({ submission_type: "FILE" }) });
    const res = await service.submit(USER_ID, {
      enrollment_id: ENR_ID,
      file_url: `https://host/storage/submissions/wrong-user/${ENR_ID}/f.jpg`,
    });
    expect((res as any).error.code).toBe("INVALID_FILE_PATH");
  });

  test("path missing enrollmentId → INVALID_FILE_PATH", async () => {
    const { service } = build({ task: task({ submission_type: "FILE" }) });
    const res = await service.submit(USER_ID, {
      enrollment_id: ENR_ID,
      file_url: `https://host/storage/submissions/${USER_ID}/bad-enr-id/f.jpg`,
    });
    expect((res as any).error.code).toBe("INVALID_FILE_PATH");
  });

  test("not in submissions bucket → INVALID_FILE_PATH", async () => {
    const { service } = build({ task: task({ submission_type: "FILE" }) });
    const res = await service.submit(USER_ID, {
      enrollment_id: ENR_ID,
      file_url: `https://host/storage/avatars/${USER_ID}/${ENR_ID}/f.jpg`,
    });
    expect((res as any).error.code).toBe("INVALID_FILE_PATH");
  });

  test("path validation skipped for URL type task", async () => {
    const { service } = build({ task: task({ submission_type: "URL" }) });
    const res = await service.submit(USER_ID, {
      enrollment_id: ENR_ID,
      link_url: "https://example.com/proof",
    });
    expect(res).toHaveProperty("submission"); // no path check on URL tasks
  });
});

// ════════════════════════════════════════════════════════════════
// 7. Duplicate active submission
// ════════════════════════════════════════════════════════════════

describe("SubmissionService.submit() — Duplicate active submission", () => {
  const existingSub: SubmissionRecord = {
    id: "sub-old", enrollment_id: ENR_ID, file_url: VALID_FILE_URL,
    link_url: null, form_data: null, notes: null,
    status: "PENDING", submitted_at: new Date().toISOString(),
  };

  test("existing PENDING submission → DUPLICATE_SUBMISSION", async () => {
    const { service } = build({ existing: existingSub });
    const res = await service.submit(USER_ID, validFileInput);
    expect((res as any).error.code).toBe("DUPLICATE_SUBMISSION");
    expect((res as any).error.message).toContain("active submission");
  });

  test("duplicate → save() NOT called", async () => {
    const { service, subRepo } = build({ existing: existingSub });
    await service.submit(USER_ID, validFileInput);
    expect(subRepo.save).not.toHaveBeenCalled();
  });

  test("no existing submission → save() called once", async () => {
    const { service, subRepo } = build();
    await service.submit(USER_ID, validFileInput);
    expect(subRepo.save).toHaveBeenCalledTimes(1);
  });
});

// ════════════════════════════════════════════════════════════════
// 8. Successful submission — shape and linkage
// ════════════════════════════════════════════════════════════════

describe("SubmissionService.submit() — Successful submission", () => {
  test("returns submission record (not error)", async () => {
    const { service } = build();
    const res = await service.submit(USER_ID, validFileInput);
    expect(res).toHaveProperty("submission");
    expect(res).not.toHaveProperty("error");
  });

  test("submission.status = 'PENDING' (DB default confirmed)", async () => {
    const { service } = build();
    const { submission } = (await service.submit(USER_ID, validFileInput)) as { submission: SubmissionRecord };
    expect(submission.status).toBe("PENDING");
  });

  test("submission.enrollment_id = ENR_ID (linked correctly)", async () => {
    const { service } = build();
    const { submission } = (await service.submit(USER_ID, validFileInput)) as { submission: SubmissionRecord };
    expect(submission.enrollment_id).toBe(ENR_ID);
  });

  test("submission has non-empty id", async () => {
    const { service } = build();
    const { submission } = (await service.submit(USER_ID, validFileInput)) as { submission: SubmissionRecord };
    expect(submission.id).toBeTruthy();
  });

  test("submission has submitted_at ISO timestamp", async () => {
    const { service } = build();
    const { submission } = (await service.submit(USER_ID, validFileInput)) as { submission: SubmissionRecord };
    expect(new Date(submission.submitted_at).toISOString()).toBe(submission.submitted_at);
  });

  test("FILE submission — link_url and form_data stored as null", async () => {
    const { service } = build();
    const { submission } = (await service.submit(USER_ID, validFileInput)) as { submission: SubmissionRecord };
    expect(submission.link_url).toBeNull();
    expect(submission.form_data).toBeNull();
    expect(submission.file_url).toBe(VALID_FILE_URL);
  });

  test("URL submission — file_url and form_data stored as null", async () => {
    const { service } = build({ task: task({ submission_type: "URL" }) });
    const { submission } = (await service.submit(USER_ID, {
      enrollment_id: ENR_ID, link_url: "https://example.com",
    })) as { submission: SubmissionRecord };
    expect(submission.file_url).toBeNull();
    expect(submission.form_data).toBeNull();
    expect(submission.link_url).toBe("https://example.com");
  });

  test("FORM submission — file_url and link_url stored as null", async () => {
    const { service } = build({ task: task({ submission_type: "FORM" }) });
    const { submission } = (await service.submit(USER_ID, {
      enrollment_id: ENR_ID, form_data: { q1: "answer" },
    })) as { submission: SubmissionRecord };
    expect(submission.file_url).toBeNull();
    expect(submission.link_url).toBeNull();
    expect(submission.form_data).toEqual({ q1: "answer" });
  });

  test("notes stored correctly", async () => {
    const { service } = build();
    const { submission } = (await service.submit(USER_ID, {
      ...validFileInput, notes: "My note",
    })) as { submission: SubmissionRecord };
    expect(submission.notes).toBe("My note");
  });

  test("notes omitted → null", async () => {
    const { service } = build();
    const { submission } = (await service.submit(USER_ID, validFileInput)) as { submission: SubmissionRecord };
    expect(submission.notes).toBeNull();
  });
});

// ════════════════════════════════════════════════════════════════
// 9. DB isolation — save() never called on any failure
// ════════════════════════════════════════════════════════════════

describe("SubmissionService.submit() — save() never called on any failure", () => {
  const cases: Array<[string, Parameters<typeof build>[0], Parameters<SubmissionService["submit"]>]> = [
    ["enrollment not found",   { enrollment: null },                          [USER_ID, validFileInput]],
    ["wrong owner",            { enrollment: enrollment({ user_id: OTHER_ID }) }, [USER_ID, validFileInput]],
    ["enrollment completed",   { enrollment: enrollment({ status: "COMPLETED" }) }, [USER_ID, validFileInput]],
    ["enrollment dropped",     { enrollment: enrollment({ status: "DROPPED" }) },   [USER_ID, validFileInput]],
    ["task not found",         { task: null },                                [USER_ID, validFileInput]],
    ["task inactive",          { task: task({ status: "CLOSED" }) },          [USER_ID, validFileInput]],
    ["deadline passed",        { task: task({ deadline: PAST }) },            [USER_ID, validFileInput]],
    ["file_url missing",       {},                                             [USER_ID, { enrollment_id: ENR_ID }]],
    ["invalid file path",      {},                                             [USER_ID, { enrollment_id: ENR_ID, file_url: "https://bad/path.jpg" }]],
    ["duplicate submission",   { existing: { id: "s", enrollment_id: ENR_ID, file_url: null, link_url: null, form_data: null, notes: null, status: "PENDING", submitted_at: new Date().toISOString() } }, [USER_ID, validFileInput]],
  ];

  cases.forEach(([label, buildOpts, submitArgs]) => {
    test(`${label} → save() NOT called`, async () => {
      const { service, subRepo } = build(buildOpts);
      await service.submit(...submitArgs);
      expect(subRepo.save).not.toHaveBeenCalled();
    });
  });
});
