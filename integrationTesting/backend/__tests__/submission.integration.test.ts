/**
 * integrationTesting/backend/__tests__/submission.integration.test.ts
 *
 * INTEGRATION TESTS — Enroll → Submit Flow
 * Mirrors the guard sequence in supabase/functions/submit-task/index.ts
 *
 * Guard order (mirrored exactly):
 *   1. enrollment_id required
 *   2. enrollment exists + belongs to user
 *   3. enrollment status not COMPLETED or DROPPED
 *   4. task ACTIVE + deadline not passed
 *   5. submission_type field match (FILE→file_url, URL→link_url, TEXT/FORM→form_data)
 *   6. FILE: storage path contains {user_id}/{enrollment_id}/
 *   7. partial unique index uq_submission_pending_or_approved (23505)
 *
 * Validation:
 *   - submission row stored in DB
 *   - linked to correct enrollment_id
 *   - status = PENDING
 *   - correct type field populated; others null
 */

import { SupabaseClient } from "@supabase/supabase-js";
import { getServiceClient, getAnonClient, hasCredentials } from "../../setup/supabaseClients";
import { uniqueEmail, VALID_PASSWORD, cleanupUser } from "../../setup/testHelpers";
import {
  seedCampaign, seedTask, seedEnrollment,
  verifyUser, cleanupCampaign,
} from "../../setup/seedHelpers";

// ════════════════════════════════════════════════════════════════
// SKIP GUARD
// ════════════════════════════════════════════════════════════════

const SKIP = !hasCredentials();
const maybeDescribe = SKIP ? describe.skip : describe;
if (SKIP) console.warn("\n⏭️  SKIPPING submission integration tests — .env.test not found.\n");

// ════════════════════════════════════════════════════════════════
// HELPER — mirrors submit-task/index.ts guard sequence
// ════════════════════════════════════════════════════════════════

function validateStoragePath(fileUrl: string, userId: string, enrollmentId: string) {
  const parts = fileUrl.split("/");
  const uidIdx = parts.indexOf(userId);
  if (uidIdx === -1)                        return { valid: false, reason: "missing userId in path" };
  if (parts[uidIdx + 1] !== enrollmentId)   return { valid: false, reason: "enrollmentId must follow userId" };
  if (!fileUrl.includes("submissions"))     return { valid: false, reason: "must be in submissions bucket" };
  return { valid: true };
}

interface SubmitInput {
  enrollment_id: string;
  file_url?:  string;
  link_url?:  string;
  form_data?: string;
  notes?:     string;
}

async function attemptSubmit(
  svc: SupabaseClient,
  userId: string,
  input: SubmitInput,
): Promise<{ ok: true; submissionId: string } | { ok: false; reason: string }> {

  if (!input.enrollment_id) return { ok: false, reason: "MISSING_ENROLLMENT_ID" };

  // Guard 1: enrollment existence + ownership
  const { data: enrollment } = await svc
    .from("enrollment")
    .select("id, user_id, task_id, status")
    .eq("id", input.enrollment_id)
    .single();

  if (!enrollment)                         return { ok: false, reason: "ENROLLMENT_NOT_FOUND" };
  if (enrollment.user_id !== userId)       return { ok: false, reason: "FORBIDDEN" };
  if (enrollment.status === "COMPLETED")   return { ok: false, reason: "TASK_COMPLETED" };
  if (enrollment.status === "DROPPED")     return { ok: false, reason: "ENROLLMENT_DROPPED" };

  // Guard 2: task active + deadline
  const { data: task } = await svc
    .from("task")
    .select("id, status, deadline, submission_type")
    .eq("id", enrollment.task_id)
    .single();

  if (!task)                     return { ok: false, reason: "TASK_NOT_FOUND" };
  if (task.status !== "ACTIVE")  return { ok: false, reason: "TASK_NOT_ACTIVE" };
  if (task.deadline && new Date(task.deadline) < new Date()) return { ok: false, reason: "DEADLINE_PASSED" };

  // Guard 3: type field match
  const subType: string = task.submission_type;
  if (subType === "FILE" && !input.file_url)  return { ok: false, reason: "FILE_URL_REQUIRED" };
  if (subType === "LINK" && !input.link_url)  return { ok: false, reason: "LINK_URL_REQUIRED" };
  if (subType === "TEXT" && !input.form_data) return { ok: false, reason: "FORM_DATA_REQUIRED" };

  // Guard 4: storage path for FILE
  if (subType === "FILE" && input.file_url) {
    const check = validateStoragePath(input.file_url, userId, input.enrollment_id);
    if (!check.valid) return { ok: false, reason: `INVALID_PATH: ${check.reason}` };
  }

  // Insert
  const payload = {
    enrollment_id: input.enrollment_id,
    notes:         input.notes   ?? null,
    status:        "PENDING",
    file_url:      subType === "FILE" ? input.file_url  : null,
    link_url:      subType === "LINK" ? input.link_url  : null,
    form_data:     subType === "TEXT" ? input.form_data : null,
  };

  const { data: submission, error } = await svc
    .from("submission")
    .insert(payload)
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") return { ok: false, reason: "DUPLICATE_SUBMISSION" };
    throw error;
  }

  return { ok: true, submissionId: submission.id as string };
}

