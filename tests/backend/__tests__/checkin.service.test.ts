/**
 * backend/__tests__/checkin.service.test.ts
 *
 * UNIT TESTS — CheckinService (Daily Check-in)
 *
 * Rules under test (from daily_checkin_atomic in 005_atomic_operations.sql):
 *
 *   calculateStreakPoints():
 *     - streak 1-2  → 10 pts
 *     - streak 3-6  → 15 pts
 *     - streak 7-13 → 20 pts
 *     - streak 14-29 → 30 pts
 *     - streak 30+  → 50 pts
 *
 *   computeNewStreak():
 *     - no prior check-in      → streak = 1
 *     - last = yesterday       → streak + 1
 *     - last = 2+ days ago     → streak = 1 (reset)
 *     - last = today           → still 1 (would already be blocked by duplicate guard)
 *
 *   CheckinService.checkIn():
 *     1.  First check-in → success
 *     2.  Same-day check-in → ALREADY_CHECKED_IN (unique constraint)
 *     3.  Missing userId → MISSING_USER
 *     4.  User not found → USER_NOT_FOUND
 *     5.  Points awarded = calculateStreakPoints(newStreak)
 *     6.  total_points = cached_points + points_earned
 *     7.  streak_days incremented correctly
 *     8.  streak resets on gap > 1 day
 *     9.  checkin record saved with correct fields
 *     10. points.award() called with correct amount and description
 *     11. users.updateStreak() called with new streak + today
 *     12. save() + award() + updateStreak() NOT called on any failure
 *     13. "today" is injected → 100% deterministic date control
 */

import {
  CheckinService,
  CheckinResult,
  CheckinError,
  CheckinRecord,
  CheckinRepository,
  UserRecord,
  UserRepository,
  PointsGateway,
  calculateStreakPoints,
  computeNewStreak,
} from "../services/checkin.service";

// ════════════════════════════════════════════════════════════════
// CONSTANTS — fixed "today" for all tests
// ════════════════════════════════════════════════════════════════

const TODAY     = "2024-06-15";
const YESTERDAY = "2024-06-14";
const TWO_DAYS  = "2024-06-13";
const USER_ID   = "u1b2c3d4-e5f6-7890-abcd-ef1234567890";

const getToday = () => TODAY;   // injected clock

// ════════════════════════════════════════════════════════════════
// FIXTURES
// ════════════════════════════════════════════════════════════════

function user(o: Partial<UserRecord> = {}): UserRecord {
  return { id: USER_ID, cached_points: 100, streak_days: 0, last_checkin_date: null, ...o };
}

function checkinRecord(o: Partial<CheckinRecord> = {}): CheckinRecord {
  return {
    id: "ci-1", user_id: USER_ID, checkin_date: TODAY,
    points_earned: 10, streak_count: 1, created_at: new Date().toISOString(),
    ...o,
  };
}

// ════════════════════════════════════════════════════════════════
// MOCK FACTORIES
// ════════════════════════════════════════════════════════════════

let _ciId = 0;

function mockUsers(rec: UserRecord | null = null): jest.Mocked<UserRepository> {
  return {
    findById:      jest.fn(async (_id: string) => rec),
    updateStreak:  jest.fn(async (_id: string, _s: number, _d: string, _p: number) => {}),
  };
}

function mockCheckins(existing: CheckinRecord | null = null): jest.Mocked<CheckinRepository> {
  return {
    findByUserAndDate: jest.fn(async (_uid: string, _date: string) => existing),
    save: jest.fn(async (r) => ({
      id: `ci-${++_ciId}`, created_at: new Date().toISOString(), ...r,
    } as CheckinRecord)),
  };
}

function mockPoints(): jest.Mocked<PointsGateway> {
  return { award: jest.fn(async (_uid: string, _amt: number, _desc: string) => {}) };
}

