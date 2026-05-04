/**
 * __tests__/backend-levels-badges.test.ts
 *
 * BACKEND TEST SUITE: calculate_level(), Badge System, Leaderboard Pagination
 * Validates the 10-tier POINTS-based level system from migration 006,
 * badge award_atomic logic, and leaderboard rank/percentile computation.
 *
 * NOTE: This is SEPARATE from the 5-tier XP-based RANK system (tested in
 * backend-rank-system.test.ts). Levels use cached_points; Ranks use cached_xp.
 *
 * Level thresholds (migration 006 - calculate_level()):
 *   Level 1:  0–99 pts     Level 2:  100–299 pts   Level 3: 300–699 pts
 *   Level 4:  700–1499 pts Level 5:  1500–2999 pts Level 6: 3000–5999 pts
 *   Level 7:  6000–11999   Level 8:  12000–24999   Level 9: 25000–49999
 *   Level 10: 50000+
 */

// ══════════════════════════════════════════════════════════════
// LEVEL SYSTEM (mirrors calculate_level() from migration 006)
// ══════════════════════════════════════════════════════════════

function calculateLevel(points: number): number {
  if (points >= 50000) return 10;
  if (points >= 25000) return 9;
  if (points >= 12000) return 8;
  if (points >= 6000)  return 7;
  if (points >= 3000)  return 6;
  if (points >= 1500)  return 5;
  if (points >= 700)   return 4;
  if (points >= 300)   return 3;
  if (points >= 100)   return 2;
  return 1;
}

function getLevelThreshold(level: number): number {
  const thresholds: Record<number, number> = {
    1: 0, 2: 100, 3: 300, 4: 700, 5: 1500,
    6: 3000, 7: 6000, 8: 12000, 9: 25000, 10: 50000,
  };
  return thresholds[level] ?? 0;
}

// ══════════════════════════════════════════════════════════════
// BADGE SYSTEM
// ══════════════════════════════════════════════════════════════

type BadgeCriteriaType =
  | "tasks_completed"
  | "streak_days"
  | "total_points"
  | "leaderboard_pct"
  | "post_likes"
  | "campaigns_completed";

interface Badge {
  id: string;
  name: string;
  criteria_type: BadgeCriteriaType;
  criteria_value: number;
  bonus_points: number;
}

interface BadgeUser {
  id: string;
  cached_points: number;
  cached_xp: number;
  streak_days: number;
}

interface UserBadge { user_id: string; badge_id: string; }
interface BadgeTx { user_id: string; amount: number; type: string; }
interface BadgeNotif { user_id: string; type: string; title: string; }

class BadgeSystem {
  badges: Map<string, Badge> = new Map();
  users: Map<string, BadgeUser> = new Map();
  userBadges: UserBadge[] = [];
  transactions: BadgeTx[] = [];
  notifications: BadgeNotif[] = [];
  completedTasks: Map<string, number> = new Map(); // userId → count
  private counter = 0;

  /** Mirrors award_badge_atomic() - idempotent via ON CONFLICT DO NOTHING. */
  awardBadgeAtomic(userId: string, badgeId: string): boolean {
    const badge = this.badges.get(badgeId);
    if (!badge) return false;
    const alreadyHas = this.userBadges.some(
      (ub) => ub.user_id === userId && ub.badge_id === badgeId
    );
    if (alreadyHas) return false; // ON CONFLICT DO NOTHING

    this.userBadges.push({ user_id: userId, badge_id: badgeId });

    if (badge.bonus_points > 0) {
      const user = this.users.get(userId)!;
      user.cached_points += badge.bonus_points;
      this.transactions.push({ user_id: userId, amount: badge.bonus_points, type: "BADGE_BONUS" });
    }
    this.notifications.push({ user_id: userId, type: "BADGE_EARNED", title: `Badge Earned: ${badge.name}` });
    return true;
  }

  /** Mirrors check_and_award_badges() from migration 006. */
  checkAndAwardBadges(userId: string, percentile = 0): string[] {
    const user = this.users.get(userId);
    if (!user) return [];

    const completedTaskCount = this.completedTasks.get(userId) ?? 0;
    const newlyEarned: string[] = [];

    for (const [, badge] of this.badges) {
      const alreadyHas = this.userBadges.some(
        (ub) => ub.user_id === userId && ub.badge_id === badge.id
      );
      if (alreadyHas) continue;

      let met = false;
      switch (badge.criteria_type) {
        case "tasks_completed": met = completedTaskCount >= badge.criteria_value; break;
        case "streak_days":     met = user.streak_days >= badge.criteria_value; break;
        case "total_points":    met = user.cached_points >= badge.criteria_value; break;
        case "leaderboard_pct": met = percentile >= badge.criteria_value; break;
        default: met = false;
      }

      if (met && this.awardBadgeAtomic(userId, badge.id)) {
        newlyEarned.push(badge.name);
      }
    }
    return newlyEarned;
  }
}

