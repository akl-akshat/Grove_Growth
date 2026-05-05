/**
 * integrationTesting/backend/__tests__/review.integration.test.ts
 *
 * ══════════════════════════════════════════════════════════════════
 * INTEGRATION TESTS — Admin Approval / Rejection Flow
 * ══════════════════════════════════════════════════════════════════
 *
 * Calls the REAL Supabase RPC: review_submission_atomic()
 * Source: supabase/migrations/005_atomic_operations.sql
 *
 * The RPC atomically:
 *   1. Validates action ∈ {APPROVED, REJECTED}
 *   2. Verifies reviewer has role = ADMIN
 *   3. Locks submission row (FOR UPDATE — double-review prevention)
 *   4. Guards submission.status = PENDING
 *   5. On APPROVE + points_reward > 0:
 *        - Calls award_points(student, amount, TASK_REWARD, ..., submission_id)
 *        - Marks enrollment COMPLETED
 *   6. On REJECT:
 *        - No points, no enrollment update
 *   7. Updates submission: status, reviewed_by, reviewed_at, review_notes
 *
 * DB tables validated across all tests:
 *   submission        → status, reviewed_by, reviewed_at, review_notes
 *   users             → cached_points (incremented on APPROVE)
 *   points_transaction → type, amount, user_id, reference_id (created on APPROVE)
 *   enrollment        → status (COMPLETED on APPROVE)
 *
 * Lifecycle:
 *   beforeAll  – create admin + student users
 *   beforeEach – seed campaign → task → enrollment → submission (PENDING)
 *   afterEach  – delete submissions, enrollments, tasks, campaigns
 *                delete points_transactions seeded during test
 *   afterAll   – delete auth users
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
if (SKIP) console.warn("\n⏭️  SKIPPING review integration tests — .env.test not found.\n");

// ════════════════════════════════════════════════════════════════
// SEED HELPER — submission
// ════════════════════════════════════════════════════════════════

async function seedSubmission(
  svc: SupabaseClient,
  enrollmentId: string,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const { data, error } = await svc
    .from("submission")
    .insert({
      enrollment_id: enrollmentId,
      status:        "PENDING",
      form_data:     "Test proof content",
      file_url:      null,
      link_url:      null,
      notes:         null,
      ...overrides,
    })
    .select("id")
    .single();

  if (error) throw new Error(`seedSubmission failed: ${error.message}`);
  return data.id as string;
}

// ════════════════════════════════════════════════════════════════
// HELPER — call review_submission_atomic RPC
// ════════════════════════════════════════════════════════════════

async function callReview(
  svc: SupabaseClient,
  opts: {
    submission_id:  string;
    admin_id:       string;
    action:         "APPROVED" | "REJECTED";
    review_notes?:  string;
  },
): Promise<{ data: any; error: any }> {
  return svc.rpc("review_submission_atomic", {
    p_submission_id: opts.submission_id,
    p_admin_id:      opts.admin_id,
    p_action:        opts.action,
    p_review_notes:  opts.review_notes ?? null,
  });
}

// ════════════════════════════════════════════════════════════════
// SUITE
// ════════════════════════════════════════════════════════════════

maybeDescribe("REVIEW Integration — Admin Approval / Rejection Flow", () => {
  let svc:          SupabaseClient;
  let studentEmail: string;
  let studentId:    string;
  let adminEmail:   string;
  let adminId:      string;
  let campaignId:   string;
  let taskId:       string;
  let enrollmentId: string;
  let submissionId: string;

  const POINTS_REWARD = 150;

  // ── One-time user setup ──────────────────────────────────────

  beforeAll(async () => {
    svc          = getServiceClient();
    studentEmail = uniqueEmail("review-student");
    adminEmail   = uniqueEmail("review-admin");

    const { data: s } = await getAnonClient().auth.signUp({
      email: studentEmail, password: VALID_PASSWORD,
      options: { data: { full_name: "Review Student" } },
    });
    studentId = s.user!.id;

    const { data: a } = await getAnonClient().auth.signUp({
      email: adminEmail, password: VALID_PASSWORD,
      options: { data: { full_name: "Review Admin" } },
    });
    adminId = a.user!.id;

    await svc.from("users").update({ role: "ADMIN" }).eq("id", adminId);
    await verifyUser(svc, studentId);

    // Start student with known point total
    await svc.from("users").update({ cached_points: 0, cached_xp: 0 }).eq("id", studentId);
  });

  afterAll(async () => {
    await cleanupUser(svc, studentEmail);
    await cleanupUser(svc, adminEmail);
  });

  // ── Per-test: fresh campaign → task → enrollment → submission ─

  beforeEach(async () => {
    campaignId   = await seedCampaign(svc, adminId, { status: "ACTIVE" });
    taskId       = await seedTask(svc, campaignId, adminId, {
      status:          "ACTIVE",
      submission_type: "TEXT",
      points_reward:   POINTS_REWARD,
    });
    enrollmentId = await seedEnrollment(svc, studentId, taskId);
    submissionId = await seedSubmission(svc, enrollmentId);

    // Reset student points before each test
    await svc.from("users").update({ cached_points: 0, cached_xp: 0 }).eq("id", studentId);
    // Clean leftover transactions
    await svc.from("points_transaction").delete().eq("user_id", studentId);
  });

  afterEach(async () => {
    await svc.from("points_transaction").delete().eq("user_id", studentId);
    await svc.from("submission").delete().eq("id", submissionId);
    await cleanupCampaign(svc, campaignId);
  });

  // ════════════════════════════════════════════════════════════
  // 1. APPROVE — submission status
  // ════════════════════════════════════════════════════════════

  describe("APPROVE — Submission status", () => {
    test("RPC returns success = true", async () => {
      const { data, error } = await callReview(svc, {
        submission_id: submissionId, admin_id: adminId, action: "APPROVED",
      });
      expect(error).toBeNull();
      expect(data?.success).toBe(true);
    });

    test("submission.status updated to APPROVED in DB", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });
      const { data } = await svc
        .from("submission").select("status").eq("id", submissionId).single();
      expect(data?.status).toBe("APPROVED");
    });

    test("submission.reviewed_by = adminId", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });
      const { data } = await svc
        .from("submission").select("reviewed_by").eq("id", submissionId).single();
      expect(data?.reviewed_by).toBe(adminId);
    });

    test("submission.reviewed_at is a valid ISO timestamp", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });
      const { data } = await svc
        .from("submission").select("reviewed_at").eq("id", submissionId).single();
      expect(data?.reviewed_at).toBeTruthy();
      expect(new Date(data?.reviewed_at).getFullYear()).toBeGreaterThan(2020);
    });

    test("review_notes stored on APPROVE", async () => {
      await callReview(svc, {
        submission_id: submissionId, admin_id: adminId,
        action: "APPROVED", review_notes: "Excellent work!",
      });
      const { data } = await svc
        .from("submission").select("review_notes").eq("id", submissionId).single();
      expect(data?.review_notes).toBe("Excellent work!");
    });

    test("review_notes null when not provided", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });
      const { data } = await svc
        .from("submission").select("review_notes").eq("id", submissionId).single();
      expect(data?.review_notes).toBeNull();
    });
  });

  // ════════════════════════════════════════════════════════════
  // 2. APPROVE — Points awarded
  // ════════════════════════════════════════════════════════════

  describe("APPROVE — Points added to user", () => {
    test("RPC returns correct points_awarded value", async () => {
      const { data } = await callReview(svc, {
        submission_id: submissionId, admin_id: adminId, action: "APPROVED",
      });
      expect(data?.points_awarded).toBe(POINTS_REWARD);
    });

    test("user.cached_points incremented by task.points_reward", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });
      const { data } = await svc
        .from("users").select("cached_points").eq("id", studentId).single();
      expect(data?.cached_points).toBe(POINTS_REWARD);
    });

    test("cached_points adds to existing balance (not replace)", async () => {
      // Pre-seed 50 existing points
      await svc.from("users").update({ cached_points: 50 }).eq("id", studentId);
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });
      const { data } = await svc
        .from("users").select("cached_points").eq("id", studentId).single();
      expect(data?.cached_points).toBe(50 + POINTS_REWARD);
    });

    test("task with points_reward = 0 → cached_points unchanged", async () => {
      const zeroTask   = await seedTask(svc, campaignId, adminId, {
        status: "ACTIVE", submission_type: "TEXT", points_reward: 0,
      });
      const zeroEnroll = await seedEnrollment(svc, studentId, zeroTask);
      const zeroSub    = await seedSubmission(svc, zeroEnroll);

      await callReview(svc, { submission_id: zeroSub, admin_id: adminId, action: "APPROVED" });

      const { data } = await svc
        .from("users").select("cached_points").eq("id", studentId).single();
      expect(data?.cached_points).toBe(0); // unchanged

      await svc.from("submission").delete().eq("id", zeroSub);
      await svc.from("enrollment").delete().eq("id", zeroEnroll);
      await svc.from("task").delete().eq("id", zeroTask);
    });
  });

  // ════════════════════════════════════════════════════════════
  // 3. APPROVE — PointsTransaction created
  // ════════════════════════════════════════════════════════════

  describe("APPROVE — PointsTransaction created", () => {
    test("exactly one points_transaction row created on APPROVE", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });
      const { count } = await svc
        .from("points_transaction")
        .select("id", { count: "exact", head: true })
        .eq("user_id", studentId);
      expect(count).toBe(1);
    });

    test("transaction type = TASK_REWARD", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });
      const { data } = await svc
        .from("points_transaction")
        .select("type")
        .eq("user_id", studentId)
        .single();
      expect(data?.type).toBe("TASK_REWARD");
    });

    test("transaction amount = task.points_reward", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });
      const { data } = await svc
        .from("points_transaction")
        .select("amount")
        .eq("user_id", studentId)
        .single();
      expect(data?.amount).toBe(POINTS_REWARD);
    });

    test("transaction reference_id = submission_id", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });
      const { data } = await svc
        .from("points_transaction")
        .select("reference_id, reference_type")
        .eq("user_id", studentId)
        .single();
      expect(data?.reference_id).toBe(submissionId);
      expect(data?.reference_type).toBe("submission");
    });

    test("transaction user_id = studentId", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });
      const { data } = await svc
        .from("points_transaction")
        .select("user_id")
        .eq("user_id", studentId)
        .single();
      expect(data?.user_id).toBe(studentId);
    });

    test("task with points_reward = 0 → NO points_transaction row", async () => {
      const zeroTask   = await seedTask(svc, campaignId, adminId, {
        status: "ACTIVE", submission_type: "TEXT", points_reward: 0,
      });
      const zeroEnroll = await seedEnrollment(svc, studentId, zeroTask);
      const zeroSub    = await seedSubmission(svc, zeroEnroll);

      await callReview(svc, { submission_id: zeroSub, admin_id: adminId, action: "APPROVED" });

      const { count } = await svc
        .from("points_transaction")
        .select("id", { count: "exact", head: true })
        .eq("user_id", studentId);
      expect(count).toBe(0);

      await svc.from("submission").delete().eq("id", zeroSub);
      await svc.from("enrollment").delete().eq("id", zeroEnroll);
      await svc.from("task").delete().eq("id", zeroTask);
    });
  });

  // ════════════════════════════════════════════════════════════
  // 4. APPROVE — Enrollment marked COMPLETED
  // ════════════════════════════════════════════════════════════

  describe("APPROVE — Enrollment status", () => {
    test("enrollment.status = COMPLETED after APPROVE", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });
      const { data } = await svc
        .from("enrollment").select("status").eq("id", enrollmentId).single();
      expect(data?.status).toBe("COMPLETED");
    });

    test("enrollment.completed_at is set after APPROVE", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });
      const { data } = await svc
        .from("enrollment").select("completed_at").eq("id", enrollmentId).single();
      expect(data?.completed_at).toBeTruthy();
    });
  });

  // ════════════════════════════════════════════════════════════
  // 5. REJECT — submission status
  // ════════════════════════════════════════════════════════════

  describe("REJECT — Submission status", () => {
    test("RPC returns success = true on REJECT", async () => {
      const { data, error } = await callReview(svc, {
        submission_id: submissionId, admin_id: adminId, action: "REJECTED",
      });
      expect(error).toBeNull();
      expect(data?.success).toBe(true);
    });

    test("submission.status updated to REJECTED in DB", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "REJECTED" });
      const { data } = await svc
        .from("submission").select("status").eq("id", submissionId).single();
      expect(data?.status).toBe("REJECTED");
    });

    test("review_notes stored on REJECT", async () => {
      await callReview(svc, {
        submission_id: submissionId, admin_id: adminId,
        action: "REJECTED", review_notes: "Missing evidence",
      });
      const { data } = await svc
        .from("submission").select("review_notes").eq("id", submissionId).single();
      expect(data?.review_notes).toBe("Missing evidence");
    });

    test("reviewed_by = adminId on REJECT", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "REJECTED" });
      const { data } = await svc
        .from("submission").select("reviewed_by").eq("id", submissionId).single();
      expect(data?.reviewed_by).toBe(adminId);
    });
  });

  // ════════════════════════════════════════════════════════════
  // 6. REJECT — No points awarded
  // ════════════════════════════════════════════════════════════

  describe("REJECT — Points NOT added", () => {
    test("RPC returns points_awarded = 0 on REJECT", async () => {
      const { data } = await callReview(svc, {
        submission_id: submissionId, admin_id: adminId, action: "REJECTED",
      });
      expect(data?.points_awarded).toBe(0);
    });

    test("user.cached_points unchanged after REJECT", async () => {
      await svc.from("users").update({ cached_points: 100 }).eq("id", studentId);
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "REJECTED" });
      const { data } = await svc
        .from("users").select("cached_points").eq("id", studentId).single();
      expect(data?.cached_points).toBe(100); // unchanged
    });

    test("NO points_transaction row created on REJECT", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "REJECTED" });
      const { count } = await svc
        .from("points_transaction")
        .select("id", { count: "exact", head: true })
        .eq("user_id", studentId);
      expect(count).toBe(0);
    });

    test("enrollment.status remains ENROLLED (not COMPLETED) on REJECT", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "REJECTED" });
      const { data } = await svc
        .from("enrollment").select("status").eq("id", enrollmentId).single();
      expect(data?.status).toBe("ENROLLED");
    });
  });

  // ════════════════════════════════════════════════════════════
  // 7. Double-review prevention
  // ════════════════════════════════════════════════════════════

  describe("Double-review prevention", () => {
    test("approving an already-APPROVED submission → RPC returns error", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });
      const { data, error } = await callReview(svc, {
        submission_id: submissionId, admin_id: adminId, action: "APPROVED",
      });
      // RPC raises an exception → error is non-null OR data.success is false
      const blocked = error !== null || data?.success === false;
      expect(blocked).toBe(true);
    });

    test("rejecting an already-APPROVED submission → blocked", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });
      const { error } = await callReview(svc, {
        submission_id: submissionId, admin_id: adminId, action: "REJECTED",
      });
      expect(error).not.toBeNull();
    });

    test("approving already-REJECTED submission → blocked", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "REJECTED" });
      const { error } = await callReview(svc, {
        submission_id: submissionId, admin_id: adminId, action: "APPROVED",
      });
      expect(error).not.toBeNull();
    });

    test("double-approve: points_transaction count stays 1 (not 2)", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" }); // blocked
      const { count } = await svc
        .from("points_transaction")
        .select("id", { count: "exact", head: true })
        .eq("user_id", studentId);
      expect(count).toBe(1); // only one transaction
    });

    test("double-approve: cached_points incremented only once", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" }); // blocked
      const { data } = await svc
        .from("users").select("cached_points").eq("id", studentId).single();
      expect(data?.cached_points).toBe(POINTS_REWARD); // not 2x
    });
  });

  // ════════════════════════════════════════════════════════════
  // 8. Admin role enforcement
  // ════════════════════════════════════════════════════════════

  describe("Admin role enforcement", () => {
    test("non-admin (student) attempting review → RPC error", async () => {
      const { error } = await callReview(svc, {
        submission_id: submissionId,
        admin_id:      studentId,   // student, not admin
        action:        "APPROVED",
      });
      expect(error).not.toBeNull();
    });

    test("student review attempt → submission.status remains PENDING", async () => {
      await callReview(svc, {
        submission_id: submissionId,
        admin_id:      studentId,
        action:        "APPROVED",
      });
      const { data } = await svc
        .from("submission").select("status").eq("id", submissionId).single();
      expect(data?.status).toBe("PENDING");
    });

    test("student review attempt → no points_transaction created", async () => {
      await callReview(svc, {
        submission_id: submissionId, admin_id: studentId, action: "APPROVED",
      });
      const { count } = await svc
        .from("points_transaction")
        .select("id", { count: "exact", head: true })
        .eq("user_id", studentId);
      expect(count).toBe(0);
    });
  });

  // ════════════════════════════════════════════════════════════
  // 9. Cross-table atomicity
  // ════════════════════════════════════════════════════════════

  describe("Cross-table atomicity", () => {
    test("APPROVE updates all 3 tables in one call: submission, users, points_transaction", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "APPROVED" });

      const [{ data: sub }, { data: user }, { count: txCount }] = await Promise.all([
        svc.from("submission").select("status").eq("id", submissionId).single(),
        svc.from("users").select("cached_points").eq("id", studentId).single(),
        svc.from("points_transaction").select("id", { count: "exact", head: true }).eq("user_id", studentId),
      ]);

      expect(sub?.status).toBe("APPROVED");
      expect(user?.cached_points).toBe(POINTS_REWARD);
      expect(txCount).toBe(1);
    });

    test("REJECT: submission REJECTED, points 0, no tx — all consistent", async () => {
      await callReview(svc, { submission_id: submissionId, admin_id: adminId, action: "REJECTED" });

      const [{ data: sub }, { data: user }, { count: txCount }] = await Promise.all([
        svc.from("submission").select("status").eq("id", submissionId).single(),
        svc.from("users").select("cached_points").eq("id", studentId).single(),
        svc.from("points_transaction").select("id", { count: "exact", head: true }).eq("user_id", studentId),
      ]);

      expect(sub?.status).toBe("REJECTED");
      expect(user?.cached_points).toBe(0);
      expect(txCount).toBe(0);
    });
  });
});
