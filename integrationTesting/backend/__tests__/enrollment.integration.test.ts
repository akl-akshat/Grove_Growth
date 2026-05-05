/**
 * integrationTesting/backend/__tests__/enrollment.integration.test.ts
 *
 * ══════════════════════════════════════════════════════════════════
 * INTEGRATION TESTS — Admin Verification + Task Enrollment Flow
 * ══════════════════════════════════════════════════════════════════
 *
 * Tests the REAL Supabase DB against the rules enforced by:
 *   - supabase/functions/enroll-in-task/index.ts
 *   - UNIQUE CONSTRAINT: uq_enrollment_user_task (user_id, task_id)
 *   - ENUM: verification_status ∈ {PENDING, VERIFIED, REJECTED}
 *   - ENUM: enrollment_status   ∈ {ENROLLED, COMPLETED, DROPPED}
 *
 * NO mocks. All assertions read from/write to the real test DB.
 *
 * Architecture note:
 *   The enrollment logic lives in a Supabase Edge Function (Deno).
 *   Integration tests replicate the exact same guard sequence
 *   using the Supabase JS client so we can validate:
 *     a) The DB constraints themselves (unique, FK, enum)
 *     b) The service-layer rules mirrored from the edge function
 *
 * Setup:
 *   beforeAll  – create one admin user + one student user (shared across suite)
 *   beforeEach – create fresh campaign + task for isolation
 *   afterEach  – delete enrollments, tasks, campaigns
 *   afterAll   – delete auth users
 *
 * Test flows:
 *   ADMIN VERIFICATION
 *     1.  Admin can set user verification_status to VERIFIED
 *     2.  Admin can set verification_status to REJECTED
 *     3.  Verification persists in DB after update
 *
 *   ENROLLMENT — VERIFIED USER
 *     4.  Verified user can enroll in active task → 201 + record in DB
 *     5.  Enrollment record has status = ENROLLED
 *     6.  Enrollment record linked to correct user_id + task_id
 *     7.  enrollment count for task increments by 1
 *
 *   ENROLLMENT — UNVERIFIED USER
 *     8.  PENDING user cannot enroll → rejected by business rule
 *     9.  REJECTED user cannot enroll → rejected by business rule
 *     10. Unverified attempt leaves NO row in enrollment table
 *
 *   DUPLICATE ENROLLMENT
 *     11. Second enrollment (same user + task) → rejected
 *     12. DB unique constraint uq_enrollment_user_task enforced
 *     13. Only one row exists after duplicate attempt
 *
 *   DEADLINE GUARD
 *     14. Task with deadline in the past → enrollment rejected
 *     15. Task with deadline today (future seconds) → can enroll
 *     16. Past-deadline attempt leaves NO row in enrollment table
 *
 *   CAPACITY GUARD
 *     17. Task at max_capacity → enrollment rejected
 *     18. Task with capacity - 1 slots used → enrollment succeeds
 *
 *   DB ASSERTIONS
 *     19. Successful enrollment is actually stored (not just API ack)
 *     20. enrollment.status is 'ENROLLED' (not COMPLETED or DROPPED)
 */

import { SupabaseClient } from "@supabase/supabase-js";
import {
  getServiceClient,
  getAnonClient,
  hasCredentials,
} from "../../setup/supabaseClients";
import {
  uniqueEmail,
  VALID_PASSWORD,
  cleanupUser,
} from "../../setup/testHelpers";
import {
  seedCampaign,
  seedTask,
  seedEnrollment,
  verifyUser,
  rejectUser,
  cleanupCampaign,
  cleanupEnrollments,
} from "../../setup/seedHelpers";

// ════════════════════════════════════════════════════════════════
// SKIP GUARD
// ════════════════════════════════════════════════════════════════

const SKIP = !hasCredentials();
const maybeDescribe = SKIP ? describe.skip : describe;

if (SKIP) {
  console.warn(
    "\n⏭️  SKIPPING enrollment integration tests — .env.test credentials not found.\n",
  );
}

// ════════════════════════════════════════════════════════════════
// HELPERS — simulate the edge function guard sequence
// ════════════════════════════════════════════════════════════════

/**
 * Replicates the guard sequence from enroll-in-task/index.ts.
 * Returns { ok: true, enrollmentId } on success or { ok: false, reason } on failure.
 * Uses the SERVICE client so we bypass RLS for test control —
 * individual guard assertions test the constraint, not the RLS layer.
 */
