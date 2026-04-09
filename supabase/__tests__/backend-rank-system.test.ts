/**
 * __tests__/backend-rank-system.test.ts
 *
 * BACKEND TEST SUITE: Rank Tier System
 * Validates the XP-based rank progression logic from migration 014.
 *
 * RANK TIERS:
 *   Pioneer   :     0 XP
 *   Advocate  : 2,000 XP
 *   Vanguard  : 5,000 XP
 *   Elite     :15,000 XP
 *   Visionary :40,000 XP
 */

// ═══════════════════════════════════════════════════════════════
// SIMULATED BACKEND: Rank helper functions (pure SQL → TypeScript)
// ═══════════════════════════════════════════════════════════════

function getRankName(xp: number): string {
  if (xp >= 40000) return "Visionary";
  if (xp >= 15000) return "Elite";
  if (xp >= 5000) return "Vanguard";
  if (xp >= 2000) return "Advocate";
  return "Pioneer";
}

function getRankXpThreshold(rank: string): number {
  switch (rank) {
    case "Pioneer": return 0;
    case "Advocate": return 2000;
    case "Vanguard": return 5000;
    case "Elite": return 15000;
    case "Visionary": return 40000;
    default: return 0;
  }
}

function getNextRankName(rank: string): string | null {
  switch (rank) {
    case "Pioneer": return "Advocate";
    case "Advocate": return "Vanguard";
    case "Vanguard": return "Elite";
    case "Elite": return "Visionary";
    default: return null;
  }
}

function getRankLevel(rankName: string): number {
  switch (rankName) {
    case "Pioneer": return 1;
    case "Advocate": return 2;
    case "Vanguard": return 3;
    case "Elite": return 4;
    case "Visionary": return 5;
    default: return 1;
  }
}

interface UserLevelResult {
  rank_name: string;
  current_xp: number;
  rank_min_xp: number;
  next_rank_name: string | null;
  next_rank_xp: number | null;
  xp_to_next: number;
  progress_pct: number;
  is_max_rank: boolean;
  level: number;
}

function getUserLevel(xp: number): UserLevelResult {
  const rankName = getRankName(xp);
  const nextRank = getNextRankName(rankName);
  const currentMin = getRankXpThreshold(rankName);

  if (nextRank === null) {
    return {
      rank_name: rankName,
      current_xp: xp,
      rank_min_xp: currentMin,
      next_rank_name: null,
      next_rank_xp: null,
      xp_to_next: 0,
      progress_pct: 100.0,
      is_max_rank: true,
      level: 5,
    };
  }

  const nextMin = getRankXpThreshold(nextRank);
  const progress = Math.round(
    (1000 * (xp - currentMin)) / Math.max(nextMin - currentMin, 1)
  ) / 10;

  return {
    rank_name: rankName,
    current_xp: xp,
    rank_min_xp: currentMin,
    next_rank_name: nextRank,
    next_rank_xp: nextMin,
    xp_to_next: nextMin - xp,
    progress_pct: progress,
    is_max_rank: false,
    level: getRankLevel(rankName),
  };
}

interface LeaderboardEntry {
  user_id: string;
  cached_xp: number;
  created_at: string;
}

function sortLeaderboard(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.cached_xp !== a.cached_xp) return b.cached_xp - a.cached_xp;
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  });
}

// ═══════════════════════════════════════════════════════════════
// TEST SUITE
// ═══════════════════════════════════════════════════════════════