/** Build a fully-wired service. Uses 'in' so explicit null is preserved. */
function build(opts: {
  user?:     UserRecord | null;
  existing?: CheckinRecord | null;
} = {}) {
  const userRepo    = mockUsers   ("user"     in opts ? opts.user     : user());
  const checkinRepo = mockCheckins("existing" in opts ? opts.existing : null);
  const pointsRepo  = mockPoints();
  const service     = new CheckinService(userRepo, checkinRepo, pointsRepo, getToday);
  return { service, userRepo, checkinRepo, pointsRepo };
}

// ════════════════════════════════════════════════════════════════
// 1. calculateStreakPoints() — pure function
// ════════════════════════════════════════════════════════════════

describe("calculateStreakPoints() — streak-scaled points", () => {
  const cases: [number, number][] = [
    [1,  10], [2,  10],        // baseline: 10 pts
    [3,  15], [6,  15],        // streak 3–6: 15 pts
    [7,  20], [13, 20],        // streak 7–13: 20 pts
    [14, 30], [29, 30],        // streak 14–29: 30 pts
    [30, 50], [365, 50],       // streak 30+: 50 pts
  ];

  cases.forEach(([streak, pts]) => {
    test(`streak ${streak} → ${pts} pts`, () => {
      expect(calculateStreakPoints(streak)).toBe(pts);
    });
  });

  // Exact boundary values
  test("streak 3 is minimum for 15 pts (boundary)", () => expect(calculateStreakPoints(3)).toBe(15));
  test("streak 2 is maximum for 10 pts (below boundary)", () => expect(calculateStreakPoints(2)).toBe(10));
  test("streak 7 is minimum for 20 pts (boundary)", () => expect(calculateStreakPoints(7)).toBe(20));
  test("streak 6 is maximum for 15 pts (below boundary)", () => expect(calculateStreakPoints(6)).toBe(15));
  test("streak 14 is minimum for 30 pts (boundary)", () => expect(calculateStreakPoints(14)).toBe(30));
  test("streak 13 is maximum for 20 pts (below boundary)", () => expect(calculateStreakPoints(13)).toBe(20));
  test("streak 30 is minimum for 50 pts (boundary)", () => expect(calculateStreakPoints(30)).toBe(50));
  test("streak 29 is maximum for 30 pts (below boundary)", () => expect(calculateStreakPoints(29)).toBe(30));
});

// ════════════════════════════════════════════════════════════════
// 2. computeNewStreak() — pure function
// ════════════════════════════════════════════════════════════════

describe("computeNewStreak() — streak continuation logic", () => {
  test("no prior check-in (null) → streak = 1", () => {
    expect(computeNewStreak(null, TODAY, 0)).toBe(1);
  });

  test("last = yesterday → streak incremented", () => {
    expect(computeNewStreak(YESTERDAY, TODAY, 5)).toBe(6);
  });

  test("last = 2 days ago → streak reset to 1", () => {
    expect(computeNewStreak(TWO_DAYS, TODAY, 10)).toBe(1);
  });

  test("last = 30 days ago → streak reset to 1", () => {
    expect(computeNewStreak("2024-05-01", TODAY, 15)).toBe(1);
  });

  test("last = yesterday, current streak 1 → becomes 2", () => {
    expect(computeNewStreak(YESTERDAY, TODAY, 1)).toBe(2);
  });

  test("last = yesterday, current streak 29 → becomes 30 (hits max tier)", () => {
    expect(computeNewStreak(YESTERDAY, TODAY, 29)).toBe(30);
  });

  test("last = today itself → treated as gap (reset) — duplicate guard would catch this first", () => {
    // Today is not yesterday, so streak resets (service prevents this via duplicate check anyway)
    expect(computeNewStreak(TODAY, TODAY, 5)).toBe(1);
  });
});

// ════════════════════════════════════════════════════════════════
// 3. Input validation
// ════════════════════════════════════════════════════════════════

