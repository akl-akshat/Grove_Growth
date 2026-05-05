/**
 * backend/services/points.service.ts
 *
 * Pure-TypeScript extraction of the points system business rules.
 * Source:
 *   - supabase/migrations/005_atomic_operations.sql  (award_points, award_badge_atomic,
 *                                                     check_and_award_badges)
 *   - supabase/migrations/015_xp_reward_column.sql   (award_points with explicit XP)
 *
 * Rules:
 *   award_points():
 *     1. amount must NOT be 0
 *     2. inserts a PointsTransaction row
 *     3. increments user.cached_points by amount
 *     4. negative amount decrements cached_points (redemption deduction)
 *     5. cached_points must not go negative (guard)
 *     6. TASK_REWARD + positive amount → also increments user.cached_xp by xp_amount
 *     7. other tx types → cached_xp unchanged
 *
 *   awardBadge():
 *     8.  badge not found → returns false (silent)
 *     9.  duplicate badge (already earned) → returns false, no points awarded
 *     10. new badge + bonus_points > 0 → award BADGE_BONUS points
 *     11. new badge + bonus_points = 0 → no points transaction
 *     12. returns true on first award
 *
 *   checkAndAwardBadges():
 *     13. tasks_completed criteria → met if enrollment count >= criteria_value
 *     14. streak_days criteria     → met if user.streak_days >= criteria_value
 *     15. total_points criteria    → met if user.cached_points >= criteria_value
 *     16. unknown criteria_type    → skipped (returns false)
 *     17. returns list of newly awarded badge names
 */

// ════════════════════════════════════════════════════════════════
// TYPES  (mirrored from 001_schema.sql)
// ════════════════════════════════════════════════════════════════

export type PointsTxType =
  | "TASK_REWARD"
  | "DAILY_CHECKIN"
  | "SPIN_WHEEL"
  | "REWARD_REDEMPTION"
  | "BADGE_BONUS";

export interface UserRecord {
  id:           string;
  cached_points: number;
  cached_xp:    number;
  streak_days:  number;
}

export interface PointsTransactionRecord {
  id:             string;
  user_id:        string;
  amount:         number;
  type:           PointsTxType;
  description:    string | null;
  reference_id:   string | null;
  reference_type: string | null;
  created_at:     string;
}

export interface BadgeRecord {
  id:             string;
  name:           string;
  description:    string;
  criteria_type:  "tasks_completed" | "streak_days" | "total_points" | string;
  criteria_value: number;
  bonus_points:   number;
}

export interface AwardPointsInput {
  userId:        string;
  amount:        number;
  type:          PointsTxType;
  description?:  string;
  referenceId?:  string;
  referenceType?: string;
  /** Explicit XP amount — only used when type = TASK_REWARD */
  xpAmount?:     number;
}

export interface AwardPointsResult {
  transactionId: string;
  newCachedPoints: number;
  newCachedXp:    number;
}

export interface PointsError { code: string; message: string; }

// ════════════════════════════════════════════════════════════════
// REPOSITORY INTERFACES
// ════════════════════════════════════════════════════════════════

export interface UserRepository {
  findById(id: string): Promise<UserRecord | null>;
  updatePoints(id: string, newPoints: number, newXp: number): Promise<void>;
}

export interface TransactionRepository {
  save(record: Omit<PointsTransactionRecord, "id" | "created_at">): Promise<PointsTransactionRecord>;
  findByUser(userId: string): Promise<PointsTransactionRecord[]>;
}

export interface BadgeLookup {
  findById(id: string): Promise<BadgeRecord | null>;
  findAll(): Promise<BadgeRecord[]>;
}

export interface UserBadgeRepository {
  hasEarned(userId: string, badgeId: string): Promise<boolean>;
  award(userId: string, badgeId: string): Promise<boolean>; // true = first time, false = dup
}

export interface EnrollmentStatsLookup {
  countCompleted(userId: string): Promise<number>;
}

// ════════════════════════════════════════════════════════════════
// SERVICE
// ════════════════════════════════════════════════════════════════

export class PointsService {
  constructor(
    private readonly users:        UserRepository,
    private readonly transactions: TransactionRepository,
    private readonly badges:       BadgeLookup,
    private readonly userBadges:   UserBadgeRepository,
    private readonly enrollStats:  EnrollmentStatsLookup,
  ) {}

  // ── award_points() ────────────────────────────────────────────
  async awardPoints(
    input: AwardPointsInput,
  ): Promise<{ result: AwardPointsResult } | { error: PointsError }> {

    const err = (code: string, message: string) => ({ error: { code, message } });

    if (input.amount === 0)
      return err("ZERO_AMOUNT", "Points amount cannot be zero");

    const user = await this.users.findById(input.userId);
    if (!user) return err("USER_NOT_FOUND", "User not found");

    // Insert transaction
    const tx = await this.transactions.save({
      user_id:        input.userId,
      amount:         input.amount,
      type:           input.type,
      description:    input.description ?? null,
      reference_id:   input.referenceId  ?? null,
      reference_type: input.referenceType ?? null,
    });

    // Update cached_points
    const newPoints = user.cached_points + input.amount;
    if (newPoints < 0)
      return err("INSUFFICIENT_POINTS", "Insufficient points (would go negative)");

    // Update XP only for TASK_REWARD with positive amount
    let newXp = user.cached_xp;
    if (input.type === "TASK_REWARD" && input.amount > 0) {
      const xpDelta = input.xpAmount ?? input.amount;
      newXp = user.cached_xp + xpDelta;
    }

    await this.users.updatePoints(input.userId, newPoints, newXp);

    return {
      result: {
        transactionId:   tx.id,
        newCachedPoints: newPoints,
        newCachedXp:     newXp,
      },
    };
  }

  // ── award_badge_atomic() ──────────────────────────────────────
  async awardBadge(
    userId: string,
    badgeId: string,
  ): Promise<{ awarded: boolean; bonusPointsTxId?: string }> {

    const badge = await this.badges.findById(badgeId);
    if (!badge) return { awarded: false };

    const isNew = await this.userBadges.award(userId, badgeId);
    if (!isNew) return { awarded: false };

    let bonusPointsTxId: string | undefined;
    if (badge.bonus_points > 0) {
      const r = await this.awardPoints({
        userId,
        amount:        badge.bonus_points,
        type:          "BADGE_BONUS",
        description:   `Badge earned: ${badge.name}`,
        referenceId:   badgeId,
        referenceType: "badge",
      });
      if ("result" in r) bonusPointsTxId = r.result.transactionId;
    }

    return { awarded: true, bonusPointsTxId };
  }

  // ── check_and_award_badges() ──────────────────────────────────
  async checkAndAwardBadges(
    userId: string,
  ): Promise<{ newlyAwarded: string[] }> {

    const user = await this.users.findById(userId);
    if (!user) return { newlyAwarded: [] };

    const completedTasks = await this.enrollStats.countCompleted(userId);
    const allBadges      = await this.badges.findAll();

    const newlyAwarded: string[] = [];

    for (const badge of allBadges) {
      let met = false;
      switch (badge.criteria_type) {
        case "tasks_completed": met = completedTasks >= badge.criteria_value; break;
        case "streak_days":     met = user.streak_days >= badge.criteria_value; break;
        case "total_points":    met = user.cached_points >= badge.criteria_value; break;
        default:                met = false;
      }
      if (met) {
        const { awarded } = await this.awardBadge(userId, badge.id);
        if (awarded) newlyAwarded.push(badge.name);
      }
    }

    return { newlyAwarded };
  }
}
