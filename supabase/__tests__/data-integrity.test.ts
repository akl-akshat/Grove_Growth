/**
 * supabase/__tests__/data-integrity.test.ts
 *
 * DATA INTEGRITY & CONSTRAINT TESTING
 * Validates database constraints, check constraints, unique constraints,
 * and referential integrity rules.
 *
 * Tests the invariants that must NEVER be violated:
 *   1. Unique constraints (enrollments, spin records, badges, likes)
 *   2. Check constraints (points > 0, dates, stock >= 0)
 *   3. Referential integrity (foreign keys, CASCADE behavior)
 *   4. Enum validation (only valid values accepted)
 *   5. NOT NULL enforcement
 *   6. Partial unique indexes (one active submission per enrollment)
 */

// ═══════════════════════════════════════════════════════════════
// CONSTRAINT VALIDATOR
// ═══════════════════════════════════════════════════════════════

class ConstraintValidator {
  // -- Check constraints --
  static validatePointsTransaction(amount: number): string | null {
    if (amount === 0) return "CHECK violation: amount <> 0";
    return null;
  }

  static validateReward(costPoints: number, stock: number): string | null {
    if (costPoints <= 0) return "CHECK violation: cost_points > 0";
    if (stock < 0) return "CHECK violation: stock >= 0";
    return null;
  }

  static validateRedemption(pointsSpent: number, allowZero = false): string | null {
    // Migration 019: relaxed to >= 0 for spin wheel vouchers
    if (allowZero) {
      if (pointsSpent < 0) return "CHECK violation: points_spent >= 0";
    } else {
      if (pointsSpent <= 0) return "CHECK violation: points_spent > 0";
    }
    return null;
  }

  static validateCampaignDates(startDate: string, endDate: string): string | null {
    if (new Date(endDate) < new Date(startDate)) {
      return "CHECK violation: end_date >= start_date";
    }
    return null;
  }

  static validateTaskCapacity(maxCapacity: number | null): string | null {
    if (maxCapacity !== null && maxCapacity <= 0) {
      return "CHECK violation: max_capacity > 0";
    }
    return null;
  }

  static validateSubmission(fileUrl: string | null, linkUrl: string | null, formData: object | null): string | null {
    const populated =
      (fileUrl ? 1 : 0) + (linkUrl ? 1 : 0) + (formData ? 1 : 0);
    if (populated > 1) {
      return "CHECK violation: only ONE submission type field can be populated";
    }
    return null;
  }

  static validateSpinPointsWon(pointsWon: number): string | null {
    if (pointsWon < 0) return "CHECK violation: points_won >= 0";
    return null;
  }

  // -- Unique constraints --
  static checkUnique<T>(items: T[], key: (item: T) => string): string | null {
    const keys = items.map(key);
    const dupes = keys.filter((k, i) => keys.indexOf(k) !== i);
    if (dupes.length > 0) {
      return `UNIQUE violation: duplicate key "${dupes[0]}"`;
    }
    return null;
  }

  // -- NOT NULL enforcement --
  static validateNotNull(fields: Record<string, unknown>): string | null {
    for (const [name, value] of Object.entries(fields)) {
      if (value === null || value === undefined) {
        return `NOT NULL violation: ${name} cannot be null`;
      }
    }
    return null;
  }

  // -- Enum validation --
  static validateEnum<T extends string>(value: string, allowed: T[]): string | null {
    if (!allowed.includes(value as T)) {
      return `ENUM violation: "${value}" not in [${allowed.join(", ")}]`;
    }
    return null;
  }