describe("CheckinService.checkIn() — Input validation", () => {
  test("empty userId → MISSING_USER, no DB calls", async () => {
    const { service, userRepo } = build();
    const res = await service.checkIn("");
    expect((res as any).error.code).toBe("MISSING_USER");
    expect(userRepo.findById).not.toHaveBeenCalled();
  });

  test("whitespace userId → MISSING_USER", async () => {
    const { service } = build();
    const res = await service.checkIn("   ");
    expect((res as any).error.code).toBe("MISSING_USER");
  });
});

// ════════════════════════════════════════════════════════════════
// 4. User guard
// ════════════════════════════════════════════════════════════════

describe("CheckinService.checkIn() — User guard", () => {
  test("user not found → USER_NOT_FOUND", async () => {
    const { service } = build({ user: null });
    const res = await service.checkIn(USER_ID);
    expect((res as any).error.code).toBe("USER_NOT_FOUND");
    expect((res as any).error.message).toContain("not found");
  });

  test("user not found → checkins.findByUserAndDate NOT called", async () => {
    const { service, checkinRepo } = build({ user: null });
    await service.checkIn(USER_ID);
    expect(checkinRepo.findByUserAndDate).not.toHaveBeenCalled();
  });
});

// ════════════════════════════════════════════════════════════════
// 5. Unique constraint — same-day guard
// ════════════════════════════════════════════════════════════════

describe("CheckinService.checkIn() — Duplicate check-in (same day)", () => {
  test("existing check-in today → ALREADY_CHECKED_IN", async () => {
    const { service } = build({ existing: checkinRecord() });
    const res = await service.checkIn(USER_ID);
    expect((res as any).error.code).toBe("ALREADY_CHECKED_IN");
    expect((res as any).error.message).toContain("Already checked in");
  });

  test("second call same day → ALREADY_CHECKED_IN (stateful)", async () => {
    // Simulate store that reflects first save
    let savedToday = false;
    const ciRepo: CheckinRepository = {
      findByUserAndDate: jest.fn(async () => savedToday ? checkinRecord() : null),
      save: jest.fn(async (r) => {
        savedToday = true;
        return { id: "ci-1", created_at: new Date().toISOString(), ...r } as CheckinRecord;
      }),
    };
    const service = new CheckinService(
      mockUsers(user()), ciRepo, mockPoints(), getToday,
    );
    await service.checkIn(USER_ID);                             // first → success
    const second = await service.checkIn(USER_ID);             // second → fail
    expect((second as any).error.code).toBe("ALREADY_CHECKED_IN");
  });

  test("duplicate → checkins.save() NOT called", async () => {
    const { service, checkinRepo } = build({ existing: checkinRecord() });
    await service.checkIn(USER_ID);
    expect(checkinRepo.save).not.toHaveBeenCalled();
  });

  test("duplicate → points.award() NOT called", async () => {
    const { service, pointsRepo } = build({ existing: checkinRecord() });
    await service.checkIn(USER_ID);
    expect(pointsRepo.award).not.toHaveBeenCalled();
  });

  test("duplicate → users.updateStreak() NOT called", async () => {
    const { service, userRepo } = build({ existing: checkinRecord() });
    await service.checkIn(USER_ID);
    expect(userRepo.updateStreak).not.toHaveBeenCalled();
  });

  test("findByUserAndDate called with correct userId and today", async () => {
    const { service, checkinRepo } = build();
    await service.checkIn(USER_ID);
    expect(checkinRepo.findByUserAndDate).toHaveBeenCalledWith(USER_ID, TODAY);
  });
});

// ════════════════════════════════════════════════════════════════
// 6. First check-in — result shape
// ════════════════════════════════════════════════════════════════