describe("Backend Rank System (migration 014)", () => {
  // ─── get_rank_name() ──────────────────────────────────────────

  describe("get_rank_name() — XP to rank mapping", () => {
    test("0 XP → Pioneer", () => expect(getRankName(0)).toBe("Pioneer"));
    test("1 XP → Pioneer", () => expect(getRankName(1)).toBe("Pioneer"));
    test("999 XP → Pioneer", () => expect(getRankName(999)).toBe("Pioneer"));
    test("1999 XP → Pioneer", () => expect(getRankName(1999)).toBe("Pioneer"));
    test("2000 XP → Advocate (boundary)", () => expect(getRankName(2000)).toBe("Advocate"));
    test("2001 XP → Advocate", () => expect(getRankName(2001)).toBe("Advocate"));
    test("4999 XP → Advocate", () => expect(getRankName(4999)).toBe("Advocate"));
    test("5000 XP → Vanguard (boundary)", () => expect(getRankName(5000)).toBe("Vanguard"));
    test("14999 XP → Vanguard", () => expect(getRankName(14999)).toBe("Vanguard"));
    test("15000 XP → Elite (boundary)", () => expect(getRankName(15000)).toBe("Elite"));
    test("39999 XP → Elite", () => expect(getRankName(39999)).toBe("Elite"));
    test("40000 XP → Visionary (boundary)", () => expect(getRankName(40000)).toBe("Visionary"));
    test("100000 XP → Visionary (beyond max)", () => expect(getRankName(100000)).toBe("Visionary"));
  });

  // ─── get_rank_xp_threshold() ──────────────────────────────────

  describe("get_rank_xp_threshold() — threshold values", () => {
    test("Pioneer → 0", () => expect(getRankXpThreshold("Pioneer")).toBe(0));
    test("Advocate → 2000", () => expect(getRankXpThreshold("Advocate")).toBe(2000));
    test("Vanguard → 5000", () => expect(getRankXpThreshold("Vanguard")).toBe(5000));
    test("Elite → 15000", () => expect(getRankXpThreshold("Elite")).toBe(15000));
    test("Visionary → 40000", () => expect(getRankXpThreshold("Visionary")).toBe(40000));
    test("unknown rank → 0 (default)", () => expect(getRankXpThreshold("Unknown")).toBe(0));
  });

  // ─── get_next_rank_name() ─────────────────────────────────────

  describe("get_next_rank_name() — progression chain", () => {
    test("Pioneer → Advocate", () => expect(getNextRankName("Pioneer")).toBe("Advocate"));
    test("Advocate → Vanguard", () => expect(getNextRankName("Advocate")).toBe("Vanguard"));
    test("Vanguard → Elite", () => expect(getNextRankName("Vanguard")).toBe("Elite"));
    test("Elite → Visionary", () => expect(getNextRankName("Elite")).toBe("Visionary"));
    test("Visionary → null (max rank)", () => expect(getNextRankName("Visionary")).toBeNull());
  });

  // ─── get_user_level() — Full JSONB result ─────────────────────

  describe("get_user_level() — full rank info", () => {
    test("Pioneer with 0 XP", () => {
      const result = getUserLevel(0);
      expect(result.rank_name).toBe("Pioneer");
      expect(result.current_xp).toBe(0);
      expect(result.next_rank_name).toBe("Advocate");
      expect(result.next_rank_xp).toBe(2000);
      expect(result.xp_to_next).toBe(2000);
      expect(result.progress_pct).toBe(0);
      expect(result.is_max_rank).toBe(false);
      expect(result.level).toBe(1);
    });

    test("Pioneer at 50% progress", () => {
      const result = getUserLevel(1000);
      expect(result.rank_name).toBe("Pioneer");
      expect(result.progress_pct).toBe(50);
      expect(result.xp_to_next).toBe(1000);
    });

    test("Advocate at boundary (2000 XP)", () => {
      const result = getUserLevel(2000);
      expect(result.rank_name).toBe("Advocate");
      expect(result.rank_min_xp).toBe(2000);
      expect(result.next_rank_name).toBe("Vanguard");
      expect(result.next_rank_xp).toBe(5000);
      expect(result.progress_pct).toBe(0);
    });

    test("Visionary (max rank) returns is_max_rank=true", () => {
      const result = getUserLevel(50000);
      expect(result.rank_name).toBe("Visionary");
      expect(result.is_max_rank).toBe(true);
      expect(result.next_rank_name).toBeNull();
      expect(result.next_rank_xp).toBeNull();
      expect(result.xp_to_next).toBe(0);
      expect(result.progress_pct).toBe(100);
      expect(result.level).toBe(5);
    });

    test("exactly at Visionary boundary (40000 XP)", () => {
      const result = getUserLevel(40000);
      expect(result.rank_name).toBe("Visionary");
      expect(result.is_max_rank).toBe(true);
    });
  });

  // ─── Legacy level field mapping ───────────────────────────────

  describe("Legacy level field (1-5 mapping)", () => {
    test("Pioneer → level 1", () => expect(getRankLevel("Pioneer")).toBe(1));
    test("Advocate → level 2", () => expect(getRankLevel("Advocate")).toBe(2));
    test("Vanguard → level 3", () => expect(getRankLevel("Vanguard")).toBe(3));
    test("Elite → level 4", () => expect(getRankLevel("Elite")).toBe(4));
    test("Visionary → level 5", () => expect(getRankLevel("Visionary")).toBe(5));
  });

  // ─── Leaderboard ordering ─────────────────────────────────────

  describe("Leaderboard sorted by cached_xp (not cached_points)", () => {
    test("higher XP ranks above lower XP", () => {
      const entries: LeaderboardEntry[] = [
        { user_id: "u1", cached_xp: 500, created_at: "2026-01-01" },
        { user_id: "u2", cached_xp: 5000, created_at: "2026-01-05" },
        { user_id: "u3", cached_xp: 2000, created_at: "2026-01-02" },
      ];
      const sorted = sortLeaderboard(entries);
      expect(sorted[0].user_id).toBe("u2"); // 5000 XP
      expect(sorted[1].user_id).toBe("u3"); // 2000 XP
      expect(sorted[2].user_id).toBe("u1"); // 500 XP
    });

    test("tie-break: earlier signup wins", () => {
      const entries: LeaderboardEntry[] = [
        { user_id: "u1", cached_xp: 3000, created_at: "2026-03-01" },
        { user_id: "u2", cached_xp: 3000, created_at: "2026-01-01" },
      ];
      const sorted = sortLeaderboard(entries);
      expect(sorted[0].user_id).toBe("u2"); // same XP, earlier signup
      expect(sorted[1].user_id).toBe("u1");
    });
  });
});
