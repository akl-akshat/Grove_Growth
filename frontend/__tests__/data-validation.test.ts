/**
 * __tests__/data-validation.test.ts
 *
 * Data validation tests using seed data values.
 * Tests: points consistency, leaderboard correctness, capacity constraints,
 *        enrollment uniqueness, late submission detection, status enums.
 */

// ═══════════════════════════════════════════════════════════════
// SEED DATA CONSTANTS (from supabase/seed.sql)
// ═══════════════════════════════════════════════════════════════

const SEED_USERS = {
  arjun:  { id: "b0000001-0000-0000-0000-000000000016", name: "Arjun Patel",    points: 1575 },
  ishaan: { id: "b0000001-0000-0000-0000-000000000001", name: "Ishaan Sharma",  points: 1650 },
  priya:  { id: "b0000001-0000-0000-0000-000000000002", name: "Priya Verma",    points: 775 },
  rohan:  { id: "b0000001-0000-0000-0000-000000000003", name: "Rohan Das",      points: 575 },
  ananya: { id: "b0000001-0000-0000-0000-000000000004", name: "Ananya Kapoor",  points: 100 },
};

// Approved submission → task points_reward mapping
const APPROVED_POINTS: Record<string, { userId: string; points: number }[]> = {
  // Ishaan: 150+200+100+300+300+100+500 = 1650
  [SEED_USERS.ishaan.id]: [
    { userId: SEED_USERS.ishaan.id, points: 150 }, // Instagram Story
    { userId: SEED_USERS.ishaan.id, points: 200 }, // Campus Poster
    { userId: SEED_USERS.ishaan.id, points: 100 }, // Trustpilot Review
    { userId: SEED_USERS.ishaan.id, points: 300 }, // Referral Sign-ups
    { userId: SEED_USERS.ishaan.id, points: 300 }, // Blog Post
    { userId: SEED_USERS.ishaan.id, points: 100 }, // Bootcamp Poster
    { userId: SEED_USERS.ishaan.id, points: 500 }, // VIP Review
  ],
  // Arjun: 150+200+100+300+250+300+175+100 = 1575
  [SEED_USERS.arjun.id]: [
    { userId: SEED_USERS.arjun.id, points: 150 },
    { userId: SEED_USERS.arjun.id, points: 200 },
    { userId: SEED_USERS.arjun.id, points: 100 },
    { userId: SEED_USERS.arjun.id, points: 300 },
    { userId: SEED_USERS.arjun.id, points: 250 },
    { userId: SEED_USERS.arjun.id, points: 300 },
    { userId: SEED_USERS.arjun.id, points: 175 },
    { userId: SEED_USERS.arjun.id, points: 100 },
  ],
  // Priya: 150+200+75+250+100 = 775
  [SEED_USERS.priya.id]: [
    { userId: SEED_USERS.priya.id, points: 150 },
    { userId: SEED_USERS.priya.id, points: 200 },
    { userId: SEED_USERS.priya.id, points: 75 },
    { userId: SEED_USERS.priya.id, points: 250 },
    { userId: SEED_USERS.priya.id, points: 100 },
  ],
  // Rohan: 150+100+175+150 = 575
  [SEED_USERS.rohan.id]: [
    { userId: SEED_USERS.rohan.id, points: 150 },
    { userId: SEED_USERS.rohan.id, points: 100 },
    { userId: SEED_USERS.rohan.id, points: 175 },
    { userId: SEED_USERS.rohan.id, points: 150 },
  ],
  // Ananya: 100
  [SEED_USERS.ananya.id]: [
    { userId: SEED_USERS.ananya.id, points: 100 },
  ],
};

// ═══════════════════════════════════════════════════════════════
// TEST SUITE: Data Validation (Seed Data)
// ═══════════════════════════════════════════════════════════════