// ════════════════════════════════════════════════════════════════
// SUITE
// ════════════════════════════════════════════════════════════════

maybeDescribe("SUBMISSION Integration — Enroll → Submit Flow", () => {
  let svc:          SupabaseClient;
  let studentEmail: string;
  let studentId:    string;
  let adminEmail:   string;
  let adminId:      string;
  let campaignId:   string;
  let taskId:       string;
  let enrollmentId: string;

  beforeAll(async () => {
    svc          = getServiceClient();
    studentEmail = uniqueEmail("submitter");
    adminEmail   = uniqueEmail("sub-admin");

    const { data: s } = await getAnonClient().auth.signUp({
      email: studentEmail, password: VALID_PASSWORD,
      options: { data: { full_name: "Submit Student" } },
    });
    studentId = s.user!.id;

    const { data: a } = await getAnonClient().auth.signUp({
      email: adminEmail, password: VALID_PASSWORD,
      options: { data: { full_name: "Submit Admin" } },
    });
    adminId = a.user!.id;
    await svc.from("users").update({ role: "ADMIN" }).eq("id", adminId);
    await verifyUser(svc, studentId);
  });

  afterAll(async () => {
    await cleanupUser(svc, studentEmail);
    await cleanupUser(svc, adminEmail);
  });

  beforeEach(async () => {
    campaignId   = await seedCampaign(svc, adminId, { status: "ACTIVE" });
    taskId       = await seedTask(svc, campaignId, adminId, {
      status:          "ACTIVE",
      submission_type: "TEXT",
    });
    enrollmentId = await seedEnrollment(svc, studentId, taskId);
  });

  afterEach(async () => {
    // Delete submissions first, then cascade via campaign cleanup
    await svc.from("submission").delete().eq("enrollment_id", enrollmentId);
    await cleanupCampaign(svc, campaignId);
  });

  // ── 1. Successful submission ─────────────────────────────────

  describe("Successful submission", () => {
    test("TEXT task: valid form_data → ok: true", async () => {
      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: enrollmentId,
        form_data:     "My completed work notes",
      });
      expect(res.ok).toBe(true);
    });

    test("returns a non-empty submissionId", async () => {
      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: enrollmentId, form_data: "proof text",
      });
      expect((res as any).submissionId).toBeTruthy();
    });

    test("submission row stored in DB", async () => {
      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: enrollmentId, form_data: "proof text",
      });
      const { data } = await svc
        .from("submission").select("id").eq("id", (res as any).submissionId).single();
      expect(data).not.toBeNull();
    });

    test("submission linked to correct enrollment_id", async () => {
      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: enrollmentId, form_data: "proof",
      });
      const { data } = await svc
        .from("submission").select("enrollment_id").eq("id", (res as any).submissionId).single();
      expect(data?.enrollment_id).toBe(enrollmentId);
    });

    test("status = PENDING", async () => {
      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: enrollmentId, form_data: "proof",
      });
      const { data } = await svc
        .from("submission").select("status").eq("id", (res as any).submissionId).single();
      expect(data?.status).toBe("PENDING");
    });

    test("form_data stored; file_url and link_url are null", async () => {
      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: enrollmentId, form_data: "my answer",
      });
      const { data } = await svc
        .from("submission")
        .select("form_data, file_url, link_url")
        .eq("id", (res as any).submissionId)
        .single();
      expect(data?.form_data).toBe("my answer");
      expect(data?.file_url).toBeNull();
      expect(data?.link_url).toBeNull();
    });

    test("notes stored when provided", async () => {
      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: enrollmentId,
        form_data: "work",
        notes: "Please review carefully",
      });
      const { data } = await svc
        .from("submission").select("notes").eq("id", (res as any).submissionId).single();
      expect(data?.notes).toBe("Please review carefully");
    });

    test("URL task: valid link_url → ok: true", async () => {
      const urlTask   = await seedTask(svc, campaignId, adminId, { status: "ACTIVE", submission_type: "LINK" });
      const urlEnroll = await seedEnrollment(svc, studentId, urlTask);

      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: urlEnroll,
        link_url:      "https://github.com/student/proof",
      });
      expect(res.ok).toBe(true);

      await svc.from("submission").delete().eq("enrollment_id", urlEnroll);
      await svc.from("enrollment").delete().eq("id", urlEnroll);
      await svc.from("task").delete().eq("id", urlTask);
    });

    test("FILE task: valid storage path → ok: true", async () => {
      const fileTask   = await seedTask(svc, campaignId, adminId, { status: "ACTIVE", submission_type: "FILE" });
      const fileEnroll = await seedEnrollment(svc, studentId, fileTask);

      // Correct path: submissions/{userId}/{enrollmentId}/file.pdf
      const fileUrl = `https://abc.supabase.co/storage/v1/object/public/submissions/${studentId}/${fileEnroll}/proof.pdf`;

      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: fileEnroll,
        file_url:      fileUrl,
      });
      expect(res.ok).toBe(true);

      await svc.from("submission").delete().eq("enrollment_id", fileEnroll);
      await svc.from("enrollment").delete().eq("id", fileEnroll);
      await svc.from("task").delete().eq("id", fileTask);
    });
  });

  // ── 2. Submission without enrollment ────────────────────────

  describe("Submission without enrollment", () => {
    test("missing enrollment_id → MISSING_ENROLLMENT_ID", async () => {
      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: "",
        form_data: "proof",
      });
      expect(res.ok).toBe(false);
      expect((res as any).reason).toBe("MISSING_ENROLLMENT_ID");
    });

    test("non-existent enrollment_id → ENROLLMENT_NOT_FOUND", async () => {
      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: "00000000-0000-0000-0000-000000000000",
        form_data: "proof",
      });
      expect(res.ok).toBe(false);
      expect((res as any).reason).toBe("ENROLLMENT_NOT_FOUND");
    });

    test("enrollment owned by another user → FORBIDDEN", async () => {
      // Admin creates their own enrollment
      await verifyUser(svc, adminId);
      const adminEnrollId = await seedEnrollment(svc, adminId, taskId);

      // Student tries to submit against admin's enrollment
      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: adminEnrollId, form_data: "hijack attempt",
      });
      expect(res.ok).toBe(false);
      expect((res as any).reason).toBe("FORBIDDEN");

      await svc.from("enrollment").delete().eq("id", adminEnrollId);
    });

    test("enrollment = COMPLETED → TASK_COMPLETED", async () => {
      // Mark enrollment as COMPLETED
      await svc.from("enrollment").update({ status: "COMPLETED" }).eq("id", enrollmentId);
      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: enrollmentId, form_data: "proof",
      });
      expect(res.ok).toBe(false);
      expect((res as any).reason).toBe("TASK_COMPLETED");
    });

    test("enrollment = DROPPED → ENROLLMENT_DROPPED", async () => {
      await svc.from("enrollment").update({ status: "DROPPED" }).eq("id", enrollmentId);
      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: enrollmentId, form_data: "proof",
      });
      expect(res.ok).toBe(false);
      expect((res as any).reason).toBe("ENROLLMENT_DROPPED");
    });

    test("failed submission leaves NO row in submission table", async () => {
      await attemptSubmit(svc, studentId, {
        enrollment_id: "00000000-0000-0000-0000-000000000000",
        form_data: "proof",
      });
      const { count } = await svc
        .from("submission")
        .select("id", { count: "exact", head: true })
        .eq("enrollment_id", "00000000-0000-0000-0000-000000000000");
      expect(count).toBe(0);
    });
  });

  // ── 3. Invalid file / URL ────────────────────────────────────

  describe("Invalid file / URL validation", () => {
    test("FILE task: missing file_url → FILE_URL_REQUIRED", async () => {
      const fileTask   = await seedTask(svc, campaignId, adminId, { status: "ACTIVE", submission_type: "FILE" });
      const fileEnroll = await seedEnrollment(svc, studentId, fileTask);

      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: fileEnroll,
        // file_url omitted
      });
      expect(res.ok).toBe(false);
      expect((res as any).reason).toBe("FILE_URL_REQUIRED");

      await svc.from("enrollment").delete().eq("id", fileEnroll);
      await svc.from("task").delete().eq("id", fileTask);
    });

    test("FILE task: path missing userId → INVALID_PATH", async () => {
      const fileTask   = await seedTask(svc, campaignId, adminId, { status: "ACTIVE", submission_type: "FILE" });
      const fileEnroll = await seedEnrollment(svc, studentId, fileTask);

      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: fileEnroll,
        file_url: `https://abc.supabase.co/storage/v1/object/public/submissions/other-user/${fileEnroll}/proof.pdf`,
      });
      expect(res.ok).toBe(false);
      expect((res as any).reason).toContain("INVALID_PATH");

      await svc.from("enrollment").delete().eq("id", fileEnroll);
      await svc.from("task").delete().eq("id", fileTask);
    });

    test("FILE task: path missing enrollmentId after userId → INVALID_PATH", async () => {
      const fileTask   = await seedTask(svc, campaignId, adminId, { status: "ACTIVE", submission_type: "FILE" });
      const fileEnroll = await seedEnrollment(svc, studentId, fileTask);

      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: fileEnroll,
        // enrollmentId missing from path — wrong enrollment id in path
        file_url: `https://abc.supabase.co/storage/v1/object/public/submissions/${studentId}/wrong-enroll-id/proof.pdf`,
      });
      expect(res.ok).toBe(false);
      expect((res as any).reason).toContain("INVALID_PATH");

      await svc.from("enrollment").delete().eq("id", fileEnroll);
      await svc.from("task").delete().eq("id", fileTask);
    });

    test("FILE task: path not in submissions bucket → INVALID_PATH", async () => {
      const fileTask   = await seedTask(svc, campaignId, adminId, { status: "ACTIVE", submission_type: "FILE" });
      const fileEnroll = await seedEnrollment(svc, studentId, fileTask);

      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: fileEnroll,
        file_url: `https://abc.supabase.co/storage/v1/object/public/avatars/${studentId}/${fileEnroll}/proof.pdf`,
      });
      expect(res.ok).toBe(false);
      expect((res as any).reason).toContain("INVALID_PATH");

      await svc.from("enrollment").delete().eq("id", fileEnroll);
      await svc.from("task").delete().eq("id", fileTask);
    });

    test("URL task: missing link_url → LINK_URL_REQUIRED", async () => {
      const urlTask   = await seedTask(svc, campaignId, adminId, { status: "ACTIVE", submission_type: "LINK" });
      const urlEnroll = await seedEnrollment(svc, studentId, urlTask);

      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: urlEnroll,
        // link_url omitted
      });
      expect(res.ok).toBe(false);
      expect((res as any).reason).toBe("LINK_URL_REQUIRED");

      await svc.from("enrollment").delete().eq("id", urlEnroll);
      await svc.from("task").delete().eq("id", urlTask);
    });

    test("TEXT task: missing form_data → FORM_DATA_REQUIRED", async () => {
      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: enrollmentId,
        // form_data omitted
      });
      expect(res.ok).toBe(false);
      expect((res as any).reason).toBe("FORM_DATA_REQUIRED");
    });

    test("past deadline → DEADLINE_PASSED, no row in DB", async () => {
      const pastTask   = await seedTask(svc, campaignId, adminId, {
        status: "ACTIVE", deadline: "2020-01-01T00:00:00Z", submission_type: "TEXT",
      });
      const pastEnroll = await seedEnrollment(svc, studentId, pastTask);

      const res = await attemptSubmit(svc, studentId, {
        enrollment_id: pastEnroll, form_data: "late proof",
      });
      expect(res.ok).toBe(false);
      expect((res as any).reason).toBe("DEADLINE_PASSED");

      const { count } = await svc
        .from("submission")
        .select("id", { count: "exact", head: true })
        .eq("enrollment_id", pastEnroll);
      expect(count).toBe(0);

      await svc.from("enrollment").delete().eq("id", pastEnroll);
      await svc.from("task").delete().eq("id", pastTask);
    });
  });

  // ── 4. Duplicate submission (unique index) ───────────────────

  describe("Duplicate submission — partial unique index", () => {
    test("second submission for same enrollment → DUPLICATE_SUBMISSION", async () => {
      await attemptSubmit(svc, studentId, { enrollment_id: enrollmentId, form_data: "first" });
      const res = await attemptSubmit(svc, studentId, { enrollment_id: enrollmentId, form_data: "second" });
      expect(res.ok).toBe(false);
      expect((res as any).reason).toBe("DUPLICATE_SUBMISSION");
    });

    test("direct insert duplicate → error code 23505", async () => {
      // Insert first
      await svc.from("submission").insert({
        enrollment_id: enrollmentId, form_data: "first", status: "PENDING",
        file_url: null, link_url: null,
      });
      // Insert second (same enrollment, still PENDING)
      const { error } = await svc.from("submission").insert({
        enrollment_id: enrollmentId, form_data: "second", status: "PENDING",
        file_url: null, link_url: null,
      });
      expect(error).not.toBeNull();
      expect(error?.code).toBe("23505");
    });

    test("only one submission row exists after duplicate attempt", async () => {
      await attemptSubmit(svc, studentId, { enrollment_id: enrollmentId, form_data: "first" });
      await attemptSubmit(svc, studentId, { enrollment_id: enrollmentId, form_data: "second" });

      const { count } = await svc
        .from("submission")
        .select("id", { count: "exact", head: true })
        .eq("enrollment_id", enrollmentId);
      expect(count).toBe(1);
    });
  });

  // ── 5. DB row assertions ─────────────────────────────────────

  describe("DB row assertions", () => {
    test("submission row has non-null submitted_at timestamp", async () => {
      const res = await attemptSubmit(svc, studentId, { enrollment_id: enrollmentId, form_data: "proof" });
      const { data } = await svc
        .from("submission").select("submitted_at").eq("id", (res as any).submissionId).single();
      expect(data?.submitted_at).toBeTruthy();
    });

    test("exactly one submission row after one successful submit", async () => {
      await attemptSubmit(svc, studentId, { enrollment_id: enrollmentId, form_data: "proof" });
      const { count } = await svc
        .from("submission")
        .select("id", { count: "exact", head: true })
        .eq("enrollment_id", enrollmentId);
      expect(count).toBe(1);
    });
  });
});
