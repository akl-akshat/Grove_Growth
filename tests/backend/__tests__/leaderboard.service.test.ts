/**
 * backend/__tests__/leaderboard.service.test.ts
 *
 * UNIT TESTS — LeaderboardService + calculateLevel
 *
 * Rules under test (from 006_gamification.sql):
 *
 *   getLeaderboard():
 *     1.  Returns entries sorted points DESC
 *     2.  Tie-break: earlier created_at wins (ASC)
 *     3.  Ranks are 1-based and sequential (no gaps)
 *     4.  Inactive users excluded
 *     5.  ADMIN role excluded
 *     6.  Empty pool → empty array
 *     7.  All entries in a page have correct rank relative to offset
 *     8.  Pagination (limit / offset) slices correctly
 *     9.  badge_count = 0 when none
 *     10. All correct fields present on each entry
 *
 *   getUserRank():
 *     11. Solo user → rank 1, percentile 0
 *     12. Rank increases for lower points
 *     13. Tie-break: older account wins (lower rank)
 *     14. Only active students counted in total_users
 *     15. User not found → error
 *     16. Inactive user → error
 *     17. percentile formula: ROUND(100*(1-rank/total), 1)
 *     18. percentile = 0 for rank 1 of 1
 *
 *   calculateLevel():
 *     19. All 10 level thresholds (boundary values)
 *     20. Values just below boundaries
 *     21. 0 points → level 1
 *     22. max level 10 at 50 000 points
 */

import {
  LeaderboardService,
  LeaderboardEntry,
  UserRankResult,
  UserRecord,
  UserRepository,
  calculateLevel,
  getLevelThreshold,
  leaderboardComparator,
} from "../services/leaderboard.service";

// ════════════════════════════════════════════════════════════════
// FIXTURE FACTORY
// ════════════════════════════════════════════════════════════════

let _uid = 0;

function makeUser(o: Partial<UserRecord> = {}): UserRecord {
  const n = ++_uid;
  return {
    id:            `user-${n}`,
    full_name:     `User ${n}`,
    avatar_url:    null,
    college_name:  null,
    cached_points: 0,
    cached_xp:     0,
    level:         1,
    streak_days:   0,
    created_at:    new Date(Date.UTC(2024, 0, n)).toISOString(), // unique per user
    is_active:     true,
    role:          "STUDENT",
    badge_count:   0,
    ...o,
  };
}

beforeEach(() => { _uid = 0; });

// ════════════════════════════════════════════════════════════════
// MOCK FACTORY
// ════════════════════════════════════════════════════════════════

function mockRepo(users: UserRecord[]): jest.Mocked<UserRepository> {
  return {
    findAll:  jest.fn(async () => users),
    findById: jest.fn(async (id: string) => users.find(u => u.id === id) ?? null),
  };
}

function svc(users: UserRecord[]) {
  return new LeaderboardService(mockRepo(users));
}

// ════════════════════════════════════════════════════════════════
// 1. calculateLevel() — pure function
// ════════════════════════════════════════════════════════════════

describe("calculateLevel() — level thresholds", () => {
  const cases: [number, number][] = [
    [0,     1],
    [99,    1],
    [100,   2],
    [299,   2],
    [300,   3],
    [699,   3],
    [700,   4],
    [1499,  4],
    [1500,  5],
    [2999,  5],
    [3000,  6],
    [5999,  6],
    [6000,  7],
    [11999, 7],
    [12000, 8],
    [24999, 8],
    [25000, 9],
    [49999, 9],
    [50000, 10],
    [99999, 10],
  ];

  cases.forEach(([points, level]) => {
    test(`${points} points → level ${level}`, () => {
      expect(calculateLevel(points)).toBe(level);
    });
  });

  test("0 points → level 1 (baseline)", () => expect(calculateLevel(0)).toBe(1));
  test("50000 points → level 10 (max)", () => expect(calculateLevel(50000)).toBe(10));
  test("points far beyond max → still level 10", () => expect(calculateLevel(999999)).toBe(10));
});

describe("getLevelThreshold()", () => {
  const cases: [number, number][] = [
    [1, 0], [2, 100], [3, 300], [4, 700], [5, 1500],
    [6, 3000], [7, 6000], [8, 12000], [9, 25000], [10, 50000],
  ];
  cases.forEach(([level, threshold]) => {
    test(`level ${level} → ${threshold} points`, () => {
      expect(getLevelThreshold(level)).toBe(threshold);
    });
  });
});