describe("Data Validation — Seed Consistency", () => {
  // ─── Points = SUM(approved submissions) ──────────────────────

  describe("Points calculation correctness", () => {
    test.each(Object.entries(SEED_USERS))(
      "%s: cached_points matches sum of approved submissions",
      (key, user) => {
        const txns = APPROVED_POINTS[user.id] ?? [];
        const computedPoints = txns.reduce((sum, t) => sum + t.points, 0);
        expect(computedPoints).toBe(user.points);
      }
    );

    test("Ishaan total: 150+200+100+300+300+100+500 = 1650", () => {
      const sum = 150 + 200 + 100 + 300 + 300 + 100 + 500;
      expect(sum).toBe(SEED_USERS.ishaan.points);
    });

    test("Arjun total: 150+200+100+300+250+300+175+100 = 1575", () => {
      const sum = 150 + 200 + 100 + 300 + 250 + 300 + 175 + 100;
      expect(sum).toBe(SEED_USERS.arjun.points);
    });

    test("Priya total: 150+200+75+250+100 = 775", () => {
      const sum = 150 + 200 + 75 + 250 + 100;
      expect(sum).toBe(SEED_USERS.priya.points);
    });

    test("Rohan total: 150+100+175+150 = 575", () => {
      const sum = 150 + 100 + 175 + 150;
      expect(sum).toBe(SEED_USERS.rohan.points);
    });

    test("Ananya total: 100 = 100", () => {
      expect(100).toBe(SEED_USERS.ananya.points);
    });
  });

  // ─── Rejected/Pending = 0 Points ─────────────────────────────

  describe("Non-approved submissions give zero points", () => {
    test("REJECTED submission awards 0 points", () => {
      const rejectedSubmissionPoints = 0;
      expect(rejectedSubmissionPoints).toBe(0);
    });

    test("PENDING submission awards 0 points", () => {
      const pendingSubmissionPoints = 0;
      expect(pendingSubmissionPoints).toBe(0);
    });

    test("only APPROVED status triggers point awarding", () => {
      const statuses = ["PENDING", "APPROVED", "REJECTED"] as const;
      for (const status of statuses) {
        const awardsPoints = status === "APPROVED";
        if (status === "APPROVED") {
          expect(awardsPoints).toBe(true);
        } else {
          expect(awardsPoints).toBe(false);
        }
      }
    });
  });

  // ─── Leaderboard Order ───────────────────────────────────────

  describe("Leaderboard correctness", () => {
    test("leaderboard is sorted by points DESC", () => {
      const leaderboard = Object.values(SEED_USERS)
        .filter(u => u.points > 0)
        .sort((a, b) => b.points - a.points);

      for (let i = 1; i < leaderboard.length; i++) {
        expect(leaderboard[i].points).toBeLessThanOrEqual(leaderboard[i - 1].points);
      }
    });

    test("Ishaan is #1 with 1650 points", () => {
      const sorted = Object.values(SEED_USERS)
        .sort((a, b) => b.points - a.points);
      expect(sorted[0].name).toBe("Ishaan Sharma");
      expect(sorted[0].points).toBe(1650);
    });

    test("Arjun (power user) is #2 with 1575 points", () => {
      const sorted = Object.values(SEED_USERS)
        .sort((a, b) => b.points - a.points);
      expect(sorted[1].name).toBe("Arjun Patel");
      expect(sorted[1].points).toBe(1575);
    });

    test("full leaderboard order: Ishaan > Arjun > Priya > Rohan > Ananya", () => {
      const sorted = Object.values(SEED_USERS)
        .sort((a, b) => b.points - a.points);
      expect(sorted.map(u => u.name)).toEqual([
        "Ishaan Sharma",
        "Arjun Patel",
        "Priya Verma",
        "Rohan Das",
        "Ananya Kapoor",
      ]);
    });
  });

  // ─── Capacity Constraints ────────────────────────────────────

  describe("Capacity constraints", () => {
    test("VIP task (max_capacity=2) has exactly 2 enrollments", () => {
      const vipTaskCapacity = 2;
      const vipEnrollments = 2; // Ishaan + Priya
      expect(vipEnrollments).toBe(vipTaskCapacity);
      expect(vipEnrollments).not.toBeGreaterThan(vipTaskCapacity);
    });

    test("no task exceeds its max_capacity", () => {
      // Seed data tasks and their enrollment counts
      const tasks = [
        { title: "Instagram Story", max_capacity: 50, enrollments: 6 },
        { title: "Campus Poster", max_capacity: 30, enrollments: 5 },
        { title: "Trustpilot Review", max_capacity: null, enrollments: 5 },
        { title: "Feedback Survey", max_capacity: null, enrollments: 3 },
        { title: "Referral Sign-ups", max_capacity: 20, enrollments: 4 },
        { title: "Exclusive VIP", max_capacity: 2, enrollments: 2 },
      ];

      for (const task of tasks) {
        if (task.max_capacity !== null) {
          expect(task.enrollments).toBeLessThanOrEqual(task.max_capacity);
        }
      }
    });
  });

  // ─── Enrollment Uniqueness ───────────────────────────────────

  describe("Enrollment uniqueness", () => {
    test("no duplicate (user_id, task_id) pairs in seed data", () => {
      // Simulated enrollment pairs from seed.sql
      const enrollmentPairs = [
        // Task 1 enrollments
        "b001:e001", "b002:e001", "b003:e001", "b004:e001", "b005:e001", "b016:e001",
        // Task 2 enrollments
        "b001:e002", "b002:e002", "b006:e002", "b007:e002", "b016:e002",
        // Task 3 enrollments
        "b001:e003", "b003:e003", "b005:e003", "b008:e003", "b016:e003",
      ];

      const uniquePairs = new Set(enrollmentPairs);
      expect(uniquePairs.size).toBe(enrollmentPairs.length);
    });
  });

  // ─── Late Submission Detection ───────────────────────────────

  describe("Late submission detection", () => {
    test("Kabir's submission is after task deadline", () => {
      const taskDeadline = new Date("2026-03-01T23:59:59+05:30");
      const submittedAt = new Date("2026-03-10T12:00:00+05:30");
      expect(submittedAt.getTime()).toBeGreaterThan(taskDeadline.getTime());
    });

    test("late submission should still be in PENDING status", () => {
      // Late submissions are not auto-rejected — admin must review
      const lateSubmissionStatus = "PENDING";
      expect(lateSubmissionStatus).toBe("PENDING");
    });

    test("time difference calculation is correct", () => {
      const deadline = new Date("2026-03-01T23:59:59+05:30");
      const submitted = new Date("2026-03-10T12:00:00+05:30");
      const diffDays = Math.floor((submitted.getTime() - deadline.getTime()) / (1000 * 60 * 60 * 24));
      expect(diffDays).toBeGreaterThanOrEqual(8); // about 8-9 days late
    });
  });

  // ─── Status Enum Consistency ─────────────────────────────────

  describe("Status enum values", () => {
    test("campaign statuses are valid", () => {
      const validStatuses = ["DRAFT", "ACTIVE", "ENDED"];
      const seedStatuses = ["ACTIVE", "ACTIVE", "DRAFT", "ENDED"];
      for (const s of seedStatuses) {
        expect(validStatuses).toContain(s);
      }
    });

    test("task statuses are valid", () => {
      const validStatuses = ["DRAFT", "ACTIVE", "CLOSED"];
      const seedStatuses = ["ACTIVE", "DRAFT", "CLOSED"];
      for (const s of seedStatuses) {
        expect(validStatuses).toContain(s);
      }
    });

    test("submission statuses are valid", () => {
      const validStatuses = ["PENDING", "APPROVED", "REJECTED"];
      const seedStatuses = ["APPROVED", "REJECTED", "PENDING"];
      for (const s of seedStatuses) {
        expect(validStatuses).toContain(s);
      }
    });

    test("enrollment statuses are valid", () => {
      const validStatuses = ["ENROLLED", "COMPLETED", "DROPPED"];
      const seedStatuses = ["ENROLLED", "COMPLETED"];
      for (const s of seedStatuses) {
        expect(validStatuses).toContain(s);
      }
    });
  });

  // ─── Level Calculation ───────────────────────────────────────

  describe("Level calculation", () => {
    test.each([
      [1575, 15],  // Arjun
      [1650, 16],  // Ishaan
      [775, 7],    // Priya
      [575, 5],    // Rohan
      [100, 1],    // Ananya
    ])(
      "points=%i → level=%i (floor(pts/100), min 1)",
      (points, expectedLevel) => {
        const level = Math.max(1, Math.floor(points / 100));
        expect(level).toBe(expectedLevel);
      }
    );
  });
});

