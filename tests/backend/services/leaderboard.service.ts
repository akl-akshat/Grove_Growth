/**
 * backend/services/leaderboard.service.ts
 *
 * Pure-TypeScript extraction of the leaderboard + rank + level
 * business rules from supabase/migrations/006_gamification.sql.
 *
 * Rules mirrored:
 *   get_leaderboard():
 *     1.  Only ACTIVE STUDENTs are ranked (role = STUDENT, is_active = true)
 *     2.  Primary sort: cached_points DESC
 *     3.  Tie-break: created_at ASC (earlier signup wins on equal points)
 *     4.  Rank assigned via ROW_NUMBER (1-based, sequential, no gaps)
 *     5.  Supports limit + offset pagination
 *     6.  badge_count included per user (0 when none)
 *
 *   get_user_rank():
 *     7.  rank = count(users with more points OR same points AND earlier signup) + 1
 *     8.  Inactive / non-student users not counted
 *     9.  percentile = ROUND(100 * (1 - rank / total_users), 1)
 *     10. user not found → error
 *
 *   calculate_level():
 *     11. Deterministic step-function from points to level (1–10)
 *     12. Boundary values: 100→L2, 300→L3, 700→L4, 1500→L5,
 *                          3000→L6, 6000→L7, 12000→L8, 25000→L9, 50000→L10
 */

// ════════════════════════════════════════════════════════════════
// TYPES
// ════════════════════════════════════════════════════════════════

export interface UserRecord {
  id:           string;
  full_name:    string;
  avatar_url:   string | null;
  college_name: string | null;
  cached_points: number;
  cached_xp:    number;
  level:        number;
  streak_days:  number;
  created_at:   string;     // ISO 8601 — used as tie-break
  is_active:    boolean;
  role:         "STUDENT" | "ADMIN";
  badge_count:  number;
}

export interface LeaderboardEntry {
  rank:          number;
  user_id:       string;
  full_name:     string;
  avatar_url:    string | null;
  college_name:  string | null;
  cached_points: number;
  level:         number;
  badge_count:   number;
}

export interface UserRankResult {
  rank:          number;
  total_users:   number;
  percentile:    number;
  cached_points: number;
}

export interface RankError { code: string; message: string; }

// ════════════════════════════════════════════════════════════════
// REPOSITORY INTERFACE
// ════════════════════════════════════════════════════════════════

export interface UserRepository {
  findAll(): Promise<UserRecord[]>;
  findById(id: string): Promise<UserRecord | null>;
}

// ════════════════════════════════════════════════════════════════
// PURE FUNCTIONS  (ported from SQL IMMUTABLE functions)
// ════════════════════════════════════════════════════════════════

/** Mirrors calculate_level() — deterministic step function. */
export function calculateLevel(points: number): number {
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

/** Mirrors get_level_threshold() */
export function getLevelThreshold(level: number): number {
  const thresholds: Record<number, number> = {
    1: 0, 2: 100, 3: 300, 4: 700, 5: 1500,
    6: 3000, 7: 6000, 8: 12000, 9: 25000, 10: 50000,
  };
  return thresholds[level] ?? 0;
}

/** Sort comparator that mirrors (cached_points DESC, created_at ASC). */
export function leaderboardComparator(a: UserRecord, b: UserRecord): number {
  if (b.cached_points !== a.cached_points)
    return b.cached_points - a.cached_points;          // higher points first
  return a.created_at.localeCompare(b.created_at);     // earlier signup first
}

// ════════════════════════════════════════════════════════════════
// SERVICE
// ════════════════════════════════════════════════════════════════

export class LeaderboardService {
  constructor(private readonly users: UserRepository) {}

  // ── get_leaderboard() ──────────────────────────────────────────
  async getLeaderboard(
    limit  = 50,
    offset = 0,
  ): Promise<LeaderboardEntry[]> {
    const all = await this.users.findAll();

    // Filter: active students only
    const eligible = all.filter(u => u.is_active && u.role === "STUDENT");

    // Sort: points DESC, created_at ASC (tie-break)
    eligible.sort(leaderboardComparator);

    // Assign 1-based sequential ranks (ROW_NUMBER — no gaps)
    return eligible
      .slice(offset, offset + limit)
      .map((u, i) => ({
        rank:          offset + i + 1,
        user_id:       u.id,
        full_name:     u.full_name,
        avatar_url:    u.avatar_url,
        college_name:  u.college_name,
        cached_points: u.cached_points,
        level:         u.level,
        badge_count:   u.badge_count,
      }));
  }

  // ── get_user_rank() ────────────────────────────────────────────
  async getUserRank(
    userId: string,
  ): Promise<{ result: UserRankResult } | { error: RankError }> {
    const user = await this.users.findById(userId);
    if (!user || !user.is_active)
      return { error: { code: "USER_NOT_FOUND", message: "User not found" } };

    const all = await this.users.findAll();
    const students = all.filter(u => u.is_active && u.role === "STUDENT");

    // rank = users ranked above me + 1
    // "ranked above" = more points OR (same points AND earlier created_at)
    const above = students.filter(u =>
      u.cached_points > user.cached_points ||
      (u.cached_points === user.cached_points && u.created_at < user.created_at),
    );
    const rank       = above.length + 1;
    const totalUsers = students.length;
    const percentile = totalUsers > 0
      ? Math.round(1000 * (1 - rank / totalUsers)) / 10   // ROUND(100*(1-r/n), 1)
      : 0;

    return {
      result: {
        rank,
        total_users:   totalUsers,
        percentile,
        cached_points: user.cached_points,
      },
    };
  }
}