// ════════════════════════════════════════════════════════════════
// 2. leaderboardComparator() — sort comparator
// ════════════════════════════════════════════════════════════════

describe("leaderboardComparator() — sort order", () => {
  test("higher points sorts first", () => {
    const a = makeUser({ cached_points: 500 });
    const b = makeUser({ cached_points: 200 });
    expect(leaderboardComparator(a, b)).toBeLessThan(0);
  });

  test("lower points sorts last", () => {
    const a = makeUser({ cached_points: 100 });
    const b = makeUser({ cached_points: 900 });
    expect(leaderboardComparator(a, b)).toBeGreaterThan(0);
  });

  test("equal points → earlier created_at sorts first (tie-break)", () => {
    const earlier = makeUser({ cached_points: 300, created_at: "2024-01-01T00:00:00Z" });
    const later   = makeUser({ cached_points: 300, created_at: "2024-06-01T00:00:00Z" });
    expect(leaderboardComparator(earlier, later)).toBeLessThan(0);
  });

  test("equal points + equal created_at → 0 (stable)", () => {
    const ts = "2024-01-01T00:00:00Z";
    const a = makeUser({ cached_points: 300, created_at: ts });
    const b = makeUser({ cached_points: 300, created_at: ts });
    expect(leaderboardComparator(a, b)).toBe(0);
  });
});

// ════════════════════════════════════════════════════════════════
// 3. getLeaderboard() — ranking and order
// ════════════════════════════════════════════════════════════════

describe("LeaderboardService.getLeaderboard() — Ranking and order", () => {
  test("empty user pool → returns []", async () => {
    const res = await svc([]).getLeaderboard();
    expect(res).toEqual([]);
  });

  test("single user → rank 1", async () => {
    const u = makeUser({ cached_points: 100 });
    const [entry] = await svc([u]).getLeaderboard();
    expect(entry.rank).toBe(1);
  });

  test("returns users sorted by points DESC", async () => {
    const low  = makeUser({ cached_points: 100 });
    const high = makeUser({ cached_points: 900 });
    const mid  = makeUser({ cached_points: 500 });
    const res = await svc([low, high, mid]).getLeaderboard();
    expect(res.map(e => e.cached_points)).toEqual([900, 500, 100]);
  });

  test("ranks are sequential 1-based (no gaps)", async () => {
    const users = [
      makeUser({ cached_points: 300 }),
      makeUser({ cached_points: 200 }),
      makeUser({ cached_points: 100 }),
    ];
    const res = await svc(users).getLeaderboard();
    expect(res.map(e => e.rank)).toEqual([1, 2, 3]);
  });

  test("all entries have correct fields", async () => {
    const u = makeUser({ cached_points: 500, badge_count: 3, level: 4 });
    const [entry] = await svc([u]).getLeaderboard();
    expect(entry).toMatchObject({
      rank:          1,
      user_id:       u.id,
      full_name:     u.full_name,
      cached_points: 500,
      level:         4,
      badge_count:   3,
    });
  });

  test("badge_count = 0 included correctly", async () => {
    const u = makeUser({ badge_count: 0 });
    const [entry] = await svc([u]).getLeaderboard();
    expect(entry.badge_count).toBe(0);
  });
});

// ════════════════════════════════════════════════════════════════
// 4. getLeaderboard() — tie-breaking
// ════════════════════════════════════════════════════════════════