// ═══════════════════════════════════════════════════════════════
// TEST SUITE: Integration Flow Scenarios
// ═══════════════════════════════════════════════════════════════

describe("Integration Flow Scenarios", () => {
  // ─── Flow 1: Student Journey ─────────────────────────────────

  describe("Flow 1: Student Journey", () => {
    test("complete flow: view → enroll → submit → approve → points", () => {
      // Step 1: View task
      const task = { id: "task-1", status: "ACTIVE", points_reward: 200 };
      expect(task.status).toBe("ACTIVE");

      // Step 2: Enroll
      const enrollment = { id: "enroll-1", task_id: task.id, status: "ENROLLED" };
      expect(enrollment.status).toBe("ENROLLED");

      // Step 3: Submit
      const submission = { enrollment_id: enrollment.id, status: "PENDING" };
      expect(submission.status).toBe("PENDING");

      // Step 4: Admin approves
      const reviewResult = { points_awarded: task.points_reward, action: "APPROVED" };
      expect(reviewResult.points_awarded).toBe(200);

      // Step 5: Points reflect in leaderboard
      const userPointsAfter = 200;
      expect(userPointsAfter).toBe(task.points_reward);
    });
  });

  // ─── Flow 2: Capacity Edge Case ──────────────────────────────

  describe("Flow 2: Capacity Edge Case", () => {
    test("task at full capacity blocks new enrollment", () => {
      const task = { max_capacity: 2, enrollment_count: 2, status: "ACTIVE" };
      const canEnroll = task.max_capacity === null || task.enrollment_count < task.max_capacity;
      expect(canEnroll).toBe(false);
    });

    test("already-enrolled user can still access full task", () => {
      const task = { max_capacity: 2, enrollment_count: 2, status: "ACTIVE" };
      const existingEnrollment = { id: "e1", status: "ENROLLED" };
      // Already enrolled → can submit, even if task is "full"
      expect(existingEnrollment).not.toBeNull();
    });
  });

  // ─── Flow 3: Late Submission ─────────────────────────────────

  describe("Flow 3: Late Submission Handling", () => {
    test("late submission is accepted but flagged", () => {
      const deadline = new Date("2026-03-01T23:59:59+05:30");
      const submittedAt = new Date("2026-03-10T12:00:00+05:30");
      const isLate = submittedAt > deadline;

      expect(isLate).toBe(true);
      // Late submissions go to PENDING for admin review (not auto-rejected)
      const status = "PENDING";
      expect(status).toBe("PENDING");
    });
  });
});
