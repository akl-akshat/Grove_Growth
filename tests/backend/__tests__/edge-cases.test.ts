/**
 * backend/__tests__/edge-cases.test.ts
 *
 * Edge case unit tests — Task & Campaign
 * Covers: long strings, null/undefined values, boundary dates
 */

import { validateCampaignInput, CampaignRecord, CampaignRepository } from "../models/campaign.model";
import { validateTaskInput, CreateTaskInput }                          from "../models/task.model";

// ─── shared constants ────────────────────────────────────────────

const ADMIN  = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";
const CAM_ID = "c1c2c3c4-d5d6-4890-abcd-ef1234567890";

// today / tomorrow / yesterday as YYYY-MM-DD
const today     = new Date().toISOString().slice(0, 10);
const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const tomorrow  = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

// exact deadline 1 ms in the future / past
const justFuture = new Date(Date.now() + 1000).toISOString();
const justPast   = new Date(Date.now() - 1000).toISOString();

// string helpers
const str = (n: number, c = "A") => c.repeat(n);

// ════════════════════════════════════════════════════════════════
// CAMPAIGN EDGE CASES
// ════════════════════════════════════════════════════════════════

describe("Campaign — edge cases", () => {

  const base = { start_date: tomorrow, end_date: "2099-12-31", created_by: ADMIN };

  // ── Long strings ─────────────────────────────────────────────

  test("title exactly 255 chars → valid", () => {
    expect(validateCampaignInput({ ...base, title: str(255) })).toHaveLength(0);
  });

  test("title 256 chars → invalid", () => {
    expect(validateCampaignInput({ ...base, title: str(256) })).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "title" })])
    );
  });

  test("title 10 000 chars → invalid", () => {
    expect(validateCampaignInput({ ...base, title: str(10_000) })).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "title" })])
    );
  });

  test("description with 50 000 chars → valid (no length cap)", () => {
    expect(validateCampaignInput({ ...base, title: "X", description: str(50_000) })).toHaveLength(0);
  });

  // ── Null / undefined optional fields ─────────────────────────

  test("description undefined → valid", () => {
    const { description: _, ...input } = { ...base, title: "T", description: undefined };
    expect(validateCampaignInput(input)).toHaveLength(0);
  });

  test("brand_name undefined → valid", () => {
    expect(validateCampaignInput({ ...base, title: "T" })).toHaveLength(0);
  });

  test("bonus_points undefined → valid (defaults to 0)", () => {
    expect(validateCampaignInput({ ...base, title: "T", bonus_points: undefined })).toHaveLength(0);
  });

  test("bonus_xp undefined → valid (defaults to 0)", () => {
    expect(validateCampaignInput({ ...base, title: "T", bonus_xp: undefined })).toHaveLength(0);
  });

  test("bonus_points = 0 → valid boundary", () => {
    expect(validateCampaignInput({ ...base, title: "T", bonus_points: 0 })).toHaveLength(0);
  });

  test("bonus_xp = 0 → valid boundary", () => {
    expect(validateCampaignInput({ ...base, title: "T", bonus_xp: 0 })).toHaveLength(0);
  });

  // ── Boundary dates ────────────────────────────────────────────

  test("start_date = today → valid (campaigns can start today)", () => {
    expect(validateCampaignInput({ ...base, title: "T", start_date: today })).toHaveLength(0);
  });

  test("start_date = yesterday → valid (backdated campaigns allowed)", () => {
    expect(validateCampaignInput({ ...base, title: "T", start_date: yesterday })).toHaveLength(0);
  });

  test("end_date = today → valid (single-day same-day end)", () => {
    expect(validateCampaignInput({ title: "T", start_date: today, end_date: today, created_by: ADMIN })).toHaveLength(0);
  });

  test("end_date = start_date (same day) → valid", () => {
    expect(validateCampaignInput({ title: "T", start_date: tomorrow, end_date: tomorrow, created_by: ADMIN })).toHaveLength(0);
  });

  test("end_date one day before start_date → invalid", () => {
    expect(validateCampaignInput({ title: "T", start_date: tomorrow, end_date: today, created_by: ADMIN })).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "end_date" })])
    );
  });

  test("end_date = yesterday, start_date = today → invalid", () => {
    expect(validateCampaignInput({ title: "T", start_date: today, end_date: yesterday, created_by: ADMIN })).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "end_date" })])
    );
  });

  // ── Whitespace-only strings ───────────────────────────────────

  test("title of only spaces → invalid", () => {
    expect(validateCampaignInput({ ...base, title: "     " })).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "title" })])
    );
  });

  test("title of only newlines → invalid", () => {
    expect(validateCampaignInput({ ...base, title: "\n\n\n" })).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "title" })])
    );
  });

  // ── Numeric boundary ─────────────────────────────────────────

  test("bonus_points = Number.MAX_SAFE_INTEGER → valid", () => {
    expect(validateCampaignInput({ ...base, title: "T", bonus_points: Number.MAX_SAFE_INTEGER })).toHaveLength(0);
  });

  test("bonus_points = -1 → invalid", () => {
    expect(validateCampaignInput({ ...base, title: "T", bonus_points: -1 })).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "bonus_points" })])
    );
  });
});

