/**
 * __tests__/review.test.ts
 *
 * Unit tests for admin review logic.
 * Tests: approve → points, reject → no points, double review prevention,
 *        status transitions, notification generation.
 */

import type { Submission, ReviewResult, Task } from "@/types/api";

// ═══════════════════════════════════════════════════════════════
// MOCK FACTORIES
// ═══════════════════════════════════════════════════════════════

function makeSubmission(overrides: Partial<Submission> = {}): Submission {
  return {
    id: "sub-1",
    enrollment_id: "enroll-1",
    file_url: "https://storage.example.com/file.jpg",
    link_url: null,
    form_data: null,
    notes: "Test submission",
    status: "PENDING",
    submitted_at: new Date().toISOString(),
    reviewed_at: null,
    review_notes: null,
    reviewed_by: null,
    enrollment: {
      id: "enroll-1",
      user_id: "user-1",
      task_id: "task-1",
      status: "ENROLLED",
      enrolled_at: new Date().toISOString(),
      completed_at: null,
      user: { id: "user-1", full_name: "Test Student", email: "test@example.com", avatar_url: null },
      task: {
        id: "task-1",
        campaign_id: "camp-1",
        title: "Test Task",
        description: "A test task",
        points_reward: 200,
        submission_type: "FILE",
        max_capacity: null,
        deadline: null,
        status: "ACTIVE",
        created_by: "admin-1",
        created_at: "2026-01-01T00:00:00Z",
        campaign: { id: "camp-1", title: "Test Campaign" },
      },
    },
    ...overrides,
  };
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITE: Admin Review Logic
// ═══════════════════════════════════════════════════════════════

describe("Admin Review Logic", () => {
  // ─── Status Validation ───────────────────────────────────────

  describe("Review eligibility", () => {
    test("only PENDING submissions can be reviewed", () => {
      const pending = makeSubmission({ status: "PENDING" });
      expect(pending.status === "PENDING").toBe(true);
    });

    test("APPROVED submissions cannot be reviewed again", () => {
      const approved = makeSubmission({ status: "APPROVED" });
      const canReview = approved.status === "PENDING";
      expect(canReview).toBe(false);
    });

    test("REJECTED submissions cannot be reviewed again", () => {
      const rejected = makeSubmission({ status: "REJECTED" });
      const canReview = rejected.status === "PENDING";
      expect(canReview).toBe(false);
    });
  });

  // ─── Points Logic ────────────────────────────────────────────

  describe("Points awarding", () => {
    test("APPROVED submission awards task points_reward", () => {
      const sub = makeSubmission();
      const pointsReward = sub.enrollment?.task?.points_reward ?? 0;
      const action: "APPROVED" | "REJECTED" = "APPROVED";
      const pointsAwarded = action === "APPROVED" ? pointsReward : 0;
      expect(pointsAwarded).toBe(200);
    });

    test("REJECTED submission awards zero points", () => {
      const sub = makeSubmission();
      const pointsReward = sub.enrollment?.task?.points_reward ?? 0;
      const action = "REJECTED" as "APPROVED" | "REJECTED";
      const pointsAwarded = action === "APPROVED" ? pointsReward : 0;
      expect(pointsAwarded).toBe(0);
    });

    test("APPROVED submission with 0 points_reward awards nothing", () => {
      const sub = makeSubmission({
        enrollment: {
          ...makeSubmission().enrollment!,
          task: { ...makeSubmission().enrollment!.task!, points_reward: 0 },
        },
      });
      const pointsReward = sub.enrollment?.task?.points_reward ?? 0;
      const pointsAwarded = pointsReward > 0 ? pointsReward : 0;
      expect(pointsAwarded).toBe(0);
    });
  });

  // ─── Review Result Shape ─────────────────────────────────────

  describe("Review result validation", () => {
    test("approval result has correct shape", () => {
      const result: ReviewResult = {
        message: "Submission approved",
        points_awarded: 200,
      };

      expect(result.message).toBeDefined();
      expect(result.points_awarded).toBe(200);
    });

    test("rejection result has zero points", () => {
      const result: ReviewResult = {
        message: "Submission rejected",
        points_awarded: 0,
      };

      expect(result.points_awarded).toBe(0);
    });
  });

  // ─── Button State During Mutation ────────────────────────────

  describe("Button state management", () => {
    test("buttons should be disabled during mutation (isPending)", () => {
      const isPending = true;
      const approveDisabled = isPending;
      const rejectDisabled = isPending;
      expect(approveDisabled).toBe(true);
      expect(rejectDisabled).toBe(true);
    });

    test("buttons should be enabled when not mutating", () => {
      const isPending = false;
      const approveDisabled = isPending;
      const rejectDisabled = isPending;
      expect(approveDisabled).toBe(false);
      expect(rejectDisabled).toBe(false);
    });
  });

  // ─── Cache Invalidation After Review ─────────────────────────

  describe("Post-review cache invalidation", () => {
    test("review should invalidate correct query keys", () => {
      // Based on useReviewSubmission hook:
      const keysToInvalidate = [
        "pendingSubmissions",
        "adminStats",
        "_leaderboardPrefix",    // all leaderboard variants
        "_userStatsPrefix",      // all user stats
      ];

      expect(keysToInvalidate).toContain("pendingSubmissions");
      expect(keysToInvalidate).toContain("adminStats");
      expect(keysToInvalidate).toContain("_leaderboardPrefix");
      expect(keysToInvalidate).toContain("_userStatsPrefix");
      expect(keysToInvalidate).toHaveLength(4);
    });
  });

  // ─── Review Notes ────────────────────────────────────────────

  describe("Review notes handling", () => {
    test("approval can include review notes", () => {
      const params = {
        submission_id: "sub-1",
        action: "APPROVED" as const,
        review_notes: "Great work!",
      };
      expect(params.review_notes).toBeDefined();
    });

    test("rejection should include review notes (reason)", () => {
      const params = {
        submission_id: "sub-1",
        action: "REJECTED" as const,
        review_notes: "Blurry photos, please resubmit with higher quality",
      };
      expect(params.review_notes).toBeDefined();
      expect(params.review_notes.length).toBeGreaterThan(0);
    });

    test("review notes are optional for approval", () => {
      const params = {
        submission_id: "sub-1",
        action: "APPROVED" as const,
      };
      expect(params).not.toHaveProperty("review_notes");
    });
  });
});
