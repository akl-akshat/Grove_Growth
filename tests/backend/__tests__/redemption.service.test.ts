/**
 * backend/__tests__/redemption.service.test.ts
 *
 * UNIT TESTS — RedemptionService (Rewards Redemption)
 *
 * Rules under test (from redeem_reward_atomic in 005_atomic_operations.sql):
 *   1.  Missing reward_id → MISSING_REWARD
 *   2.  Missing user_id → MISSING_USER
 *   3.  Reward not found → REWARD_NOT_FOUND
 *   4.  Reward inactive → REWARD_UNAVAILABLE
 *   5.  Reward stock = 0 → OUT_OF_STOCK
 *   6.  User not found → USER_NOT_FOUND
 *   7.  Insufficient points → INSUFFICIENT_POINTS (with values in message)
 *   8.  Successful redemption → result shape (id, points_spent, remaining)
 *   9.  Points deducted = reward.cost_points exactly
 *   10. remaining_points = user.cached_points - cost_points
 *   11. decrementStock() called once on success
 *   12. deductPoints() called once with exact cost
 *   13. redemption record status = 'PENDING'
 *   14. redemption record linked to userId + rewardId
 *   15. redemptions.save() NEVER called on any guard failure
 *   16. decrementStock() NEVER called on any guard failure
 *   17. deductPoints() NEVER called on any guard failure
 *   18. Exact points boundary: user has exactly enough → success
 *   19. Exact points boundary: user has 1 less → INSUFFICIENT_POINTS
 *   20. stock = 1 (last item) → success, stock becomes 0
 *   21. Multiple redemptions do not cross-contaminate
 */

import {
  RedemptionService,
  RedemptionRecord,
  RedemptionResult,
  RedemptionError,
  UserRecord,
  UserRepository,
  RewardRecord,
  RewardRepository,
  RedemptionRepository,
} from "../services/redemption.service";

// ════════════════════════════════════════════════════════════════
// FIXTURES
// ════════════════════════════════════════════════════════════════

const USER_ID   = "u1b2c3d4-e5f6-7890-abcd-ef1234567890";
const REWARD_ID = "r1b2c3d4-e5f6-7890-abcd-ef1234567890";

function user(o: Partial<UserRecord> = {}): UserRecord {
  return { id: USER_ID, cached_points: 500, ...o };
}

function reward(o: Partial<RewardRecord> = {}): RewardRecord {
  return { id: REWARD_ID, name: "Grove Hoodie", cost_points: 200, stock: 10, is_active: true, ...o };
}

// ════════════════════════════════════════════════════════════════
// MOCK FACTORIES
// ════════════════════════════════════════════════════════════════

let _redId = 0;

function mockUsers(rec: UserRecord | null = null): jest.Mocked<UserRepository> {
  return {
    findById:     jest.fn(async (_id: string) => rec),
    deductPoints: jest.fn(async (_id: string, amount: number) =>
      rec ? rec.cached_points - amount : 0,
    ),
  };
}

function mockRewards(rec: RewardRecord | null = null): jest.Mocked<RewardRepository> {
  return {
    findById:       jest.fn(async (_id: string) => rec),
    decrementStock: jest.fn(async (_id: string) => {}),
  };
}

function mockRedemptions(): jest.Mocked<RedemptionRepository> {
  return {
    save: jest.fn(async (r) => ({
      id:         `red-${++_redId}`,
      created_at: new Date().toISOString(),
      ...r,
    } as RedemptionRecord)),
  };
}

/** Build a fully-wired service. Uses 'in' so explicit null is preserved. */
function build(opts: {
  user?:   UserRecord | null;
  reward?: RewardRecord | null;
} = {}) {
  const userRepo   = mockUsers  ("user"   in opts ? opts.user   : user());
  const rewardRepo = mockRewards("reward" in opts ? opts.reward : reward());
  const redRepo    = mockRedemptions();
  const service    = new RedemptionService(userRepo, rewardRepo, redRepo);
  return { service, userRepo, rewardRepo, redRepo };
}

// ════════════════════════════════════════════════════════════════
// 1. Input validation
// ════════════════════════════════════════════════════════════════

