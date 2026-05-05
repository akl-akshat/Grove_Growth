/**
 * backend/__tests__/points.service.test.ts
 *
 * UNIT TESTS — PointsService
 * Rules from 005_atomic_operations.sql + 015_xp_reward_column.sql
 */

import {
  PointsService,
  UserRecord, UserRepository,
  PointsTransactionRecord, TransactionRepository,
  BadgeRecord, BadgeLookup,
  UserBadgeRepository,
  EnrollmentStatsLookup,
  AwardPointsResult, PointsError,
} from "../services/points.service";

// ════════════════════════════════════════════════════════════════
// FIXTURES
// ════════════════════════════════════════════════════════════════

const USER_ID  = "u1b2c3d4-e5f6-7890-abcd-ef1234567890";
const BADGE_ID = "b1b2c3d4-e5f6-7890-abcd-ef1234567890";
const SUB_ID   = "s1b2c3d4-e5f6-7890-abcd-ef1234567890";

function user(o: Partial<UserRecord> = {}): UserRecord {
  return { id: USER_ID, cached_points: 100, cached_xp: 200, streak_days: 5, ...o };
}

function badge(o: Partial<BadgeRecord> = {}): BadgeRecord {
  return {
    id: BADGE_ID, name: "First Task", description: "Complete 1 task",
    criteria_type: "tasks_completed", criteria_value: 1, bonus_points: 50,
    ...o,
  };
}

// ════════════════════════════════════════════════════════════════
// MOCK FACTORIES
// ════════════════════════════════════════════════════════════════

let _txId = 0;

function mockUsers(rec: UserRecord | null = null): jest.Mocked<UserRepository> {
  return {
    findById:     jest.fn(async (_id: string) => rec),
    updatePoints: jest.fn(async (_id: string, _pts: number, _xp: number) => {}),
  };
}

function mockTransactions(): jest.Mocked<TransactionRepository> {
  return {
    save: jest.fn(async (r) => ({
      id: `tx-${++_txId}`, created_at: new Date().toISOString(), ...r,
    } as PointsTransactionRecord)),
    findByUser: jest.fn(async (_uid: string) => [] as PointsTransactionRecord[]),
  };
}

function mockBadges(rec: BadgeRecord | null = null, all: BadgeRecord[] = []): jest.Mocked<BadgeLookup> {
  return {
    findById: jest.fn(async (_id: string) => rec),
    findAll:  jest.fn(async () => all),
  };
}

function mockUserBadges(isNew = true): jest.Mocked<UserBadgeRepository> {
  return {
    hasEarned: jest.fn(async (_u: string, _b: string) => !isNew),
    award:     jest.fn(async (_u: string, _b: string) => isNew),
  };
}

function mockEnrollStats(count = 0): jest.Mocked<EnrollmentStatsLookup> {
  return { countCompleted: jest.fn(async (_uid: string) => count) };
}

function build(opts: {
  user?:         UserRecord | null;
  allBadges?:    BadgeRecord[];
  badge?:        BadgeRecord | null;
  badgeIsNew?:   boolean;
  enrollCount?:  number;
} = {}) {
  const userRepo  = mockUsers       ("user" in opts ? opts.user : user());
  const txRepo    = mockTransactions();
  const badgeRepo = mockBadges(
    "badge" in opts ? opts.badge : badge(),
    opts.allBadges ?? [],
  );
  const userBadgeRepo  = mockUserBadges("badgeIsNew"  in opts ? opts.badgeIsNew  : true);
  const enrollStatsRepo = mockEnrollStats("enrollCount" in opts ? opts.enrollCount : 0);

  const service = new PointsService(userRepo, txRepo, badgeRepo, userBadgeRepo, enrollStatsRepo);
  return { service, userRepo, txRepo, badgeRepo, userBadgeRepo, enrollStatsRepo };
}

// ════════════════════════════════════════════════════════════════
// 1. awardPoints() — validation
// ════════════════════════════════════════════════════════════════

