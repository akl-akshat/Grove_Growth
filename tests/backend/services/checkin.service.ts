/**
 * backend/services/checkin.service.ts
 *
 * Pure-TypeScript extraction of daily_checkin_atomic()
 * from supabase/migrations/005_atomic_operations.sql.
 *
 * Rules mirrored exactly:
 *   1.  user_id is required
 *   2.  user must exist
 *   3.  already checked-in today → ALREADY_CHECKED_IN
 *       (mirrors UNIQUE(user_id, checkin_date) constraint)
 *   4.  streak calculation:
 *         last_checkin_date = yesterday → streak + 1  (consecutive)
 *         any other case               → streak = 1  (reset)
 *   5.  streak-scaled points:
 *         streak >= 30 → 50 pts
 *         streak >= 14 → 30 pts
 *         streak >= 7  → 20 pts
 *         streak >= 3  → 15 pts
 *         else         → 10 pts
 *   6.  insert daily_checkin row (user_id, date, points_earned, streak_count)
 *   7.  call award_points with type DAILY_CHECKIN
 *   8.  update user: streak_days = new streak, last_checkin_date = today
 *   9.  return: points_earned, streak_days, total_points (new cached_points)
 */

// ════════════════════════════════════════════════════════════════
// TYPES
// ════════════════════════════════════════════════════════════════

export interface UserRecord {
  id:                string;
  cached_points:     number;
  streak_days:       number;
  last_checkin_date: string | null;  // 'YYYY-MM-DD' or null
}

export interface CheckinRecord {
  id:            string;
  user_id:       string;
  checkin_date:  string;   // 'YYYY-MM-DD'
  points_earned: number;
  streak_count:  number;
  created_at:    string;
}

export interface CheckinResult {
  points_earned: number;
  streak_days:   number;
  total_points:  number;
}

export interface CheckinError { code: string; message: string; }

// ════════════════════════════════════════════════════════════════
// REPOSITORY INTERFACES
// ════════════════════════════════════════════════════════════════

export interface UserRepository {
  findById(id: string): Promise<UserRecord | null>;
  updateStreak(
    id: string,
    streakDays: number,
    lastCheckinDate: string,
    newCachedPoints: number,
  ): Promise<void>;
}

export interface CheckinRepository {
  /** Returns existing record for (userId, date), or null. */
  findByUserAndDate(userId: string, date: string): Promise<CheckinRecord | null>;
  save(record: Omit<CheckinRecord, "id" | "created_at">): Promise<CheckinRecord>;
}

export interface PointsGateway {
  award(userId: string, amount: number, description: string): Promise<void>;
}

// ════════════════════════════════════════════════════════════════
// PURE HELPERS  (deterministic — easy to unit-test in isolation)
// ════════════════════════════════════════════════════════════════

/** Mirrors the streak CASE block from daily_checkin_atomic. */
export function calculateStreakPoints(newStreak: number): number {
  if (newStreak >= 30) return 50;
  if (newStreak >= 14) return 30;
  if (newStreak >= 7)  return 20;
  if (newStreak >= 3)  return 15;
  return 10;
}

/** Compute new streak given last check-in date and today. */
export function computeNewStreak(
  lastCheckinDate: string | null,
  today: string,               // 'YYYY-MM-DD'
  currentStreak: number,
): number {
  if (!lastCheckinDate) return 1;
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yStr = yesterday.toISOString().slice(0, 10);
  return lastCheckinDate === yStr ? currentStreak + 1 : 1;
}

// ════════════════════════════════════════════════════════════════
// SERVICE
// ════════════════════════════════════════════════════════════════

export class CheckinService {
  constructor(
    private readonly users:    UserRepository,
    private readonly checkins: CheckinRepository,
    private readonly points:   PointsGateway,
    /** Injected so tests can control "today" deterministically. */
    private readonly getToday: () => string = () =>
      new Date().toISOString().slice(0, 10),
  ) {}

  async checkIn(
    userId: string,
  ): Promise<{ result: CheckinResult } | { error: CheckinError }> {

    const err = (code: string, message: string) => ({ error: { code, message } });

    // ── 1. Input presence ──────────────────────────────────────
    if (!userId?.trim()) return err("MISSING_USER", "user_id is required");

    // ── 2. User existence ──────────────────────────────────────
    const user = await this.users.findById(userId);
    if (!user) return err("USER_NOT_FOUND", "User not found");

    // ── 3. Unique constraint: already checked in today ─────────
    const today = this.getToday();
    const existing = await this.checkins.findByUserAndDate(userId, today);
    if (existing) return err("ALREADY_CHECKED_IN", "Already checked in today");

    // ── 4. Streak calculation ──────────────────────────────────
    const newStreak   = computeNewStreak(user.last_checkin_date, today, user.streak_days);
    const ptsEarned   = calculateStreakPoints(newStreak);
    const newTotal    = user.cached_points + ptsEarned;

    // ── 5. Persist check-in record ─────────────────────────────
    await this.checkins.save({
      user_id:       userId,
      checkin_date:  today,
      points_earned: ptsEarned,
      streak_count:  newStreak,
    });

    // ── 6. Award points ────────────────────────────────────────
    await this.points.award(
      userId,
      ptsEarned,
      `Day ${newStreak} streak check-in`,
    );

    // ── 7. Update user ─────────────────────────────────────────
    await this.users.updateStreak(userId, newStreak, today, newTotal);

    return {
      result: {
        points_earned: ptsEarned,
        streak_days:   newStreak,
        total_points:  newTotal,
      },
    };
  }
}