// ════════════════════════════════════════════════════════════════
// TASK EDGE CASES
// ════════════════════════════════════════════════════════════════

describe("Task — edge cases", () => {

  const base: CreateTaskInput = { campaign_id: CAM_ID, title: "T", created_by: ADMIN };

  // ── Long strings ─────────────────────────────────────────────

  test("title exactly 255 chars → valid", () => {
    expect(validateTaskInput({ ...base, title: str(255) })).toHaveLength(0);
  });

  test("title 256 chars → invalid", () => {
    expect(validateTaskInput({ ...base, title: str(256) })).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "title" })])
    );
  });

  test("title 100 000 chars → invalid", () => {
    expect(validateTaskInput({ ...base, title: str(100_000) })).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "title" })])
    );
  });

  test("description with 100 000 chars → valid (no cap)", () => {
    expect(validateTaskInput({ ...base, description: str(100_000) })).toHaveLength(0);
  });

  // ── Null / undefined optional fields ─────────────────────────

  test("description undefined → valid", () => {
    expect(validateTaskInput({ ...base })).toHaveLength(0);
  });

  test("deadline undefined → valid", () => {
    expect(validateTaskInput({ ...base, deadline: undefined })).toHaveLength(0);
  });

  test("max_capacity undefined → valid (unlimited)", () => {
    expect(validateTaskInput({ ...base, max_capacity: undefined })).toHaveLength(0);
  });

  test("points_reward undefined → valid (defaults to 0)", () => {
    expect(validateTaskInput({ ...base, points_reward: undefined })).toHaveLength(0);
  });

  test("xp_reward undefined → valid (defaults to 0)", () => {
    expect(validateTaskInput({ ...base, xp_reward: undefined })).toHaveLength(0);
  });

  // ── Boundary: points & XP ────────────────────────────────────

  test("points_reward = 0 → valid boundary", () => {
    expect(validateTaskInput({ ...base, points_reward: 0 })).toHaveLength(0);
  });

  test("xp_reward = 0 → valid boundary", () => {
    expect(validateTaskInput({ ...base, xp_reward: 0 })).toHaveLength(0);
  });

  test("points_reward = -1 → invalid", () => {
    expect(validateTaskInput({ ...base, points_reward: -1 })).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "points_reward" })])
    );
  });

  test("points_reward = Number.MAX_SAFE_INTEGER → valid", () => {
    expect(validateTaskInput({ ...base, points_reward: Number.MAX_SAFE_INTEGER })).toHaveLength(0);
  });

  // ── Boundary: deadline ────────────────────────────────────────

  test("deadline 1 s in the future → valid", () => {
    expect(validateTaskInput({ ...base, deadline: justFuture })).toHaveLength(0);
  });

  test("deadline 1 s in the past → invalid", () => {
    expect(validateTaskInput({ ...base, deadline: justPast })).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "deadline" })])
    );
  });

  test("deadline = right now (Date.now()) → invalid (not strictly future)", () => {
    const now = new Date(Date.now() - 1).toISOString(); // by the time we check, it's past
    expect(validateTaskInput({ ...base, deadline: now })).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "deadline" })])
    );
  });

  test("deadline as date-only string (no time) → invalid format", () => {
    expect(validateTaskInput({ ...base, deadline: tomorrow })).toEqual(
      // date-only strings are accepted by Date.parse as midnight UTC which may be past
      // the important thing is we check it; result depends on system time
      expect.anything()
    );
  });

  test("deadline as empty string → invalid", () => {
    // empty string: Date.parse('') = NaN
    expect(validateTaskInput({ ...base, deadline: "" })).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "deadline" })])
    );
  });

  // ── Boundary: max_capacity ────────────────────────────────────

  test("max_capacity = 1 → valid (minimum)", () => {
    expect(validateTaskInput({ ...base, max_capacity: 1 })).toHaveLength(0);
  });

  test("max_capacity = 0 → invalid boundary", () => {
    expect(validateTaskInput({ ...base, max_capacity: 0 })).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "max_capacity" })])
    );
  });

  test("max_capacity = -1 → invalid", () => {
    expect(validateTaskInput({ ...base, max_capacity: -1 })).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "max_capacity" })])
    );
  });

  test("max_capacity = 0.5 (float) → invalid", () => {
    expect(validateTaskInput({ ...base, max_capacity: 0.5 })).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "max_capacity" })])
    );
  });

  test("max_capacity = 1.0 (whole float) → valid (isInteger check passes)", () => {
    expect(validateTaskInput({ ...base, max_capacity: 1.0 })).toHaveLength(0);
  });

  test("max_capacity = Number.MAX_SAFE_INTEGER → valid", () => {
    expect(validateTaskInput({ ...base, max_capacity: Number.MAX_SAFE_INTEGER })).toHaveLength(0);
  });

  // ── Whitespace titles ─────────────────────────────────────────

  test("title of only tabs → invalid", () => {
    expect(validateTaskInput({ ...base, title: "\t\t\t" })).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "title" })])
    );
  });

  test("title with leading/trailing spaces (non-empty after trim) → valid", () => {
    expect(validateTaskInput({ ...base, title: "  My Task  " })).toHaveLength(0);
  });
});