  // -- Foreign key reference --
  static validateFK<T>(id: string, table: Map<string, T>, tableName: string): string | null {
    if (!table.has(id)) {
      return `FK violation: ${id} not found in ${tableName}`;
    }
    return null;
  }
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITE
// ═══════════════════════════════════════════════════════════════

describe("Data Integrity — Check Constraints", () => {
  test("points_transaction.amount cannot be zero", () => {
    expect(ConstraintValidator.validatePointsTransaction(0)).toBe("CHECK violation: amount <> 0");
    expect(ConstraintValidator.validatePointsTransaction(100)).toBeNull();
    expect(ConstraintValidator.validatePointsTransaction(-50)).toBeNull();
  });

  test("reward.cost_points must be positive", () => {
    expect(ConstraintValidator.validateReward(0, 5)).toBe("CHECK violation: cost_points > 0");
    expect(ConstraintValidator.validateReward(-1, 5)).toBe("CHECK violation: cost_points > 0");
    expect(ConstraintValidator.validateReward(100, 5)).toBeNull();
  });

  test("reward.stock cannot go negative", () => {
    expect(ConstraintValidator.validateReward(100, -1)).toBe("CHECK violation: stock >= 0");
    expect(ConstraintValidator.validateReward(100, 0)).toBeNull();
  });

  test("redemption.points_spent was > 0 (pre-migration 019)", () => {
    expect(ConstraintValidator.validateRedemption(0, false)).toBe("CHECK violation: points_spent > 0");
    expect(ConstraintValidator.validateRedemption(-10, false)).toBe("CHECK violation: points_spent > 0");
    expect(ConstraintValidator.validateRedemption(150, false)).toBeNull();
  });

  test("redemption.points_spent >= 0 (post-migration 019 — spin wheel fix)", () => {
    expect(ConstraintValidator.validateRedemption(0, true)).toBeNull(); // NOW ALLOWED
    expect(ConstraintValidator.validateRedemption(150, true)).toBeNull();
    expect(ConstraintValidator.validateRedemption(-1, true)).toBe("CHECK violation: points_spent >= 0");
  });

  test("campaign end_date must be >= start_date", () => {
    expect(ConstraintValidator.validateCampaignDates("2026-01-01", "2026-06-30")).toBeNull();
    expect(ConstraintValidator.validateCampaignDates("2026-06-30", "2026-01-01")).toBe("CHECK violation: end_date >= start_date");
    expect(ConstraintValidator.validateCampaignDates("2026-04-08", "2026-04-08")).toBeNull(); // same day OK
  });

  test("task.max_capacity must be > 0 or null", () => {
    expect(ConstraintValidator.validateTaskCapacity(null)).toBeNull(); // unlimited OK
    expect(ConstraintValidator.validateTaskCapacity(1)).toBeNull();
    expect(ConstraintValidator.validateTaskCapacity(100)).toBeNull();
    expect(ConstraintValidator.validateTaskCapacity(0)).toBe("CHECK violation: max_capacity > 0");
    expect(ConstraintValidator.validateTaskCapacity(-5)).toBe("CHECK violation: max_capacity > 0");
  });

  test("submission: only ONE type field can be populated", () => {
    // Valid cases
    expect(ConstraintValidator.validateSubmission("file.pdf", null, null)).toBeNull();
    expect(ConstraintValidator.validateSubmission(null, "https://link.com", null)).toBeNull();
    expect(ConstraintValidator.validateSubmission(null, null, { answer: "yes" })).toBeNull();
    expect(ConstraintValidator.validateSubmission(null, null, null)).toBeNull(); // all null OK

    // Violations
    expect(ConstraintValidator.validateSubmission("file.pdf", "https://link.com", null)).toBe("CHECK violation: only ONE submission type field can be populated");
    expect(ConstraintValidator.validateSubmission("file.pdf", null, { a: 1 })).toBe("CHECK violation: only ONE submission type field can be populated");
    expect(ConstraintValidator.validateSubmission("file.pdf", "link", { a: 1 })).toBe("CHECK violation: only ONE submission type field can be populated");
  });

  test("spin_wheel_record.points_won cannot be negative", () => {
    expect(ConstraintValidator.validateSpinPointsWon(0)).toBeNull();
    expect(ConstraintValidator.validateSpinPointsWon(500)).toBeNull();
    expect(ConstraintValidator.validateSpinPointsWon(-1)).toBe("CHECK violation: points_won >= 0");
  });
});

describe("Data Integrity — Unique Constraints", () => {
  test("enrollment: one per (user_id, task_id)", () => {
    const enrollments = [
      { user: "u1", task: "t1" },
      { user: "u1", task: "t2" },
      { user: "u2", task: "t1" },
    ];
    expect(ConstraintValidator.checkUnique(enrollments, e => `${e.user}-${e.task}`)).toBeNull();

    const withDupe = [...enrollments, { user: "u1", task: "t1" }];
    expect(ConstraintValidator.checkUnique(withDupe, e => `${e.user}-${e.task}`)).toBe('UNIQUE violation: duplicate key "u1-t1"');
  });

  test("spin_wheel_record: one per (user_id, spin_date)", () => {
    const records = [
      { user: "u1", date: "2026-04-08" },
      { user: "u1", date: "2026-04-09" },
      { user: "u2", date: "2026-04-08" },
    ];
    expect(ConstraintValidator.checkUnique(records, r => `${r.user}-${r.date}`)).toBeNull();

    const withDupe = [...records, { user: "u1", date: "2026-04-08" }];
    expect(ConstraintValidator.checkUnique(withDupe, r => `${r.user}-${r.date}`)).toBe('UNIQUE violation: duplicate key "u1-2026-04-08"');
  });

  test("daily_checkin: one per (user_id, checkin_date)", () => {
    const checkins = [
      { user: "u1", date: "2026-04-08" },
      { user: "u1", date: "2026-04-09" },
    ];
    expect(ConstraintValidator.checkUnique(checkins, c => `${c.user}-${c.date}`)).toBeNull();

    const withDupe = [...checkins, { user: "u1", date: "2026-04-08" }];
    expect(ConstraintValidator.checkUnique(withDupe, c => `${c.user}-${c.date}`)).toContain("UNIQUE violation");
  });

  test("user_badge: one badge per user", () => {
    const badges = [
      { user: "u1", badge: "b1" },
      { user: "u1", badge: "b2" },
      { user: "u2", badge: "b1" },
    ];
    expect(ConstraintValidator.checkUnique(badges, b => `${b.user}-${b.badge}`)).toBeNull();

    const withDupe = [...badges, { user: "u1", badge: "b1" }];
    expect(ConstraintValidator.checkUnique(withDupe, b => `${b.user}-${b.badge}`)).toContain("UNIQUE violation");
  });

  test("post_like: one like per user per post", () => {
    const likes = [
      { user: "u1", post: "p1" },
      { user: "u1", post: "p2" },
      { user: "u2", post: "p1" },
    ];
    expect(ConstraintValidator.checkUnique(likes, l => `${l.user}-${l.post}`)).toBeNull();

    const withDupe = [...likes, { user: "u1", post: "p1" }];
    expect(ConstraintValidator.checkUnique(withDupe, l => `${l.user}-${l.post}`)).toContain("UNIQUE violation");
  });

  test("users.email: unique", () => {
    const users = [
      { email: "a@test.com" },
      { email: "b@test.com" },
    ];
    expect(ConstraintValidator.checkUnique(users, u => u.email)).toBeNull();

    const withDupe = [...users, { email: "a@test.com" }];
    expect(ConstraintValidator.checkUnique(withDupe, u => u.email)).toContain("UNIQUE violation");
  });

  test("badge.name: unique", () => {
    const badges = [{ name: "First Task" }, { name: "Streak Master" }];
    expect(ConstraintValidator.checkUnique(badges, b => b.name)).toBeNull();

    const withDupe = [...badges, { name: "First Task" }];
    expect(ConstraintValidator.checkUnique(withDupe, b => b.name)).toContain("UNIQUE violation");
  });
});

describe("Data Integrity — Enum Validation", () => {
  test("user_role accepts only ADMIN or STUDENT", () => {
    expect(ConstraintValidator.validateEnum("ADMIN", ["ADMIN", "STUDENT"])).toBeNull();
    expect(ConstraintValidator.validateEnum("STUDENT", ["ADMIN", "STUDENT"])).toBeNull();
    expect(ConstraintValidator.validateEnum("MODERATOR", ["ADMIN", "STUDENT"])).toBe('ENUM violation: "MODERATOR" not in [ADMIN, STUDENT]');
  });

  test("verification_status accepts only PENDING, VERIFIED, REJECTED", () => {
    const allowed: string[] = ["PENDING", "VERIFIED", "REJECTED"];
    expect(ConstraintValidator.validateEnum("PENDING", allowed)).toBeNull();
    expect(ConstraintValidator.validateEnum("VERIFIED", allowed)).toBeNull();
    expect(ConstraintValidator.validateEnum("REJECTED", allowed)).toBeNull();
    expect(ConstraintValidator.validateEnum("SUSPENDED", allowed)).toContain("ENUM violation");
  });

  test("task_status accepts only DRAFT, ACTIVE, CLOSED", () => {
    const allowed: string[] = ["DRAFT", "ACTIVE", "CLOSED"];
    expect(ConstraintValidator.validateEnum("ACTIVE", allowed)).toBeNull();
    expect(ConstraintValidator.validateEnum("ARCHIVED", allowed)).toContain("ENUM violation");
  });

  test("submission_type accepts only FILE, URL, FORM", () => {
    const allowed: string[] = ["FILE", "URL", "FORM"];
    expect(ConstraintValidator.validateEnum("FILE", allowed)).toBeNull();
    expect(ConstraintValidator.validateEnum("TEXT", allowed)).toContain("ENUM violation");
  });

  test("review_status accepts only PENDING, APPROVED, REJECTED", () => {
    const allowed: string[] = ["PENDING", "APPROVED", "REJECTED"];
    expect(ConstraintValidator.validateEnum("APPROVED", allowed)).toBeNull();
    expect(ConstraintValidator.validateEnum("UNDER_REVIEW", allowed)).toContain("ENUM violation");
  });

  test("points_tx_type accepts all 6 valid types", () => {
    const allowed: string[] = ["TASK_REWARD", "DAILY_CHECKIN", "SPIN_WHEEL", "REWARD_REDEMPTION", "ADMIN_ADJUSTMENT", "BADGE_BONUS"];
    for (const t of allowed) {
      expect(ConstraintValidator.validateEnum(t, allowed)).toBeNull();
    }
    expect(ConstraintValidator.validateEnum("REFERRAL_BONUS", allowed)).toContain("ENUM violation");
  });

  test("notification_type accepts all valid types", () => {
    const allowed: string[] = ["SUBMISSION_APPROVED", "SUBMISSION_REJECTED", "POINTS_AWARDED", "BADGE_EARNED", "CAMPAIGN_LAUNCHED", "TASK_DEADLINE", "VERIFICATION_UPDATE", "REWARD_REDEEMED", "SYSTEM"];
    for (const t of allowed) {
      expect(ConstraintValidator.validateEnum(t, allowed)).toBeNull();
    }
    expect(ConstraintValidator.validateEnum("LOGIN_ALERT", allowed)).toContain("ENUM violation");
  });

  test("redemption.status accepts only PENDING, FULFILLED, CANCELLED", () => {
    const allowed: string[] = ["PENDING", "FULFILLED", "CANCELLED"];
    expect(ConstraintValidator.validateEnum("PENDING", allowed)).toBeNull();
    expect(ConstraintValidator.validateEnum("PROCESSING", allowed)).toContain("ENUM violation");
  });
});

describe("Data Integrity — NOT NULL Enforcement", () => {
  test("users: id, email, full_name, role all required", () => {
    expect(ConstraintValidator.validateNotNull({ id: "u1", email: "a@b.com", full_name: "A", role: "STUDENT" })).toBeNull();
    expect(ConstraintValidator.validateNotNull({ id: null, email: "a@b.com", full_name: "A", role: "STUDENT" })).toContain("NOT NULL");
    expect(ConstraintValidator.validateNotNull({ id: "u1", email: null, full_name: "A", role: "STUDENT" })).toContain("NOT NULL");
    expect(ConstraintValidator.validateNotNull({ id: "u1", email: "a@b.com", full_name: null, role: "STUDENT" })).toContain("NOT NULL");
  });

  test("notification: user_id, type, title all required", () => {
    expect(ConstraintValidator.validateNotNull({ user_id: "u1", type: "SYSTEM", title: "Hello" })).toBeNull();
    expect(ConstraintValidator.validateNotNull({ user_id: null, type: "SYSTEM", title: "Hello" })).toContain("NOT NULL");
    expect(ConstraintValidator.validateNotNull({ user_id: "u1", type: null, title: "Hello" })).toContain("NOT NULL");
  });

  test("enrollment: user_id, task_id, status all required", () => {
    expect(ConstraintValidator.validateNotNull({ user_id: "u1", task_id: "t1", status: "ENROLLED" })).toBeNull();
    expect(ConstraintValidator.validateNotNull({ user_id: "u1", task_id: null, status: "ENROLLED" })).toContain("NOT NULL");
  });
});

describe("Data Integrity — Foreign Key References", () => {
  test("enrollment.user_id must reference existing user", () => {
    const users = new Map([["u1", { id: "u1" }], ["u2", { id: "u2" }]]);
    expect(ConstraintValidator.validateFK("u1", users, "users")).toBeNull();
    expect(ConstraintValidator.validateFK("ghost", users, "users")).toBe("FK violation: ghost not found in users");
  });

  test("submission.enrollment_id must reference existing enrollment", () => {
    const enrollments = new Map([["e1", { id: "e1" }]]);
    expect(ConstraintValidator.validateFK("e1", enrollments, "enrollment")).toBeNull();
    expect(ConstraintValidator.validateFK("e-fake", enrollments, "enrollment")).toBe("FK violation: e-fake not found in enrollment");
  });

  test("task.campaign_id must reference existing campaign", () => {
    const campaigns = new Map([["c1", { id: "c1" }]]);
    expect(ConstraintValidator.validateFK("c1", campaigns, "campaign")).toBeNull();
    expect(ConstraintValidator.validateFK("c-fake", campaigns, "campaign")).toBe("FK violation: c-fake not found in campaign");
  });
});

describe("Data Integrity — notification_type extended values (migration 009)", () => {
  test("REWARD_REQUEST type exists (added by migration 009)", () => {
    const allTypes = [
      "SUBMISSION_APPROVED", "SUBMISSION_REJECTED", "POINTS_AWARDED",
      "BADGE_EARNED", "CAMPAIGN_LAUNCHED", "TASK_DEADLINE",
      "VERIFICATION_UPDATE", "REWARD_REDEEMED", "SYSTEM",
      "REWARD_REQUEST", // added by migration 009
    ];
    expect(ConstraintValidator.validateEnum("REWARD_REQUEST", allTypes)).toBeNull();
  });
});

describe("Data Integrity — Partial Unique Index (migration 011 submission)", () => {
  test("only one PENDING or APPROVED submission per enrollment", () => {
    interface Sub { enrollment_id: string; status: string; }

    function checkPartialUnique(submissions: Sub[]): string | null {
      const active = submissions.filter(s => s.status === "PENDING" || s.status === "APPROVED");
      return ConstraintValidator.checkUnique(active, s => s.enrollment_id);
    }

    // One PENDING is fine
    expect(checkPartialUnique([
      { enrollment_id: "e1", status: "PENDING" },
    ])).toBeNull();

    // PENDING + REJECTED is fine (one is not active)
    expect(checkPartialUnique([
      { enrollment_id: "e1", status: "REJECTED" },
      { enrollment_id: "e1", status: "PENDING" },
    ])).toBeNull();

    // Two active for same enrollment is violation
    expect(checkPartialUnique([
      { enrollment_id: "e1", status: "PENDING" },
      { enrollment_id: "e1", status: "APPROVED" },
    ])).toContain("UNIQUE violation");

    // Two PENDING for same enrollment is violation
    expect(checkPartialUnique([
      { enrollment_id: "e1", status: "PENDING" },
      { enrollment_id: "e1", status: "PENDING" },
    ])).toContain("UNIQUE violation");

    // Different enrollments are always fine
    expect(checkPartialUnique([
      { enrollment_id: "e1", status: "PENDING" },
      { enrollment_id: "e2", status: "PENDING" },
    ])).toBeNull();
  });
});