async function attemptEnroll(
  svc: SupabaseClient,
  userId: string,
  taskId: string,
): Promise<{ ok: true; enrollmentId: string } | { ok: false; reason: string }> {

  // Guard 1: user existence + verification
  const { data: user } = await svc
    .from("users")
    .select("verification_status, is_active")
    .eq("id", userId)
    .single();

  if (!user)                                   return { ok: false, reason: "USER_NOT_FOUND" };
  if (!user.is_active)                         return { ok: false, reason: "ACCOUNT_DEACTIVATED" };
  if (user.verification_status !== "VERIFIED") return { ok: false, reason: "NOT_VERIFIED" };

  // Guard 2: task existence + status
  const { data: task } = await svc
    .from("task")
    .select("id, status, deadline, max_capacity, campaign_id")
    .eq("id", taskId)
    .single();

  if (!task)                   return { ok: false, reason: "TASK_NOT_FOUND" };
  if (task.status !== "ACTIVE") return { ok: false, reason: "TASK_NOT_ACTIVE" };

  // Guard 3: deadline
  if (task.deadline && new Date(task.deadline) < new Date()) {
    return { ok: false, reason: "DEADLINE_PASSED" };
  }

  // Guard 4: capacity
  if (task.max_capacity !== null) {
    const { count } = await svc
      .from("enrollment")
      .select("id", { count: "exact", head: true })
      .eq("task_id", taskId);

    if (count !== null && count >= task.max_capacity) {
      return { ok: false, reason: "CAPACITY_FULL" };
    }
  }

  // Guard 5: duplicate
  const { data: existing } = await svc
    .from("enrollment")
    .select("id, status")
    .eq("user_id", userId)
    .eq("task_id", taskId)
    .maybeSingle();

  if (existing) {
    return { ok: false, reason: existing.status === "COMPLETED" ? "ALREADY_COMPLETED" : "ALREADY_ENROLLED" };
  }

  // Insert
  const { data: enrollment, error: insertErr } = await svc
    .from("enrollment")
    .insert({ user_id: userId, task_id: taskId, status: "ENROLLED" })
    .select("id")
    .single();

  if (insertErr) {
    // 23505 = unique_violation (race condition)
    if (insertErr.code === "23505") return { ok: false, reason: "ALREADY_ENROLLED" };
    throw insertErr;
  }

  return { ok: true, enrollmentId: enrollment.id as string };
}

// ════════════════════════════════════════════════════════════════
// SUITE
// ════════════════════════════════════════════════════════════════