describe("LeaderboardService.getLeaderboard() — Tie-breaking", () => {
  test("equal points → earlier signup gets lower rank (higher position)", async () => {
    const earlier = makeUser({ cached_points: 500, created_at: "2024-01-01T00:00:00Z" });
    const later   = makeUser({ cached_points: 500, created_at: "2024-06-01T00:00:00Z" });
    const res = await svc([later, earlier]).getLeaderboard();
    expect(res[0].user_id).toBe(earlier.id);
    expect(res[0].rank).toBe(1);
    expect(res[1].rank).toBe(2);
  });

  test("3-way tie — sorted by created_at ASC", async () => {
    const u1 = makeUser({ cached_points: 200, created_at: "2024-03-01T00:00:00Z" });
    const u2 = makeUser({ cached_points: 200, created_at: "2024-01-01T00:00:00Z" });
    const u3 = makeUser({ cached_points: 200, created_at: "2024-06-01T00:00:00Z" });
    const res = await svc([u1, u3, u2]).getLeaderboard();
    expect(res.map(e => e.user_id)).toEqual([u2.id, u1.id, u3.id]);
    expect(res.map(e => e.rank)).toEqual([1, 2, 3]);
  });

  test("non-tied user ranked above tied users with fewer points", async () => {
    const top  = makeUser({ cached_points: 1000 });
    const tie1 = makeUser({ cached_points: 500, created_at: "2024-01-01T00:00:00Z" });
    const tie2 = makeUser({ cached_points: 500, created_at: "2024-06-01T00:00:00Z" });
    const res = await svc([tie2, tie1, top]).getLeaderboard();
    expect(res[0].user_id).toBe(top.id);
    expect(res[0].rank).toBe(1);
    expect(res[1].user_id).toBe(tie1.id);
    expect(res[1].rank).toBe(2);
    expect(res[2].rank).toBe(3);
  });
});

// ════════════════════════════════════════════════════════════════
// 5. getLeaderboard() — filtering
// ════════════════════════════════════════════════════════════════

describe("LeaderboardService.getLeaderboard() — Filtering", () => {
  test("inactive users excluded", async () => {
    const active   = makeUser({ cached_points: 100, is_active: true });
    const inactive = makeUser({ cached_points: 999, is_active: false });
    const res = await svc([active, inactive]).getLeaderboard();
    expect(res).toHaveLength(1);
    expect(res[0].user_id).toBe(active.id);
  });

  test("ADMIN role excluded", async () => {
    const student = makeUser({ cached_points: 100, role: "STUDENT" });
    const admin   = makeUser({ cached_points: 999, role: "ADMIN" });
    const res = await svc([student, admin]).getLeaderboard();
    expect(res).toHaveLength(1);
    expect(res[0].user_id).toBe(student.id);
  });

  test("inactive AND admin both excluded, active student kept", async () => {
    const student  = makeUser({ cached_points: 100 });
    const inactive = makeUser({ cached_points: 999, is_active: false });
    const admin    = makeUser({ cached_points: 888, role: "ADMIN" });
    const res = await svc([student, inactive, admin]).getLeaderboard();
    expect(res).toHaveLength(1);
    expect(res[0].user_id).toBe(student.id);
  });
});

// ════════════════════════════════════════════════════════════════
// 6. getLeaderboard() — pagination
// ════════════════════════════════════════════════════════════════

describe("LeaderboardService.getLeaderboard() — Pagination", () => {
  function buildPool(n: number): UserRecord[] {
    return Array.from({ length: n }, (_, i) =>
      makeUser({ cached_points: (n - i) * 100 }), // descending points
    );
  }

  test("limit=2 returns only 2 entries", async () => {
    const res = await svc(buildPool(5)).getLeaderboard(2, 0);
    expect(res).toHaveLength(2);
  });

  test("offset=2 starts from rank 3", async () => {
    const res = await svc(buildPool(5)).getLeaderboard(3, 2);
    expect(res[0].rank).toBe(3);
  });

  test("offset beyond pool length → empty", async () => {
    const res = await svc(buildPool(3)).getLeaderboard(10, 99);
    expect(res).toHaveLength(0);
  });

  test("ranks in page 2 continue from page 1", async () => {
    const pool = buildPool(6);
    const page1 = await svc(pool).getLeaderboard(3, 0);
    const page2 = await svc(pool).getLeaderboard(3, 3);
    expect(page1.map(e => e.rank)).toEqual([1, 2, 3]);
    expect(page2.map(e => e.rank)).toEqual([4, 5, 6]);
  });

  test("default limit=50 returns at most 50 entries", async () => {
    const res = await svc(buildPool(80)).getLeaderboard();
    expect(res).toHaveLength(50);
  });
});

// ════════════════════════════════════════════════════════════════
// 7. getUserRank()
// ════════════════════════════════════════════════════════════════