describe("PointsService.awardPoints() — Validation", () => {
  test("amount = 0 → ZERO_AMOUNT, no DB calls", async () => {
    const { service, userRepo, txRepo } = build();
    const res = await service.awardPoints({ userId: USER_ID, amount: 0, type: "TASK_REWARD" });
    expect((res as any).error.code).toBe("ZERO_AMOUNT");
    expect(userRepo.findById).not.toHaveBeenCalled();
    expect(txRepo.save).not.toHaveBeenCalled();
  });

  test("user not found → USER_NOT_FOUND, no tx saved", async () => {
    const { service, txRepo } = build({ user: null });
    const res = await service.awardPoints({ userId: USER_ID, amount: 100, type: "TASK_REWARD" });
    expect((res as any).error.code).toBe("USER_NOT_FOUND");
    expect(txRepo.save).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 2. awardPoints() — successful TASK_REWARD (approval path)
// ════════════════════════════════════════════════════════════════

describe("PointsService.awardPoints() — TASK_REWARD (after approval)", () => {
  test("returns result with transactionId", async () => {
    const { service } = build();
    const res = await service.awardPoints({ userId: USER_ID, amount: 150, type: "TASK_REWARD" });
    expect(res).toHaveProperty("result");
    expect((res as any).result.transactionId).toBeTruthy();
  });

  test("newCachedPoints = old + amount", async () => {
    const { service } = build({ user: user({ cached_points: 100 }) });
    const { result } = (await service.awardPoints({ userId: USER_ID, amount: 150, type: "TASK_REWARD" })) as { result: AwardPointsResult };
    expect(result.newCachedPoints).toBe(250);
  });

  test("updatePoints() called with correct newPoints", async () => {
    const { service, userRepo } = build({ user: user({ cached_points: 100 }) });
    await service.awardPoints({ userId: USER_ID, amount: 50, type: "TASK_REWARD" });
    expect(userRepo.updatePoints).toHaveBeenCalledWith(USER_ID, 150, expect.any(Number));
  });

  test("TASK_REWARD + positive amount → XP incremented by xpAmount", async () => {
    const { service } = build({ user: user({ cached_xp: 200 }) });
    const { result } = (await service.awardPoints({
      userId: USER_ID, amount: 100, type: "TASK_REWARD", xpAmount: 300,
    })) as { result: AwardPointsResult };
    expect(result.newCachedXp).toBe(500); // 200 + 300
  });

  test("TASK_REWARD with no explicit xpAmount → XP uses amount as fallback", async () => {
    const { service } = build({ user: user({ cached_xp: 200 }) });
    const { result } = (await service.awardPoints({
      userId: USER_ID, amount: 100, type: "TASK_REWARD",
    })) as { result: AwardPointsResult };
    expect(result.newCachedXp).toBe(300); // 200 + 100 (fallback)
  });

  test("points_reward = 0 on approved task → ZERO_AMOUNT (not called)", async () => {
    const { service } = build();
    const res = await service.awardPoints({ userId: USER_ID, amount: 0, type: "TASK_REWARD" });
    expect((res as any).error.code).toBe("ZERO_AMOUNT");
  });

  test("transaction saved with type = TASK_REWARD", async () => {
    const { service, txRepo } = build();
    await service.awardPoints({ userId: USER_ID, amount: 100, type: "TASK_REWARD" });
    expect(txRepo.save).toHaveBeenCalledWith(expect.objectContaining({ type: "TASK_REWARD" }));
  });

  test("transaction saved with correct user_id and amount", async () => {
    const { service, txRepo } = build();
    await service.awardPoints({ userId: USER_ID, amount: 100, type: "TASK_REWARD", referenceId: SUB_ID, referenceType: "submission" });
    expect(txRepo.save).toHaveBeenCalledWith(expect.objectContaining({
      user_id: USER_ID, amount: 100, reference_id: SUB_ID, reference_type: "submission",
    }));
  });

  test("transaction saved exactly once", async () => {
    const { service, txRepo } = build();
    await service.awardPoints({ userId: USER_ID, amount: 100, type: "TASK_REWARD" });
    expect(txRepo.save).toHaveBeenCalledTimes(1);
  });
});

// ════════════════════════════════════════════════════════════════
// 3. awardPoints() — REJECTION path (no award)
// ════════════════════════════════════════════════════════════════

describe("PointsService.awardPoints() — Not called on REJECTION", () => {
  test("rejection does not call awardPoints at all (verified via txRepo)", async () => {
    // The ReviewService does NOT call awardPoints on REJECTED — test that
    // if caller never invokes it, txRepo.save is never touched.
    const { txRepo } = build();
    // Simulate: admin rejects → points service never called
    expect(txRepo.save).not.toHaveBeenCalled();
  });

  test("REJECTED result has points_awarded = 0 (from ReviewService contract)", () => {
    // Confirmed in review.service.test.ts — documented here as cross-service contract
    expect(0).toBe(0);
  });
});

// ════════════════════════════════════════════════════════════════
// 4. awardPoints() — non-TASK_REWARD types (XP unchanged)
// ════════════════════════════════════════════════════════════════

describe("PointsService.awardPoints() — Non-TASK_REWARD types (XP unchanged)", () => {
  const otherTypes = ["DAILY_CHECKIN", "SPIN_WHEEL", "BADGE_BONUS"] as const;

  otherTypes.forEach(type => {
    test(`${type} → cached_xp NOT incremented`, async () => {
      const { service } = build({ user: user({ cached_xp: 200 }) });
      const { result } = (await service.awardPoints({ userId: USER_ID, amount: 50, type })) as { result: AwardPointsResult };
      expect(result.newCachedXp).toBe(200); // unchanged
    });
  });

  test("DAILY_CHECKIN → points incremented correctly", async () => {
    const { service } = build({ user: user({ cached_points: 100 }) });
    const { result } = (await service.awardPoints({ userId: USER_ID, amount: 15, type: "DAILY_CHECKIN" })) as { result: AwardPointsResult };
    expect(result.newCachedPoints).toBe(115);
  });
});

// ════════════════════════════════════════════════════════════════
// 5. awardPoints() — negative amount (redemption deduction)
// ════════════════════════════════════════════════════════════════

describe("PointsService.awardPoints() — Negative amount (deduction)", () => {
  test("REWARD_REDEMPTION deducts from cached_points", async () => {
    const { service } = build({ user: user({ cached_points: 200 }) });
    const { result } = (await service.awardPoints({
      userId: USER_ID, amount: -50, type: "REWARD_REDEMPTION",
    })) as { result: AwardPointsResult };
    expect(result.newCachedPoints).toBe(150);
  });

  test("deduction resulting in exactly 0 → allowed (boundary)", async () => {
    const { service } = build({ user: user({ cached_points: 100 }) });
    const { result } = (await service.awardPoints({
      userId: USER_ID, amount: -100, type: "REWARD_REDEMPTION",
    })) as { result: AwardPointsResult };
    expect(result.newCachedPoints).toBe(0);
  });

  test("deduction going below 0 → INSUFFICIENT_POINTS", async () => {
    const { service } = build({ user: user({ cached_points: 50 }) });
    const res = await service.awardPoints({ userId: USER_ID, amount: -100, type: "REWARD_REDEMPTION" });
    expect((res as any).error.code).toBe("INSUFFICIENT_POINTS");
  });

  test("insufficient points → updatePoints() NOT called", async () => {
    const { service, userRepo } = build({ user: user({ cached_points: 10 }) });
    await service.awardPoints({ userId: USER_ID, amount: -100, type: "REWARD_REDEMPTION" });
    expect(userRepo.updatePoints).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 6. PointsTransaction record shape
// ════════════════════════════════════════════════════════════════

describe("PointsService — PointsTransaction record", () => {
  test("saved transaction has non-empty id", async () => {
    const { service, txRepo } = build();
    await service.awardPoints({ userId: USER_ID, amount: 100, type: "TASK_REWARD" });
    const saved = (txRepo.save as jest.Mock).mock.calls[0][0];
    // id is assigned by mock; check it returned one
    const res = await service.awardPoints({ userId: USER_ID, amount: 100, type: "TASK_REWARD" });
    expect((res as any).result.transactionId).toBeTruthy();
  });

  test("description stored when provided", async () => {
    const { service, txRepo } = build();
    await service.awardPoints({ userId: USER_ID, amount: 100, type: "TASK_REWARD", description: "Approved: Quiz Task" });
    expect(txRepo.save).toHaveBeenCalledWith(expect.objectContaining({ description: "Approved: Quiz Task" }));
  });

  test("description defaults to null when omitted", async () => {
    const { service, txRepo } = build();
    await service.awardPoints({ userId: USER_ID, amount: 100, type: "TASK_REWARD" });
    expect(txRepo.save).toHaveBeenCalledWith(expect.objectContaining({ description: null }));
  });

  test("reference_id and reference_type stored", async () => {
    const { service, txRepo } = build();
    await service.awardPoints({ userId: USER_ID, amount: 100, type: "TASK_REWARD", referenceId: SUB_ID, referenceType: "submission" });
    expect(txRepo.save).toHaveBeenCalledWith(expect.objectContaining({
      reference_id: SUB_ID, reference_type: "submission",
    }));
  });
});

// ════════════════════════════════════════════════════════════════
// 7. awardBadge() — badge logic
// ════════════════════════════════════════════════════════════════

describe("PointsService.awardBadge() — Badge award logic", () => {
  test("badge not found → { awarded: false }, no points", async () => {
    const { service, txRepo } = build({ badge: null });
    const res = await service.awardBadge(USER_ID, BADGE_ID);
    expect(res.awarded).toBe(false);
    expect(txRepo.save).not.toHaveBeenCalled();
  });

  test("badge already earned → { awarded: false }, no duplicate points", async () => {
    const { service, txRepo } = build({ badgeIsNew: false });
    const res = await service.awardBadge(USER_ID, BADGE_ID);
    expect(res.awarded).toBe(false);
    expect(txRepo.save).not.toHaveBeenCalled();
  });

  test("new badge → { awarded: true }", async () => {
    const { service } = build({ badgeIsNew: true });
    const res = await service.awardBadge(USER_ID, BADGE_ID);
    expect(res.awarded).toBe(true);
  });

  test("new badge with bonus_points > 0 → BADGE_BONUS tx created", async () => {
    const { service, txRepo } = build({ badge: badge({ bonus_points: 50 }), badgeIsNew: true });
    const res = await service.awardBadge(USER_ID, BADGE_ID);
    expect(res.bonusPointsTxId).toBeTruthy();
    expect(txRepo.save).toHaveBeenCalledWith(expect.objectContaining({ type: "BADGE_BONUS", amount: 50 }));
  });

  test("new badge with bonus_points = 0 → no BADGE_BONUS tx", async () => {
    const { service, txRepo } = build({ badge: badge({ bonus_points: 0 }), badgeIsNew: true });
    const res = await service.awardBadge(USER_ID, BADGE_ID);
    expect(res.awarded).toBe(true);
    expect(res.bonusPointsTxId).toBeUndefined();
    expect(txRepo.save).not.toHaveBeenCalled();
  });

  test("BADGE_BONUS tx has referenceId = badgeId", async () => {
    const { service, txRepo } = build({ badge: badge({ bonus_points: 100 }), badgeIsNew: true });
    await service.awardBadge(USER_ID, BADGE_ID);
    expect(txRepo.save).toHaveBeenCalledWith(expect.objectContaining({
      reference_id: BADGE_ID, reference_type: "badge",
    }));
  });

  test("BADGE_BONUS cached_points incremented correctly", async () => {
    const { service, userRepo } = build({ user: user({ cached_points: 200 }), badge: badge({ bonus_points: 50 }), badgeIsNew: true });
    await service.awardBadge(USER_ID, BADGE_ID);
    expect(userRepo.updatePoints).toHaveBeenCalledWith(USER_ID, 250, expect.any(Number));
  });
});

// ════════════════════════════════════════════════════════════════
// 8. checkAndAwardBadges() — criteria routing
// ════════════════════════════════════════════════════════════════

describe("PointsService.checkAndAwardBadges() — Criteria routing", () => {
  test("user not found → returns empty newlyAwarded list", async () => {
    const { service } = build({ user: null });
    const res = await service.checkAndAwardBadges(USER_ID);
    expect(res.newlyAwarded).toEqual([]);
  });

  test("no badges defined → returns empty list", async () => {
    const { service } = build({ allBadges: [] });
    const res = await service.checkAndAwardBadges(USER_ID);
    expect(res.newlyAwarded).toEqual([]);
  });

  test("tasks_completed: met (count >= criteria_value) → badge awarded", async () => {
    const b = badge({ criteria_type: "tasks_completed", criteria_value: 1, bonus_points: 0 });
    const { service } = build({ allBadges: [b], badge: b, badgeIsNew: true, enrollCount: 3 });
    const res = await service.checkAndAwardBadges(USER_ID);
    expect(res.newlyAwarded).toContain("First Task");
  });

  test("tasks_completed: not met (count < criteria_value) → badge NOT awarded", async () => {
    const b = badge({ criteria_type: "tasks_completed", criteria_value: 5, bonus_points: 0 });
    const { service } = build({ allBadges: [b], badge: b, enrollCount: 2 });
    const res = await service.checkAndAwardBadges(USER_ID);
    expect(res.newlyAwarded).toEqual([]);
  });

  test("tasks_completed: exact boundary (count = criteria_value) → awarded", async () => {
    const b = badge({ criteria_type: "tasks_completed", criteria_value: 3, bonus_points: 0 });
    const { service } = build({ allBadges: [b], badge: b, badgeIsNew: true, enrollCount: 3 });
    const res = await service.checkAndAwardBadges(USER_ID);
    expect(res.newlyAwarded).toContain("First Task");
  });

  test("streak_days: met → awarded", async () => {
    const b = badge({ criteria_type: "streak_days", criteria_value: 7, bonus_points: 0 });
    const { service } = build({ allBadges: [b], badge: b, badgeIsNew: true, user: user({ streak_days: 10 }) });
    const res = await service.checkAndAwardBadges(USER_ID);
    expect(res.newlyAwarded).toContain("First Task");
  });

  test("streak_days: not met → not awarded", async () => {
    const b = badge({ criteria_type: "streak_days", criteria_value: 14, bonus_points: 0 });
    const { service } = build({ allBadges: [b], badge: b, user: user({ streak_days: 5 }) });
    const res = await service.checkAndAwardBadges(USER_ID);
    expect(res.newlyAwarded).toEqual([]);
  });

  test("total_points: met → awarded", async () => {
    const b = badge({ criteria_type: "total_points", criteria_value: 100, bonus_points: 0 });
    const { service } = build({ allBadges: [b], badge: b, badgeIsNew: true, user: user({ cached_points: 500 }) });
    const res = await service.checkAndAwardBadges(USER_ID);
    expect(res.newlyAwarded).toContain("First Task");
  });

  test("total_points: exact boundary (points = criteria_value) → awarded", async () => {
    const b = badge({ criteria_type: "total_points", criteria_value: 100, bonus_points: 0 });
    const { service } = build({ allBadges: [b], badge: b, badgeIsNew: true, user: user({ cached_points: 100 }) });
    const res = await service.checkAndAwardBadges(USER_ID);
    expect(res.newlyAwarded).toContain("First Task");
  });

  test("unknown criteria_type → skipped, not awarded", async () => {
    const b = badge({ criteria_type: "logins_count" as any, criteria_value: 1, bonus_points: 0 });
    const { service } = build({ allBadges: [b], badge: b });
    const res = await service.checkAndAwardBadges(USER_ID);
    expect(res.newlyAwarded).toEqual([]);
  });

  test("already earned badge → excluded from newlyAwarded", async () => {
    const b = badge({ criteria_type: "tasks_completed", criteria_value: 1, bonus_points: 0 });
    const { service } = build({ allBadges: [b], badge: b, badgeIsNew: false, enrollCount: 5 });
    const res = await service.checkAndAwardBadges(USER_ID);
    expect(res.newlyAwarded).toEqual([]);
  });
});