describe("CheckinService.checkIn() — First check-in success", () => {
  test("returns result (not error)", async () => {
    const { service } = build();
    const res = await service.checkIn(USER_ID);
    expect(res).toHaveProperty("result");
    expect(res).not.toHaveProperty("error");
  });

  test("result.points_earned = 10 (new user, streak = 1)", async () => {
    const { service } = build({ user: user({ streak_days: 0, last_checkin_date: null }) });
    const { result } = (await service.checkIn(USER_ID)) as { result: CheckinResult };
    expect(result.points_earned).toBe(10);
  });

  test("result.streak_days = 1 (first ever check-in)", async () => {
    const { service } = build({ user: user({ streak_days: 0, last_checkin_date: null }) });
    const { result } = (await service.checkIn(USER_ID)) as { result: CheckinResult };
    expect(result.streak_days).toBe(1);
  });

  test("result.total_points = cached_points + points_earned", async () => {
    const { service } = build({ user: user({ cached_points: 100 }) });
    const { result } = (await service.checkIn(USER_ID)) as { result: CheckinResult };
    expect(result.total_points).toBe(110); // 100 + 10
  });
});

// ════════════════════════════════════════════════════════════════
// 7. Streak continuation
// ════════════════════════════════════════════════════════════════

describe("CheckinService.checkIn() — Streak continuation", () => {
  test("last check-in yesterday → streak incremented", async () => {
    const { service } = build({
      user: user({ streak_days: 5, last_checkin_date: YESTERDAY }),
    });
    const { result } = (await service.checkIn(USER_ID)) as { result: CheckinResult };
    expect(result.streak_days).toBe(6);
  });

  test("last check-in 2 days ago → streak reset to 1", async () => {
    const { service } = build({
      user: user({ streak_days: 10, last_checkin_date: TWO_DAYS }),
    });
    const { result } = (await service.checkIn(USER_ID)) as { result: CheckinResult };
    expect(result.streak_days).toBe(1);
  });

  test("streak 2 → 3 (hits 15 pts tier)", async () => {
    const { service } = build({
      user: user({ streak_days: 2, last_checkin_date: YESTERDAY }),
    });
    const { result } = (await service.checkIn(USER_ID)) as { result: CheckinResult };
    expect(result.streak_days).toBe(3);
    expect(result.points_earned).toBe(15);
  });

  test("streak 6 → 7 (hits 20 pts tier)", async () => {
    const { service } = build({
      user: user({ streak_days: 6, last_checkin_date: YESTERDAY }),
    });
    const { result } = (await service.checkIn(USER_ID)) as { result: CheckinResult };
    expect(result.streak_days).toBe(7);
    expect(result.points_earned).toBe(20);
  });

  test("streak 13 → 14 (hits 30 pts tier)", async () => {
    const { service } = build({
      user: user({ streak_days: 13, last_checkin_date: YESTERDAY }),
    });
    const { result } = (await service.checkIn(USER_ID)) as { result: CheckinResult };
    expect(result.streak_days).toBe(14);
    expect(result.points_earned).toBe(30);
  });

  test("streak 29 → 30 (hits 50 pts tier)", async () => {
    const { service } = build({
      user: user({ streak_days: 29, last_checkin_date: YESTERDAY }),
    });
    const { result } = (await service.checkIn(USER_ID)) as { result: CheckinResult };
    expect(result.streak_days).toBe(30);
    expect(result.points_earned).toBe(50);
  });

  test("streak gap → points reset to 10 (streak = 1)", async () => {
    const { service } = build({
      user: user({ streak_days: 20, last_checkin_date: TWO_DAYS }), // gap
    });
    const { result } = (await service.checkIn(USER_ID)) as { result: CheckinResult };
    expect(result.streak_days).toBe(1);
    expect(result.points_earned).toBe(10);
  });
});

// ════════════════════════════════════════════════════════════════
// 8. DB side-effects — correct calls on success
// ════════════════════════════════════════════════════════════════

