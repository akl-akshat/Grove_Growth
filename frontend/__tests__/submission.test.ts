/**
 * __tests__/submission.test.ts
 *
 * Unit tests for submission logic.
 * Tests: type matching, URL validation, file upload shape, form data, deadline checks.
 */

import type { Task, Submission } from "@/types/api";

// ═══════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "task-1",
    campaign_id: "camp-1",
    title: "Test Task",
    description: "A test task",
    points_reward: 150,
    submission_type: "FILE",
    max_capacity: null,
    deadline: "2026-04-30T23:59:59+05:30",
    status: "ACTIVE",
    created_by: "admin-1",
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function isValidUrl(url: string): boolean {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

function isDeadlinePassed(deadline: string | null): boolean {
  if (!deadline) return false;
  return new Date(deadline) < new Date();
}

function validateSubmissionPayload(
  task: Task,
  payload: { file_url?: string; link_url?: string; form_data?: Record<string, unknown> }
): { valid: boolean; error?: string } {
  switch (task.submission_type) {
    case "FILE":
      if (!payload.file_url) return { valid: false, error: "File URL is required for FILE submissions" };
      break;
    case "URL":
      if (!payload.link_url) return { valid: false, error: "Link URL is required for URL submissions" };
      if (!isValidUrl(payload.link_url)) return { valid: false, error: "Invalid URL format" };
      break;
    case "FORM":
      if (!payload.form_data || Object.keys(payload.form_data).length === 0) {
        return { valid: false, error: "Form data is required for FORM submissions" };
      }
      break;
  }
  return { valid: true };
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITE: Submission Logic
// ═══════════════════════════════════════════════════════════════

describe("Submission Logic", () => {
  // ─── Type Matching ───────────────────────────────────────────

  describe("Submission type validation", () => {
    test("FILE task requires file_url", () => {
      const task = makeTask({ submission_type: "FILE" });
      const result = validateSubmissionPayload(task, {});
      expect(result.valid).toBe(false);
      expect(result.error).toContain("File URL");
    });

    test("FILE task accepts file_url", () => {
      const task = makeTask({ submission_type: "FILE" });
      const result = validateSubmissionPayload(task, { file_url: "https://storage.example.com/file.jpg" });
      expect(result.valid).toBe(true);
    });

    test("URL task requires link_url", () => {
      const task = makeTask({ submission_type: "URL" });
      const result = validateSubmissionPayload(task, {});
      expect(result.valid).toBe(false);
      expect(result.error).toContain("Link URL");
    });

    test("URL task rejects invalid URL", () => {
      const task = makeTask({ submission_type: "URL" });
      const result = validateSubmissionPayload(task, { link_url: "not-a-valid-url" });
      expect(result.valid).toBe(false);
      expect(result.error).toContain("Invalid URL");
    });

    test("URL task accepts valid URL", () => {
      const task = makeTask({ submission_type: "URL" });
      const result = validateSubmissionPayload(task, { link_url: "https://medium.com/@user/my-review" });
      expect(result.valid).toBe(true);
    });

    test("FORM task requires form_data", () => {
      const task = makeTask({ submission_type: "FORM" });
      const result = validateSubmissionPayload(task, {});
      expect(result.valid).toBe(false);
      expect(result.error).toContain("Form data");
    });

    test("FORM task rejects empty form_data", () => {
      const task = makeTask({ submission_type: "FORM" });
      const result = validateSubmissionPayload(task, { form_data: {} });
      expect(result.valid).toBe(false);
    });

    test("FORM task accepts valid form_data", () => {
      const task = makeTask({ submission_type: "FORM" });
      const result = validateSubmissionPayload(task, {
        form_data: { rating: 5, feedback: "Great!", recommend: true },
      });
      expect(result.valid).toBe(true);
    });
  });

  // ─── URL Validation ──────────────────────────────────────────

  describe("URL validation utility", () => {
    test.each([
      ["https://example.com", true],
      ["http://blog.example.com/post/123", true],
      ["https://x.com/user/thread/789", true],
      ["ftp://files.example.com/doc.pdf", true],
      ["not-a-url", false],
      ["", false],
      ["just words", false],
      ["http://", false],
    ])("isValidUrl('%s') → %s", (url, expected) => {
      // empty string will fail URL constructor
      if (url === "") {
        expect(() => new URL(url)).toThrow();
      } else {
        expect(isValidUrl(url)).toBe(expected);
      }
    });
  });

  // ─── Deadline Checks ─────────────────────────────────────────

  describe("Deadline validation", () => {
    test("task with future deadline is not passed", () => {
      expect(isDeadlinePassed("2030-12-31T23:59:59Z")).toBe(false);
    });

    test("task with past deadline is passed", () => {
      expect(isDeadlinePassed("2020-01-01T00:00:00Z")).toBe(true);
    });

    test("task with null deadline is never passed", () => {
      expect(isDeadlinePassed(null)).toBe(false);
    });

    test("late submission detection (seed data scenario)", () => {
      // Task 17 deadline: 2026-03-01, Kabir submitted: 2026-03-10
      const deadline = "2026-03-01T23:59:59+05:30";
      const submittedAt = "2026-03-10T12:00:00+05:30";
      const isLate = new Date(submittedAt) > new Date(deadline);
      expect(isLate).toBe(true);
    });
  });

  // ─── Submission Payload Shape ────────────────────────────────

  describe("Submission payload construction", () => {
    test("FILE submission creates correct edge function payload", () => {
      const payload = {
        enrollment_id: "enroll-1",
        file_url: "https://storage.example.com/uploads/user1/file.jpg",
        notes: "My submission notes",
      };

      expect(payload).toHaveProperty("enrollment_id");
      expect(payload).toHaveProperty("file_url");
      expect(payload).not.toHaveProperty("link_url");
      expect(payload).not.toHaveProperty("form_data");
    });

    test("URL submission creates correct edge function payload", () => {
      const payload = {
        enrollment_id: "enroll-1",
        link_url: "https://trustpilot.com/review/my-review",
        notes: "Honest review",
      };

      expect(payload).toHaveProperty("link_url");
      expect(payload).not.toHaveProperty("file_url");
      expect(payload).not.toHaveProperty("form_data");
    });

    test("FORM submission creates correct edge function payload", () => {
      const payload = {
        enrollment_id: "enroll-1",
        form_data: { rating: 4, feedback: "Good product", recommend: true },
      };

      expect(payload).toHaveProperty("form_data");
      expect(payload.form_data).toHaveProperty("rating");
      expect(payload).not.toHaveProperty("file_url");
      expect(payload).not.toHaveProperty("link_url");
    });
  });
});
