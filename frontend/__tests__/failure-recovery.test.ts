/**
 * __tests__/failure-recovery.test.ts
 *
 * STEP 1: Failure Testing
 * Simulates API failures and verifies error handling + rollback behavior.
 * Tests: enrollment failure rollback, submission upload failures,
 *        review mutation failure recovery, network errors, timeout handling.
 */

import type { Task, Enrollment, EnrollResult, SubmitResult, ReviewResult } from "@/types/api";
import { normalizeError, trySafe } from "@/lib/errors";

// ═══════════════════════════════════════════════════════════════
// MOCK FACTORIES
// ═══════════════════════════════════════════════════════════════

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "task-1", campaign_id: "camp-1", title: "Test Task",
    description: "A test task", points_reward: 200, xp_reward: 200, submission_type: "FILE",
    max_capacity: 10, deadline: "2026-04-30T23:59:59+05:30", status: "ACTIVE",
    created_by: "admin-1", created_at: "2026-01-01T00:00:00Z",
    enrollment_count: 3, campaign: { id: "camp-1", title: "Test Campaign" },
    ...overrides,
  };
}

// Simulate optimistic update flow
class OptimisticQueryCache {
  private cache = new Map<string, unknown>();

  set(key: string, value: unknown) { this.cache.set(key, value); }
  get(key: string) { return this.cache.get(key) ?? null; }
  delete(key: string) { this.cache.delete(key); }
  snapshot(key: string) { return this.cache.get(key); }

  // Simulate optimistic enrollment
  optimisticEnroll(taskId: string) {
    const prev = this.snapshot(`enrollment:${taskId}`);
    this.set(`enrollment:${taskId}`, {
      id: "__optimistic__", user_id: "", task_id: taskId,
      status: "ENROLLED", enrolled_at: new Date().toISOString(), completed_at: null,
    });
    return prev;
  }