describe("CheckinService.checkIn() — DB side-effects on success", () => {
  test("checkins.save() called once", async () => {
    const { service, checkinRepo } = build();
    await service.checkIn(USER_ID);
    expect(checkinRepo.save).toHaveBeenCalledTimes(1);
  });

  test("checkins.save() called with correct fields", async () => {
    const { service, checkinRepo } = build({
      user: user({ streak_days: 0, last_checkin_date: null }),
    });
    await service.checkIn(USER_ID);
    expect(checkinRepo.save).toHaveBeenCalledWith(expect.objectContaining({
      user_id:       USER_ID,
      checkin_date:  TODAY,
      points_earned: 10,
      streak_count:  1,
    }));
  });

  test("points.award() called once with correct amount", async () => {
    const { service, pointsRepo } = build({
      user: user({ streak_days: 0, last_checkin_date: null }),
    });
    await service.checkIn(USER_ID);
    expect(pointsRepo.award).toHaveBeenCalledTimes(1);
    expect(pointsRepo.award).toHaveBeenCalledWith(USER_ID, 10, expect.any(String));
  });

  test("points.award() description includes streak day number", async () => {
    const { service, pointsRepo } = build({
      user: user({ streak_days: 5, last_checkin_date: YESTERDAY }),
    });
    await service.checkIn(USER_ID);
    const desc = (pointsRepo.award as jest.Mock).mock.calls[0][2] as string;
    expect(desc).toContain("6"); // new streak = 6
  });

  test("users.updateStreak() called with new streak + today + new total", async () => {
    const { service, userRepo } = build({
      user: user({ cached_points: 100, streak_days: 0, last_checkin_date: null }),
    });
    await service.checkIn(USER_ID);
    expect(userRepo.updateStreak).toHaveBeenCalledWith(USER_ID, 1, TODAY, 110);
  });

  test("users.updateStreak() not called before checkins.save()", async () => {
    // Verify ordering: save → award → updateStreak
    const callOrder: string[] = [];
    const ciRepo: CheckinRepository = {
      findByUserAndDate: jest.fn(async () => null),
      save: jest.fn(async (r) => {
        callOrder.push("save");
        return { id: "ci-1", created_at: new Date().toISOString(), ...r } as CheckinRecord;
      }),
    };
    const pts: PointsGateway = {
      award: jest.fn(async () => { callOrder.push("award"); }),
    };
    const userRepo: UserRepository = {
      findById:     jest.fn(async () => user()),
      updateStreak: jest.fn(async () => { callOrder.push("updateStreak"); }),
    };
    const svc = new CheckinService(userRepo, ciRepo, pts, getToday);
    await svc.checkIn(USER_ID);
    expect(callOrder).toEqual(["save", "award", "updateStreak"]);
  });
});

// ════════════════════════════════════════════════════════════════
// 9. DB isolation — nothing written on any failure
// ════════════════════════════════════════════════════════════════

describe("CheckinService.checkIn() — DB isolation on failure", () => {
  const cases: Array<[string, Parameters<typeof build>[0], string]> = [
    ["empty userId",           {},                              ""],
    ["user not found",         { user: null },                  USER_ID],
    ["already checked in",     { existing: checkinRecord() },   USER_ID],
  ];

  cases.forEach(([label, opts, uid]) => {
    test(`${label} → save() NOT called`, async () => {
      const { service, checkinRepo } = build(opts);
      await service.checkIn(uid);
      expect(checkinRepo.save).not.toHaveBeenCalled();
    });

    test(`${label} → points.award() NOT called`, async () => {
      const { service, pointsRepo } = build(opts);
      await service.checkIn(uid);
      expect(pointsRepo.award).not.toHaveBeenCalled();
    });

    test(`${label} → users.updateStreak() NOT called`, async () => {
      const { service, userRepo } = build(opts);
      await service.checkIn(uid);
      expect(userRepo.updateStreak).not.toHaveBeenCalled();
    });
  });
});