// ══════════════════════════════════════════════════════════════
// LEADERBOARD (mirrors get_leaderboard / get_user_rank from 006)
// ══════════════════════════════════════════════════════════════

interface LBUser {
  id: string;
  cached_points: number;
  cached_xp: number;
  created_at: string;
  is_active: boolean;
  role: "ADMIN" | "STUDENT";
}

function getLeaderboard(users: LBUser[], limit = 50, offset = 0) {
  const active = users.filter((u) => u.is_active && u.role === "STUDENT");
  const sorted = [...active].sort((a, b) =>
    b.cached_points !== a.cached_points
      ? b.cached_points - a.cached_points
      : new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
  return sorted.slice(offset, offset + limit).map((u, i) => ({
    rank: offset + i + 1,
    user_id: u.id,
    cached_points: u.cached_points,
  }));
}

function getUserRank(users: LBUser[], userId: string) {
  const user = users.find((u) => u.id === userId && u.is_active);
  if (!user) return { error: "User not found" };
  const activeStudents = users.filter((u) => u.is_active && u.role === "STUDENT");
  const rank =
    activeStudents.filter(
      (u) =>
        u.cached_points > user.cached_points ||
        (u.cached_points === user.cached_points &&
          new Date(u.created_at) < new Date(user.created_at))
    ).length + 1;
  const total = activeStudents.length;
  const percentile = Math.round(10 * (100 * (1 - rank / Math.max(total, 1)))) / 10;
  return { rank, total_users: total, percentile, cached_points: user.cached_points };
}

// ══════════════════════════════════════════════════════════════
// TESTS
// ══════════════════════════════════════════════════════════════

describe("Backend Level System — calculate_level() (migration 006)", () => {
  describe("Level boundaries (exact threshold values)", () => {
    test("0 pts → level 1",     () => expect(calculateLevel(0)).toBe(1));
    test("99 pts → level 1",    () => expect(calculateLevel(99)).toBe(1));
    test("100 pts → level 2",   () => expect(calculateLevel(100)).toBe(2));
    test("299 pts → level 2",   () => expect(calculateLevel(299)).toBe(2));
    test("300 pts → level 3",   () => expect(calculateLevel(300)).toBe(3));
    test("699 pts → level 3",   () => expect(calculateLevel(699)).toBe(3));
    test("700 pts → level 4",   () => expect(calculateLevel(700)).toBe(4));
    test("1499 pts → level 4",  () => expect(calculateLevel(1499)).toBe(4));
    test("1500 pts → level 5",  () => expect(calculateLevel(1500)).toBe(5));
    test("2999 pts → level 5",  () => expect(calculateLevel(2999)).toBe(5));
    test("3000 pts → level 6",  () => expect(calculateLevel(3000)).toBe(6));
    test("5999 pts → level 6",  () => expect(calculateLevel(5999)).toBe(6));
    test("6000 pts → level 7",  () => expect(calculateLevel(6000)).toBe(7));
    test("11999 pts → level 7", () => expect(calculateLevel(11999)).toBe(7));
    test("12000 pts → level 8", () => expect(calculateLevel(12000)).toBe(8));
    test("24999 pts → level 8", () => expect(calculateLevel(24999)).toBe(8));
    test("25000 pts → level 9", () => expect(calculateLevel(25000)).toBe(9));
    test("49999 pts → level 9", () => expect(calculateLevel(49999)).toBe(9));
    test("50000 pts → level 10 (max)", () => expect(calculateLevel(50000)).toBe(10));
    test("999999 pts → level 10 (beyond max)", () => expect(calculateLevel(999999)).toBe(10));
  });

  describe("Level thresholds", () => {
    test.each([
      [1, 0], [2, 100], [3, 300], [4, 700], [5, 1500],
      [6, 3000], [7, 6000], [8, 12000], [9, 25000], [10, 50000],
    ])("level %i threshold = %i", (level, expected) => {
      expect(getLevelThreshold(level)).toBe(expected);
    });
  });

  describe("Level system is distinct from XP rank system", () => {
    test("points=1999 → level 5 (NOT Advocate rank)", () => {
      // XP rank: 1999 XP = Pioneer. Points level: 1999 pts = level 5 (≥ 1500).
      // Key distinction: XP rank ≠ Points level.
      expect(calculateLevel(1999)).toBe(5);
    });

    test("points=5000 → level 6 (NOT Vanguard rank)", () => {
      expect(calculateLevel(5000)).toBe(6);
    });
  });
});

describe("Backend Badge System — award_badge_atomic() (migration 005)", () => {
  let sys: BadgeSystem;

  beforeEach(() => {
    sys = new BadgeSystem();
    sys.users.set("s1", { id: "s1", cached_points: 0, cached_xp: 0, streak_days: 0 });
    sys.badges.set("b-first-task", {
      id: "b-first-task", name: "Early Bird",
      criteria_type: "tasks_completed", criteria_value: 1, bonus_points: 50,
    });
    sys.badges.set("b-5-tasks", {
      id: "b-5-tasks", name: "Go-Getter",
      criteria_type: "tasks_completed", criteria_value: 5, bonus_points: 100,
    });
    sys.badges.set("b-streak7", {
      id: "b-streak7", name: "7 Day Streak",
      criteria_type: "streak_days", criteria_value: 7, bonus_points: 100,
    });
    sys.badges.set("b-points5k", {
      id: "b-points5k", name: "Point Master",
      criteria_type: "total_points", criteria_value: 5000, bonus_points: 200,
    });
    sys.badges.set("b-top1pct", {
      id: "b-top1pct", name: "Top 1%",
      criteria_type: "leaderboard_pct", criteria_value: 1, bonus_points: 300,
    });
  });

  describe("award_badge_atomic() — idempotency", () => {
    test("awarding a new badge → returns true", () => {
      expect(sys.awardBadgeAtomic("s1", "b-first-task")).toBe(true);
    });

    test("awarding same badge twice → second returns false (ON CONFLICT DO NOTHING)", () => {
      sys.awardBadgeAtomic("s1", "b-first-task");
      expect(sys.awardBadgeAtomic("s1", "b-first-task")).toBe(false);
    });

    test("badge awarded only once even after multiple calls", () => {
      sys.awardBadgeAtomic("s1", "b-first-task");
      sys.awardBadgeAtomic("s1", "b-first-task");
      sys.awardBadgeAtomic("s1", "b-first-task");
      expect(sys.userBadges.filter((ub) => ub.user_id === "s1")).toHaveLength(1);
    });

    test("awarding nonexistent badge → returns false (no crash)", () => {
      expect(sys.awardBadgeAtomic("s1", "ghost-badge")).toBe(false);
    });
  });

  describe("award_badge_atomic() — bonus points", () => {
    test("badge with bonus_points > 0 → credited to cached_points", () => {
      sys.awardBadgeAtomic("s1", "b-first-task"); // bonus_points = 50
      expect(sys.users.get("s1")!.cached_points).toBe(50);
    });

    test("bonus points create a BADGE_BONUS transaction", () => {
      sys.awardBadgeAtomic("s1", "b-first-task");
      const tx = sys.transactions.find((t) => t.user_id === "s1");
      expect(tx!.type).toBe("BADGE_BONUS");
      expect(tx!.amount).toBe(50);
    });

    test("second award attempt → NO duplicate bonus points", () => {
      sys.awardBadgeAtomic("s1", "b-first-task");
      sys.awardBadgeAtomic("s1", "b-first-task"); // duplicate
      expect(sys.users.get("s1")!.cached_points).toBe(50); // not 100
    });

    test("notification created on first award only", () => {
      sys.awardBadgeAtomic("s1", "b-first-task");
      sys.awardBadgeAtomic("s1", "b-first-task");
      const notifs = sys.notifications.filter((n) => n.user_id === "s1");
      expect(notifs).toHaveLength(1);
    });
  });

  describe("check_and_award_badges() — criteria evaluation", () => {
    test("tasks_completed criterion: 1 completed task → Early Bird badge", () => {
      sys.completedTasks.set("s1", 1);
      const earned = sys.checkAndAwardBadges("s1");
      expect(earned).toContain("Early Bird");
    });

    test("tasks_completed criterion: 0 completed tasks → no badge", () => {
      sys.completedTasks.set("s1", 0);
      const earned = sys.checkAndAwardBadges("s1");
      expect(earned).not.toContain("Early Bird");
    });

    test("streak_days criterion: streak=7 → 7 Day Streak badge", () => {
      sys.users.get("s1")!.streak_days = 7;
      const earned = sys.checkAndAwardBadges("s1");
      expect(earned).toContain("7 Day Streak");
    });

    test("streak_days criterion: streak=6 → no streak badge", () => {
      sys.users.get("s1")!.streak_days = 6;
      const earned = sys.checkAndAwardBadges("s1");
      expect(earned).not.toContain("7 Day Streak");
    });

    test("total_points criterion: 5000 pts → Point Master badge", () => {
      sys.users.get("s1")!.cached_points = 5000;
      const earned = sys.checkAndAwardBadges("s1");
      expect(earned).toContain("Point Master");
    });

    test("total_points criterion: 4999 pts → no badge", () => {
      sys.users.get("s1")!.cached_points = 4999;
      const earned = sys.checkAndAwardBadges("s1");
      expect(earned).not.toContain("Point Master");
    });

    test("leaderboard_pct criterion: percentile=99 → Top 1% badge", () => {
      sys.users.get("s1")!.cached_points = 50000;
      const earned = sys.checkAndAwardBadges("s1", 99);
      expect(earned).toContain("Top 1%");
    });

    test("leaderboard_pct criterion: percentile=0 → no Top 1% badge", () => {
      const earned = sys.checkAndAwardBadges("s1", 0);
      expect(earned).not.toContain("Top 1%");
    });

    test("multiple badges awarded in single call", () => {
      sys.users.get("s1")!.streak_days = 7;
      sys.users.get("s1")!.cached_points = 5000;
      sys.completedTasks.set("s1", 5);
      const earned = sys.checkAndAwardBadges("s1");
      expect(earned).toContain("Early Bird");
      expect(earned).toContain("Go-Getter");
      expect(earned).toContain("7 Day Streak");
      expect(earned).toContain("Point Master");
    });

    test("already-earned badges are skipped on repeated calls", () => {
      sys.completedTasks.set("s1", 1);
      sys.checkAndAwardBadges("s1"); // first call earns Early Bird
      const earned2 = sys.checkAndAwardBadges("s1"); // second call
      expect(earned2).not.toContain("Early Bird"); // already has it
    });

    test("nonexistent user → returns empty array (no crash)", () => {
      expect(sys.checkAndAwardBadges("ghost")).toEqual([]);
    });
  });
});

describe("Backend Leaderboard — get_leaderboard() pagination & get_user_rank() (migration 006)", () => {
  const buildUsers = (overrides: Partial<LBUser>[] = []): LBUser[] => {
    const base: LBUser[] = [
      { id: "u1", cached_points: 1000, cached_xp: 2000, created_at: "2026-01-01", is_active: true, role: "STUDENT" },
      { id: "u2", cached_points: 800,  cached_xp: 1600, created_at: "2026-01-02", is_active: true, role: "STUDENT" },
      { id: "u3", cached_points: 600,  cached_xp: 1200, created_at: "2026-01-03", is_active: true, role: "STUDENT" },
      { id: "u4", cached_points: 400,  cached_xp: 800,  created_at: "2026-01-04", is_active: true, role: "STUDENT" },
      { id: "u5", cached_points: 200,  cached_xp: 400,  created_at: "2026-01-05", is_active: true, role: "STUDENT" },
      { id: "admin", cached_points: 9999, cached_xp: 0, created_at: "2026-01-01", is_active: true, role: "ADMIN" },
      { id: "inactive", cached_points: 5000, cached_xp: 0, created_at: "2026-01-01", is_active: false, role: "STUDENT" },
    ];
    return base.map((u, i) => ({ ...u, ...(overrides[i] ?? {}) }));
  };

  describe("Leaderboard filtering", () => {
    test("admins excluded from leaderboard", () => {
      const lb = getLeaderboard(buildUsers());
      expect(lb.find((e) => e.user_id === "admin")).toBeUndefined();
    });

    test("inactive users excluded from leaderboard", () => {
      const lb = getLeaderboard(buildUsers());
      expect(lb.find((e) => e.user_id === "inactive")).toBeUndefined();
    });

    test("active students included", () => {
      const lb = getLeaderboard(buildUsers());
      expect(lb).toHaveLength(5); // u1-u5
    });
  });

  describe("Leaderboard ordering", () => {
    test("sorted by cached_points DESC", () => {
      const lb = getLeaderboard(buildUsers());
      expect(lb[0].user_id).toBe("u1"); // 1000 pts
      expect(lb[1].user_id).toBe("u2"); // 800 pts
      expect(lb[4].user_id).toBe("u5"); // 200 pts
    });

    test("tie-break: earlier created_at wins", () => {
      const users: LBUser[] = [
        { id: "late",  cached_points: 500, cached_xp: 0, created_at: "2026-06-01", is_active: true, role: "STUDENT" },
        { id: "early", cached_points: 500, cached_xp: 0, created_at: "2026-01-01", is_active: true, role: "STUDENT" },
      ];
      const lb = getLeaderboard(users);
      expect(lb[0].user_id).toBe("early");
      expect(lb[1].user_id).toBe("late");
    });

    test("rank numbers are sequential starting at 1", () => {
      const lb = getLeaderboard(buildUsers());
      lb.forEach((entry, i) => expect(entry.rank).toBe(i + 1));
    });
  });

  describe("Leaderboard pagination", () => {
    const manyUsers: LBUser[] = Array.from({ length: 20 }, (_, i) => ({
      id: `user-${i}`,
      cached_points: 1000 - i * 10,
      cached_xp: 0,
      created_at: `2026-01-${String(i + 1).padStart(2, "0")}`,
      is_active: true,
      role: "STUDENT" as const,
    }));

    test("limit=5, offset=0 → first 5 entries", () => {
      const lb = getLeaderboard(manyUsers, 5, 0);
      expect(lb).toHaveLength(5);
      expect(lb[0].user_id).toBe("user-0");
    });

    test("limit=5, offset=5 → next 5 entries", () => {
      const lb = getLeaderboard(manyUsers, 5, 5);
      expect(lb).toHaveLength(5);
      expect(lb[0].user_id).toBe("user-5");
      expect(lb[0].rank).toBe(6); // rank = offset + position + 1
    });

    test("offset beyond total users → empty result", () => {
      const lb = getLeaderboard(manyUsers, 10, 100);
      expect(lb).toHaveLength(0);
    });

    test("limit=1 returns exactly 1 entry (the top user)", () => {
      const lb = getLeaderboard(manyUsers, 1, 0);
      expect(lb).toHaveLength(1);
      expect(lb[0].rank).toBe(1);
    });
  });

  describe("get_user_rank() — rank and percentile", () => {
    test("top user → rank 1", () => {
      const result = getUserRank(buildUsers(), "u1") as { rank: number };
      expect(result.rank).toBe(1);
    });

    test("bottom user → rank = total students", () => {
      const result = getUserRank(buildUsers(), "u5") as { rank: number; total_users: number };
      expect(result.rank).toBe(result.total_users);
    });

    test("nonexistent user → error", () => {
      expect(getUserRank(buildUsers(), "ghost")).toEqual({ error: "User not found" });
    });

    test("inactive user → error", () => {
      expect(getUserRank(buildUsers(), "inactive")).toEqual({ error: "User not found" });
    });

    test("total_users counts only active students (not admins)", () => {
      const result = getUserRank(buildUsers(), "u1") as { total_users: number };
      expect(result.total_users).toBe(5); // u1–u5 only
    });

    test("single user → rank 1, percentile = 0", () => {
      const solo: LBUser[] = [
        { id: "solo", cached_points: 500, cached_xp: 0, created_at: "2026-01-01", is_active: true, role: "STUDENT" },
      ];
      const result = getUserRank(solo, "solo") as { rank: number; percentile: number };
      expect(result.rank).toBe(1);
      expect(result.percentile).toBe(0); // rank/total = 1/1 → 0% above
    });

    test("tie-break rank: earlier user ranks higher", () => {
      const users: LBUser[] = [
        { id: "early", cached_points: 500, cached_xp: 0, created_at: "2026-01-01", is_active: true, role: "STUDENT" },
        { id: "late",  cached_points: 500, cached_xp: 0, created_at: "2026-06-01", is_active: true, role: "STUDENT" },
      ];
      const r1 = getUserRank(users, "early") as { rank: number };
      const r2 = getUserRank(users, "late") as { rank: number };
      expect(r1.rank).toBe(1);
      expect(r2.rank).toBe(2);
    });
  });
});