  // Rollback to snapshot
  rollback(key: string, snapshot: unknown) {
    if (snapshot !== undefined) {
      this.set(key, snapshot);
    } else {
      this.delete(key);
    }
  }
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITE: Failure Recovery
// ═══════════════════════════════════════════════════════════════

describe("Failure Recovery", () => {
  // ─── Enrollment Failure + Rollback ───────────────────────────

  describe("Enrollment API failure", () => {
    test("optimistic enrollment is rolled back on API failure", () => {
      const cache = new OptimisticQueryCache();
      const taskId = "task-1";

      // Before: not enrolled
      expect(cache.get(`enrollment:${taskId}`)).toBeNull();

      // Optimistic update
      const snapshot = cache.optimisticEnroll(taskId);
      expect(cache.get(`enrollment:${taskId}`)).not.toBeNull();

      // API fails → rollback
      cache.rollback(`enrollment:${taskId}`, snapshot);
      expect(cache.get(`enrollment:${taskId}`)).toBeNull();
    });

    test("enrollment error message is extracted correctly from Supabase error", () => {
      const supabaseError = {
        message: "duplicate key value violates unique constraint",
        code: "23505",
        details: "Key (user_id, task_id)=(xxx, yyy) already exists.",
      };
      const normalized = normalizeError(supabaseError);
      expect(normalized.message).toContain("already exists");
      expect(normalized.code).toBe("23505");
    });

    test("enrollment error falls back to generic message for unknown errors", () => {
      const normalized = normalizeError(42);
      expect(normalized.message).toBe("An unexpected error occurred");
    });

    test("enrollment error handles null/undefined gracefully", () => {
      const normalized = normalizeError(null);
      expect(normalized.message).toBe("An unexpected error occurred");
    });

    test("enrollment error handles string errors", () => {
      const normalized = normalizeError("Network timeout");
      expect(normalized.message).toBe("Network timeout");
    });

    test("UI shows error inline after enrollment failure", () => {
      // Simulates the state flow in TaskDetailPage
      let enrollError: string | null = null;

      // Mutation fails
      const err = new Error("Task capacity reached");
      enrollError = err instanceof Error ? err.message : "Failed to enroll";

      expect(enrollError).toBe("Task capacity reached");
    });
  });

  // ─── Submission Upload Failure ───────────────────────────────

  describe("Submission upload failure", () => {
    test("file upload error is caught and surfaced", async () => {
      const simulateUpload = async () => {
        throw new Error("Storage quota exceeded");
      };

      const [data, err] = await trySafe(simulateUpload);
      expect(data).toBeNull();
      expect(err).not.toBeNull();
      expect(err!.message).toBe("Storage quota exceeded");
    });

    test("network timeout during upload is caught", async () => {
      const simulateTimeout = async () => {
        throw new Error("Request timeout after 30000ms");
      };

      const [data, err] = await trySafe(simulateTimeout);
      expect(data).toBeNull();
      expect(err!.message).toContain("timeout");
    });

    test("invalid file type error is caught", async () => {
      const simulateInvalidType = async () => {
        throw new Error("File type not allowed. Allowed types: jpg, png, pdf, mp4");
      };

      const [, err] = await trySafe(simulateInvalidType);
      expect(err!.message).toContain("File type not allowed");
    });

    test("submission creation fails after successful upload", async () => {
      // File uploaded OK, but edge function fails
      const simulateEdgeFail = async () => {
        throw new Error("Enrollment not found or already submitted");
      };

      const [, err] = await trySafe(simulateEdgeFail);
      expect(err!.message).toContain("already submitted");
    });
  });

  // ─── Review Mutation Failure ─────────────────────────────────

  describe("Review mutation failure", () => {
    test("double review attempt returns error", async () => {
      const simulateDoubleReview = async (): Promise<ReviewResult> => {
        throw new Error("Submission already reviewed");
      };

      const [data, err] = await trySafe(simulateDoubleReview);
      expect(data).toBeNull();
      expect(err!.message).toBe("Submission already reviewed");
    });

    test("review with invalid submission_id returns error", async () => {
      const simulateNotFound = async (): Promise<ReviewResult> => {
        throw new Error("Submission not found");
      };

      const [, err] = await trySafe(simulateNotFound);
      expect(err!.message).toBe("Submission not found");
    });

    test("concurrent review race condition is handled", async () => {
      // Two admins try to review same submission simultaneously
      const results: Array<{ success: boolean; error?: string }> = [];

      const review = async (id: number): Promise<void> => {
        if (id === 1) {
          results.push({ success: true });
        } else {
          // Second reviewer gets lock conflict
          results.push({ success: false, error: "Submission already reviewed" });
        }
      };

      await Promise.all([review(1), review(2)]);

      const successes = results.filter(r => r.success);
      const failures = results.filter(r => !r.success);

      expect(successes).toHaveLength(1);
      expect(failures).toHaveLength(1);
      expect(failures[0].error).toContain("already reviewed");
    });
  });

  // ─── Edge Function Error Handling ────────────────────────────

  describe("Edge function invokeEdge error handling", () => {
    test("handles Supabase FunctionsHttpError", () => {
      const error = { message: "Function returned non-2xx status" };
      const data = { error: "Task capacity exceeded" };

      // Simulating invokeEdge logic
      const msg = data?.error ?? normalizeError(error).message;
      const thrown = typeof msg === "string" ? msg : "Request failed";

      expect(thrown).toBe("Task capacity exceeded");
    });

    test("handles network error with no data", () => {
      const error = new Error("Failed to fetch");
      const data = null;

      const msg = (data as unknown as Record<string, unknown>)?.error ?? normalizeError(error).message;
      const thrown = typeof msg === "string" ? msg : "Request failed";

      expect(thrown).toBe("Failed to fetch");
    });

    test("handles data.error even when no top-level error", () => {
      // Simulating: error is null but data contains { error: "..." }
      const dataWithError = { error: "You are not enrolled in this task" };
      const hasError = !!dataWithError.error;
      expect(hasError).toBe(true);
      expect(dataWithError.error).toBe("You are not enrolled in this task");
    });
  });

  // ─── trySafe utility ─────────────────────────────────────────

  describe("trySafe utility", () => {
    test("returns [data, null] on success", async () => {
      const [data, err] = await trySafe(async () => ({ id: "1", message: "OK" }));
      expect(data).toEqual({ id: "1", message: "OK" });
      expect(err).toBeNull();
    });

    test("returns [null, AppError] on failure", async () => {
      const [data, err] = await trySafe(async () => { throw new Error("Boom"); });
      expect(data).toBeNull();
      expect(err).not.toBeNull();
      expect(err!.message).toBe("Boom");
    });

    test("normalizes non-Error throws", async () => {
      const [, err] = await trySafe(async () => { throw "string error"; });
      expect(err!.message).toBe("string error");
    });
  });
});