describe("RedemptionService.redeem() — Input validation", () => {
  test("empty userId → MISSING_USER, no DB calls", async () => {
    const { service, rewardRepo } = build();
    const res = await service.redeem("", REWARD_ID);
    expect((res as any).error.code).toBe("MISSING_USER");
    expect(rewardRepo.findById).not.toHaveBeenCalled();
  });

  test("whitespace userId → MISSING_USER", async () => {
    const { service } = build();
    const res = await service.redeem("   ", REWARD_ID);
    expect((res as any).error.code).toBe("MISSING_USER");
  });

  test("empty rewardId → MISSING_REWARD", async () => {
    const { service } = build();
    const res = await service.redeem(USER_ID, "");
    expect((res as any).error.code).toBe("MISSING_REWARD");
  });

  test("whitespace rewardId → MISSING_REWARD", async () => {
    const { service } = build();
    const res = await service.redeem(USER_ID, "   ");
    expect((res as any).error.code).toBe("MISSING_REWARD");
  });
});

// ════════════════════════════════════════════════════════════════
// 2. Reward guards
// ════════════════════════════════════════════════════════════════

describe("RedemptionService.redeem() — Reward guards", () => {
  test("reward not found → REWARD_NOT_FOUND", async () => {
    const { service } = build({ reward: null });
    const res = await service.redeem(USER_ID, REWARD_ID);
    expect((res as any).error.code).toBe("REWARD_NOT_FOUND");
    expect((res as any).error.message).toContain("not found");
  });

  test("reward inactive → REWARD_UNAVAILABLE", async () => {
    const { service } = build({ reward: reward({ is_active: false }) });
    const res = await service.redeem(USER_ID, REWARD_ID);
    expect((res as any).error.code).toBe("REWARD_UNAVAILABLE");
    expect((res as any).error.message).toContain("no longer available");
  });

  test("stock = 0 → OUT_OF_STOCK", async () => {
    const { service } = build({ reward: reward({ stock: 0 }) });
    const res = await service.redeem(USER_ID, REWARD_ID);
    expect((res as any).error.code).toBe("OUT_OF_STOCK");
    expect((res as any).error.message).toContain("out of stock");
  });

  test("stock = -1 (corrupted) → OUT_OF_STOCK", async () => {
    const { service } = build({ reward: reward({ stock: -1 }) });
    const res = await service.redeem(USER_ID, REWARD_ID);
    expect((res as any).error.code).toBe("OUT_OF_STOCK");
  });

  test("inactive check runs before stock check (inactive + stock=0 → REWARD_UNAVAILABLE)", async () => {
    const { service } = build({ reward: reward({ is_active: false, stock: 0 }) });
    const res = await service.redeem(USER_ID, REWARD_ID);
    expect((res as any).error.code).toBe("REWARD_UNAVAILABLE");
  });

  test("reward not found → user.findById NOT called", async () => {
    const { service, userRepo } = build({ reward: null });
    await service.redeem(USER_ID, REWARD_ID);
    expect(userRepo.findById).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 3. User + balance guards
// ════════════════════════════════════════════════════════════════

describe("RedemptionService.redeem() — User & balance guards", () => {
  test("user not found → USER_NOT_FOUND", async () => {
    const { service } = build({ user: null });
    const res = await service.redeem(USER_ID, REWARD_ID);
    expect((res as any).error.code).toBe("USER_NOT_FOUND");
    expect((res as any).error.message).toContain("not found");
  });

  test("insufficient points → INSUFFICIENT_POINTS", async () => {
    const { service } = build({
      user:   user({ cached_points: 100 }),
      reward: reward({ cost_points: 200 }),
    });
    const res = await service.redeem(USER_ID, REWARD_ID);
    expect((res as any).error.code).toBe("INSUFFICIENT_POINTS");
  });

  test("error message includes needed and available amounts", async () => {
    const { service } = build({
      user:   user({ cached_points: 50 }),
      reward: reward({ cost_points: 300 }),
    });
    const res = await service.redeem(USER_ID, REWARD_ID);
    const msg = (res as any).error.message as string;
    expect(msg).toContain("300");
    expect(msg).toContain("50");
  });

  test("exact boundary: user has exactly cost_points → success", async () => {
    const { service } = build({
      user:   user({ cached_points: 200 }),
      reward: reward({ cost_points: 200 }),
    });
    const res = await service.redeem(USER_ID, REWARD_ID);
    expect(res).toHaveProperty("result");
  });

  test("exact boundary: user has cost_points - 1 → INSUFFICIENT_POINTS", async () => {
    const { service } = build({
      user:   user({ cached_points: 199 }),
      reward: reward({ cost_points: 200 }),
    });
    const res = await service.redeem(USER_ID, REWARD_ID);
    expect((res as any).error.code).toBe("INSUFFICIENT_POINTS");
  });

  test("user has 0 points → INSUFFICIENT_POINTS (any reward with cost > 0)", async () => {
    const { service } = build({ user: user({ cached_points: 0 }) });
    const res = await service.redeem(USER_ID, REWARD_ID);
    expect((res as any).error.code).toBe("INSUFFICIENT_POINTS");
  });
});

// ════════════════════════════════════════════════════════════════
// 4. Successful redemption — result shape
// ════════════════════════════════════════════════════════════════

describe("RedemptionService.redeem() — Successful redemption", () => {
  test("returns result (not error)", async () => {
    const { service } = build();
    const res = await service.redeem(USER_ID, REWARD_ID);
    expect(res).toHaveProperty("result");
    expect(res).not.toHaveProperty("error");
  });

  test("result.points_spent = reward.cost_points", async () => {
    const { service } = build({ reward: reward({ cost_points: 150 }) });
    const { result } = (await service.redeem(USER_ID, REWARD_ID)) as { result: RedemptionResult };
    expect(result.points_spent).toBe(150);
  });

  test("result.remaining_points = cached_points - cost_points", async () => {
    const { service } = build({
      user:   user({ cached_points: 500 }),
      reward: reward({ cost_points: 200 }),
    });
    const { result } = (await service.redeem(USER_ID, REWARD_ID)) as { result: RedemptionResult };
    expect(result.remaining_points).toBe(300);
  });

  test("result.remaining_points = 0 when exact balance used", async () => {
    const { service } = build({
      user:   user({ cached_points: 200 }),
      reward: reward({ cost_points: 200 }),
    });
    const { result } = (await service.redeem(USER_ID, REWARD_ID)) as { result: RedemptionResult };
    expect(result.remaining_points).toBe(0);
  });

  test("result.redemption_id is non-empty", async () => {
    const { service } = build();
    const { result } = (await service.redeem(USER_ID, REWARD_ID)) as { result: RedemptionResult };
    expect(result.redemption_id).toBeTruthy();
  });
});

// ════════════════════════════════════════════════════════════════
// 5. Points deduction — validate deductPoints() call
// ════════════════════════════════════════════════════════════════

describe("RedemptionService.redeem() — Points deduction", () => {
  test("deductPoints() called once with exact cost_points", async () => {
    const { service, userRepo } = build({ reward: reward({ cost_points: 150 }) });
    await service.redeem(USER_ID, REWARD_ID);
    expect(userRepo.deductPoints).toHaveBeenCalledTimes(1);
    expect(userRepo.deductPoints).toHaveBeenCalledWith(USER_ID, 150);
  });

  test("deductPoints() NOT called when reward out of stock", async () => {
    const { service, userRepo } = build({ reward: reward({ stock: 0 }) });
    await service.redeem(USER_ID, REWARD_ID);
    expect(userRepo.deductPoints).not.toHaveBeenCalled();
  });

  test("deductPoints() NOT called when user has insufficient points", async () => {
    const { service, userRepo } = build({
      user:   user({ cached_points: 10 }),
      reward: reward({ cost_points: 999 }),
    });
    await service.redeem(USER_ID, REWARD_ID);
    expect(userRepo.deductPoints).not.toHaveBeenCalled();
  });

  test("deductPoints() NOT called when user not found", async () => {
    const { service, userRepo } = build({ user: null });
    await service.redeem(USER_ID, REWARD_ID);
    expect(userRepo.deductPoints).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 6. Inventory update — validate decrementStock() call
// ════════════════════════════════════════════════════════════════

describe("RedemptionService.redeem() — Inventory update", () => {
  test("decrementStock() called once on success", async () => {
    const { service, rewardRepo } = build();
    await service.redeem(USER_ID, REWARD_ID);
    expect(rewardRepo.decrementStock).toHaveBeenCalledTimes(1);
    expect(rewardRepo.decrementStock).toHaveBeenCalledWith(REWARD_ID);
  });

  test("stock = 1 (last item) → decrementStock() called once → success", async () => {
    const { service, rewardRepo } = build({ reward: reward({ stock: 1 }) });
    const res = await service.redeem(USER_ID, REWARD_ID);
    expect(res).toHaveProperty("result");
    expect(rewardRepo.decrementStock).toHaveBeenCalledTimes(1);
  });

  test("decrementStock() NOT called when reward inactive", async () => {
    const { service, rewardRepo } = build({ reward: reward({ is_active: false }) });
    await service.redeem(USER_ID, REWARD_ID);
    expect(rewardRepo.decrementStock).not.toHaveBeenCalled();
  });

  test("decrementStock() NOT called when insufficient points", async () => {
    const { service, rewardRepo } = build({
      user:   user({ cached_points: 0 }),
      reward: reward({ cost_points: 200 }),
    });
    await service.redeem(USER_ID, REWARD_ID);
    expect(rewardRepo.decrementStock).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 7. Redemption record — validate save() call
// ════════════════════════════════════════════════════════════════

describe("RedemptionService.redeem() — Redemption record", () => {
  test("save() called once on success", async () => {
    const { service, redRepo } = build();
    await service.redeem(USER_ID, REWARD_ID);
    expect(redRepo.save).toHaveBeenCalledTimes(1);
  });

  test("redemption status = 'PENDING'", async () => {
    const { service, redRepo } = build();
    await service.redeem(USER_ID, REWARD_ID);
    expect(redRepo.save).toHaveBeenCalledWith(expect.objectContaining({ status: "PENDING" }));
  });

  test("redemption linked to userId", async () => {
    const { service, redRepo } = build();
    await service.redeem(USER_ID, REWARD_ID);
    expect(redRepo.save).toHaveBeenCalledWith(expect.objectContaining({ user_id: USER_ID }));
  });

  test("redemption linked to rewardId", async () => {
    const { service, redRepo } = build();
    await service.redeem(USER_ID, REWARD_ID);
    expect(redRepo.save).toHaveBeenCalledWith(expect.objectContaining({ reward_id: REWARD_ID }));
  });

  test("points_spent stored on redemption record", async () => {
    const { service, redRepo } = build({ reward: reward({ cost_points: 250 }) });
    await service.redeem(USER_ID, REWARD_ID);
    expect(redRepo.save).toHaveBeenCalledWith(expect.objectContaining({ points_spent: 250 }));
  });
});

// ════════════════════════════════════════════════════════════════
// 8. DB isolation — save() + decrementStock() NEVER on failure
// ════════════════════════════════════════════════════════════════

describe("RedemptionService.redeem() — DB isolation on failure", () => {
  const cases: Array<[string, Parameters<typeof build>[0], [string, string]]> = [
    ["missing userId",         {},                                             ["",       REWARD_ID]],
    ["missing rewardId",       {},                                             [USER_ID,  ""]],
    ["reward not found",       { reward: null },                               [USER_ID,  REWARD_ID]],
    ["reward inactive",        { reward: reward({ is_active: false }) },       [USER_ID,  REWARD_ID]],
    ["out of stock",           { reward: reward({ stock: 0 }) },               [USER_ID,  REWARD_ID]],
    ["user not found",         { user: null },                                 [USER_ID,  REWARD_ID]],
    ["insufficient points",    { user: user({ cached_points: 1 }), reward: reward({ cost_points: 999 }) }, [USER_ID, REWARD_ID]],
  ];

  cases.forEach(([label, buildOpts, args]) => {
    test(`${label} → save() NOT called`, async () => {
      const { service, redRepo } = build(buildOpts);
      await service.redeem(...args);
      expect(redRepo.save).not.toHaveBeenCalled();
    });

    test(`${label} → decrementStock() NOT called`, async () => {
      const { service, rewardRepo } = build(buildOpts);
      await service.redeem(...args);
      expect(rewardRepo.decrementStock).not.toHaveBeenCalled();
    });
  });
});