describe("LeaderboardService.getUserRank()", () => {
  test("solo user → rank 1, total_users 1", async () => {
    const u = makeUser({ cached_points: 100 });
    const s = svc([u]);
    const { result } = (await s.getUserRank(u.id)) as { result: UserRankResult };
    expect(result.rank).toBe(1);
    expect(result.total_users).toBe(1);
  });

  test("solo user → percentile 0", async () => {
    const u = makeUser({ cached_points: 100 });
    const { result } = (await svc([u]).getUserRank(u.id)) as { result: UserRankResult };
    expect(result.percentile).toBe(0);
  });

  test("user with more points → lower rank number (rank 1)", async () => {
    const top    = makeUser({ cached_points: 900 });
    const bottom = makeUser({ cached_points: 100 });
    const { result } = (await svc([top, bottom]).getUserRank(top.id)) as { result: UserRankResult };
    expect(result.rank).toBe(1);
  });

  test("user with fewer points → higher rank number", async () => {
    const top    = makeUser({ cached_points: 900 });
    const bottom = makeUser({ cached_points: 100 });
    const { result } = (await svc([top, bottom]).getUserRank(bottom.id)) as { result: UserRankResult };
    expect(result.rank).toBe(2);
  });

  test("tied points — earlier signup gets rank 1", async () => {
    const earlier = makeUser({ cached_points: 500, created_at: "2024-01-01T00:00:00Z" });
    const later   = makeUser({ cached_points: 500, created_at: "2024-06-01T00:00:00Z" });
    const service = svc([earlier, later]);
    const { result: r1 } = (await service.getUserRank(earlier.id)) as { result: UserRankResult };
    const { result: r2 } = (await service.getUserRank(later.id))   as { result: UserRankResult };
    expect(r1.rank).toBe(1);
    expect(r2.rank).toBe(2);
  });

  test("inactive users not counted in total_users", async () => {
    const student  = makeUser({ cached_points: 100 });
    const inactive = makeUser({ cached_points: 50, is_active: false });
    const { result } = (await svc([student, inactive]).getUserRank(student.id)) as { result: UserRankResult };
    expect(result.total_users).toBe(1);
  });

  test("admin not counted in total_users", async () => {
    const student = makeUser({ cached_points: 100 });
    const admin   = makeUser({ cached_points: 999, role: "ADMIN" });
    const { result } = (await svc([student, admin]).getUserRank(student.id)) as { result: UserRankResult };
    expect(result.total_users).toBe(1);
  });

  test("rank 1 of 2 → percentile 50", async () => {
    // ROUND(100*(1-1/2), 1) = ROUND(50.0, 1) = 50
    const u1 = makeUser({ cached_points: 200 });
    const u2 = makeUser({ cached_points: 100 });
    const { result } = (await svc([u1, u2]).getUserRank(u1.id)) as { result: UserRankResult };
    expect(result.percentile).toBe(50);
  });

  test("rank 1 of 4 → percentile 75", async () => {
    // ROUND(100*(1-1/4), 1) = 75
    const users = [
      makeUser({ cached_points: 400 }),
      makeUser({ cached_points: 300 }),
      makeUser({ cached_points: 200 }),
      makeUser({ cached_points: 100 }),
    ];
    const { result } = (await svc(users).getUserRank(users[0].id)) as { result: UserRankResult };
    expect(result.percentile).toBe(75);
  });

  test("bottom rank → percentile 0", async () => {
    // ROUND(100*(1-4/4), 1) = 0
    const users = [
      makeUser({ cached_points: 400 }),
      makeUser({ cached_points: 300 }),
      makeUser({ cached_points: 200 }),
      makeUser({ cached_points: 100 }),
    ];
    const { result } = (await svc(users).getUserRank(users[3].id)) as { result: UserRankResult };
    expect(result.percentile).toBe(0);
  });

  test("result.cached_points matches user's actual points", async () => {
    const u = makeUser({ cached_points: 750 });
    const { result } = (await svc([u]).getUserRank(u.id)) as { result: UserRankResult };
    expect(result.cached_points).toBe(750);
  });

  test("user not found → USER_NOT_FOUND error", async () => {
    const res = await svc([]).getUserRank("non-existent-id");
    expect((res as any).error.code).toBe("USER_NOT_FOUND");
  });

  test("inactive user → USER_NOT_FOUND error", async () => {
    const u = makeUser({ is_active: false });
    const res = await svc([u]).getUserRank(u.id);
    expect((res as any).error.code).toBe("USER_NOT_FOUND");
  });
});