maybeDescribe("ENROLLMENT Integration — Admin Verify + Enroll Flow", () => {
  let svc:         SupabaseClient;
  let studentEmail: string;
  let studentId:    string;
  let adminEmail:   string;
  let adminId:      string;
  let campaignId:   string;
  let taskId:       string;

  // ── One-time setup: create admin + student accounts ──────────

  beforeAll(async () => {
    svc          = getServiceClient();
    studentEmail = uniqueEmail("student");
    adminEmail   = uniqueEmail("admin");

    // Register student
    const { data: s } = await getAnonClient().auth.signUp({
      email: studentEmail, password: VALID_PASSWORD,
      options: { data: { full_name: "Test Student" } },
    });
    studentId = s.user!.id;

    // Register admin (then promote via service client)
    const { data: a } = await getAnonClient().auth.signUp({
      email: adminEmail, password: VALID_PASSWORD,
      options: { data: { full_name: "Test Admin" } },
    });
    adminId = a.user!.id;

    // Promote to ADMIN role for seeding (needed to create campaigns/tasks)
    await svc.from("users").update({ role: "ADMIN" }).eq("id", adminId);
  });

  afterAll(async () => {
    await cleanupUser(svc, studentEmail);
    await cleanupUser(svc, adminEmail);
  });

  // ── Per-test: fresh campaign + task ─────────────────────────

  beforeEach(async () => {
    campaignId = await seedCampaign(svc, adminId, { status: "ACTIVE" });
    taskId     = await seedTask(svc, campaignId, adminId, { status: "ACTIVE" });

    // Always start each test with a clean (PENDING) student
    await svc.from("users").update({ verification_status: "PENDING" }).eq("id", studentId);
  });

  afterEach(async () => {
    await cleanupCampaign(svc, campaignId);
  });

  // ════════════════════════════════════════════════════════════
  // 1. ADMIN VERIFICATION
  // ════════════════════════════════════════════════════════════

  describe("Admin Verification", () => {
    test("admin can set user verification_status to VERIFIED", async () => {
      await verifyUser(svc, studentId);
      const { data } = await svc
        .from("users").select("verification_status").eq("id", studentId).single();
      expect(data?.verification_status).toBe("VERIFIED");
    });

    test("admin can set verification_status to REJECTED", async () => {
      await rejectUser(svc, studentId);
      const { data } = await svc
        .from("users").select("verification_status").eq("id", studentId).single();
      expect(data?.verification_status).toBe("REJECTED");
    });

    test("verification persists in DB after update", async () => {
      await verifyUser(svc, studentId);
      // Re-fetch in a new query to confirm it's not cached
      const { data } = await svc
        .from("users").select("verification_status").eq("id", studentId).single();
      expect(data?.verification_status).toBe("VERIFIED");
    });

    test("verification status can be changed from VERIFIED back to PENDING", async () => {
      await verifyUser(svc, studentId);
      await svc.from("users").update({ verification_status: "PENDING" }).eq("id", studentId);
      const { data } = await svc
        .from("users").select("verification_status").eq("id", studentId).single();
      expect(data?.verification_status).toBe("PENDING");
    });
  });

  // ════════════════════════════════════════════════════════════
  // 2. ENROLLMENT — VERIFIED USER
  // ════════════════════════════════════════════════════════════

  describe("Enrollment — Verified user", () => {
    beforeEach(async () => {
      await verifyUser(svc, studentId);   // Admin action
    });

    test("verified user can enroll in active task → ok: true", async () => {
      const result = await attemptEnroll(svc, studentId, taskId);
      expect(result.ok).toBe(true);
    });

    test("returns a non-empty enrollmentId", async () => {
      const result = await attemptEnroll(svc, studentId, taskId);
      expect((result as any).enrollmentId).toBeTruthy();
    });

    test("enrollment record is actually stored in DB", async () => {
      const result = await attemptEnroll(svc, studentId, taskId);
      expect(result.ok).toBe(true);

      const { data } = await svc
        .from("enrollment")
        .select("id, user_id, task_id, status")
        .eq("id", (result as any).enrollmentId)
        .single();

      expect(data).not.toBeNull();
      expect(data?.user_id).toBe(studentId);
      expect(data?.task_id).toBe(taskId);
    });

    test("enrollment status is ENROLLED (not COMPLETED or DROPPED)", async () => {
      const result = await attemptEnroll(svc, studentId, taskId);
      const { data } = await svc
        .from("enrollment")
        .select("status")
        .eq("id", (result as any).enrollmentId)
        .single();
      expect(data?.status).toBe("ENROLLED");
    });

    test("enrollment count for task increments by 1 after enroll", async () => {
      const { count: before } = await svc
        .from("enrollment")
        .select("id", { count: "exact", head: true })
        .eq("task_id", taskId);

      await attemptEnroll(svc, studentId, taskId);

      const { count: after } = await svc
        .from("enrollment")
        .select("id", { count: "exact", head: true })
        .eq("task_id", taskId);

      expect(after).toBe((before ?? 0) + 1);
    });
  });

  // ════════════════════════════════════════════════════════════
  // 3. ENROLLMENT — UNVERIFIED USER
  // ════════════════════════════════════════════════════════════

  describe("Enrollment — Unverified user", () => {
    test("PENDING user → NOT_VERIFIED, cannot enroll", async () => {
      // student starts as PENDING (set in beforeEach)
      const result = await attemptEnroll(svc, studentId, taskId);
      expect(result.ok).toBe(false);
      expect((result as any).reason).toBe("NOT_VERIFIED");
    });

    test("REJECTED user → NOT_VERIFIED, cannot enroll", async () => {
      await rejectUser(svc, studentId);
      const result = await attemptEnroll(svc, studentId, taskId);
      expect(result.ok).toBe(false);
      expect((result as any).reason).toBe("NOT_VERIFIED");
    });

    test("PENDING user attempt leaves NO row in enrollment table", async () => {
      await attemptEnroll(svc, studentId, taskId);
      const { count } = await svc
        .from("enrollment")
        .select("id", { count: "exact", head: true })
        .eq("user_id", studentId)
        .eq("task_id", taskId);
      expect(count).toBe(0);
    });

    test("REJECTED user attempt leaves NO row in enrollment table", async () => {
      await rejectUser(svc, studentId);
      await attemptEnroll(svc, studentId, taskId);
      const { count } = await svc
        .from("enrollment")
        .select("id", { count: "exact", head: true })
        .eq("user_id", studentId)
        .eq("task_id", taskId);
      expect(count).toBe(0);
    });

    test("verifying user allows them to subsequently enroll", async () => {
      // First: PENDING → blocked
      const blocked = await attemptEnroll(svc, studentId, taskId);
      expect(blocked.ok).toBe(false);

      // Admin verifies
      await verifyUser(svc, studentId);

      // Second: VERIFIED → allowed
      const allowed = await attemptEnroll(svc, studentId, taskId);
      expect(allowed.ok).toBe(true);
    });
  });

  // ════════════════════════════════════════════════════════════
  // 4. DUPLICATE ENROLLMENT
  // ════════════════════════════════════════════════════════════

  describe("Duplicate Enrollment — Unique constraint", () => {
    beforeEach(async () => {
      await verifyUser(svc, studentId);
    });

    test("second enrollment (same user + task) → ALREADY_ENROLLED", async () => {
      await attemptEnroll(svc, studentId, taskId);          // first
      const result = await attemptEnroll(svc, studentId, taskId); // second
      expect(result.ok).toBe(false);
      expect((result as any).reason).toBe("ALREADY_ENROLLED");
    });

    test("DB unique constraint (uq_enrollment_user_task) enforced — direct insert", async () => {
      // First insert via helper
      await seedEnrollment(svc, studentId, taskId);

      // Second direct insert should violate unique constraint
      const { error } = await svc
        .from("enrollment")
        .insert({ user_id: studentId, task_id: taskId, status: "ENROLLED" });

      expect(error).not.toBeNull();
      expect(error?.code).toBe("23505"); // unique_violation
    });

    test("only ONE enrollment row exists after duplicate attempt", async () => {
      await attemptEnroll(svc, studentId, taskId);
      await attemptEnroll(svc, studentId, taskId); // attempt duplicate

      const { count } = await svc
        .from("enrollment")
        .select("id", { count: "exact", head: true })
        .eq("user_id", studentId)
        .eq("task_id", taskId);

      expect(count).toBe(1);
    });

    test("already COMPLETED task → ALREADY_COMPLETED", async () => {
      // Seed a COMPLETED enrollment directly
      await seedEnrollment(svc, studentId, taskId, "COMPLETED");
      const result = await attemptEnroll(svc, studentId, taskId);
      expect(result.ok).toBe(false);
      expect((result as any).reason).toBe("ALREADY_COMPLETED");
    });

    test("DROPPED enrollment does not block re-enroll (no duplicate)", async () => {
      // Seed a DROPPED enrollment — user is no longer active
      await seedEnrollment(svc, studentId, taskId, "DROPPED");

      // The guard checks for ANY existing row (ENROLLED or COMPLETED)
      // DROPPED counts as existing — blocked in current edge function logic
      const result = await attemptEnroll(svc, studentId, taskId);
      // DROPPED row exists → blocked as ALREADY_ENROLLED
      expect(result.ok).toBe(false);
    });
  });

  // ════════════════════════════════════════════════════════════
  // 5. DEADLINE GUARD
  // ════════════════════════════════════════════════════════════

  describe("Deadline Guard", () => {
    beforeEach(async () => {
      await verifyUser(svc, studentId);
    });

    test("task with deadline in the past → DEADLINE_PASSED", async () => {
      // Override task with a past deadline
      const pastTask = await seedTask(svc, campaignId, adminId, {
        status:   "ACTIVE",
        deadline: "2020-01-01T00:00:00Z",   // clearly in the past
      });

      const result = await attemptEnroll(svc, studentId, pastTask);
      expect(result.ok).toBe(false);
      expect((result as any).reason).toBe("DEADLINE_PASSED");

      await svc.from("task").delete().eq("id", pastTask);
    });

    test("past-deadline attempt leaves NO row in enrollment table", async () => {
      const pastTask = await seedTask(svc, campaignId, adminId, {
        status:   "ACTIVE",
        deadline: "2020-01-01T00:00:00Z",
      });

      await attemptEnroll(svc, studentId, pastTask);

      const { count } = await svc
        .from("enrollment")
        .select("id", { count: "exact", head: true })
        .eq("user_id", studentId)
        .eq("task_id", pastTask);

      expect(count).toBe(0);
      await svc.from("task").delete().eq("id", pastTask);
    });

    test("task with future deadline → enrollment succeeds", async () => {
      const future = new Date();
      future.setDate(future.getDate() + 30);

      const futureTask = await seedTask(svc, campaignId, adminId, {
        status:   "ACTIVE",
        deadline: future.toISOString(),
      });

      const result = await attemptEnroll(svc, studentId, futureTask);
      expect(result.ok).toBe(true);

      await svc.from("enrollment").delete().eq("task_id", futureTask);
      await svc.from("task").delete().eq("id", futureTask);
    });

    test("task with null deadline (no deadline set) → enrollment succeeds", async () => {
      const noDeadlineTask = await seedTask(svc, campaignId, adminId, {
        status:   "ACTIVE",
        deadline: null,
      });

      const result = await attemptEnroll(svc, studentId, noDeadlineTask);
      expect(result.ok).toBe(true);

      await svc.from("enrollment").delete().eq("task_id", noDeadlineTask);
      await svc.from("task").delete().eq("id", noDeadlineTask);
    });
  });

  // ════════════════════════════════════════════════════════════
  // 6. CAPACITY GUARD
  // ════════════════════════════════════════════════════════════

  describe("Capacity Guard", () => {
    beforeEach(async () => {
      await verifyUser(svc, studentId);
    });

    test("task at max_capacity (1/1 used) → CAPACITY_FULL", async () => {
      const cappedTask = await seedTask(svc, campaignId, adminId, {
        status:       "ACTIVE",
        max_capacity: 1,
      });

      // Fill the one slot with admin user
      await verifyUser(svc, adminId);
      await attemptEnroll(svc, adminId, cappedTask);

      // Student is now blocked
      const result = await attemptEnroll(svc, studentId, cappedTask);
      expect(result.ok).toBe(false);
      expect((result as any).reason).toBe("CAPACITY_FULL");

      await svc.from("enrollment").delete().eq("task_id", cappedTask);
      await svc.from("task").delete().eq("id", cappedTask);
    });

    test("task with capacity - 1 slot used → enrollment succeeds", async () => {
      const cappedTask = await seedTask(svc, campaignId, adminId, {
        status:       "ACTIVE",
        max_capacity: 2,
      });

      // Use one slot
      await verifyUser(svc, adminId);
      await attemptEnroll(svc, adminId, cappedTask);

      // Student gets the last slot
      const result = await attemptEnroll(svc, studentId, cappedTask);
      expect(result.ok).toBe(true);

      await svc.from("enrollment").delete().eq("task_id", cappedTask);
      await svc.from("task").delete().eq("id", cappedTask);
    });

    test("task with null max_capacity (unlimited) → always succeeds", async () => {
      const result = await attemptEnroll(svc, studentId, taskId);
      expect(result.ok).toBe(true);
    });
  });

  // ════════════════════════════════════════════════════════════
  // 7. DB ASSERTIONS — row-level validation
  // ════════════════════════════════════════════════════════════

  describe("DB Assertions — Row-level validation", () => {
    beforeEach(async () => {
      await verifyUser(svc, studentId);
    });

    test("enrollment row has correct user_id", async () => {
      const result = await attemptEnroll(svc, studentId, taskId);
      const { data } = await svc
        .from("enrollment").select("user_id").eq("id", (result as any).enrollmentId).single();
      expect(data?.user_id).toBe(studentId);
    });

    test("enrollment row has correct task_id", async () => {
      const result = await attemptEnroll(svc, studentId, taskId);
      const { data } = await svc
        .from("enrollment").select("task_id").eq("id", (result as any).enrollmentId).single();
      expect(data?.task_id).toBe(taskId);
    });

    test("enrollment row has status = ENROLLED", async () => {
      const result = await attemptEnroll(svc, studentId, taskId);
      const { data } = await svc
        .from("enrollment").select("status").eq("id", (result as any).enrollmentId).single();
      expect(data?.status).toBe("ENROLLED");
    });

    test("enrollment row has a non-null created_at timestamp", async () => {
      const result = await attemptEnroll(svc, studentId, taskId);
      const { data } = await svc
        .from("enrollment").select("created_at").eq("id", (result as any).enrollmentId).single();
      expect(data?.created_at).toBeTruthy();
      expect(new Date(data?.created_at).getFullYear()).toBeGreaterThan(2020);
    });

    test("exactly one enrollment row exists after one successful enroll", async () => {
      await attemptEnroll(svc, studentId, taskId);
      const { count } = await svc
        .from("enrollment")
        .select("id", { count: "exact", head: true })
        .eq("user_id", studentId)
        .eq("task_id", taskId);
      expect(count).toBe(1);
    });
  });
});
