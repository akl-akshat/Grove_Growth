/**
 * backend/services/redemption.service.ts
 *
 * Pure-TypeScript extraction of redeem_reward_atomic() (005_atomic_operations.sql)
 * and the redeem-reward edge function business rules.
 *
 * Rules mirrored:
 *   1.  reward_id is required
 *   2.  reward must exist
 *   3.  reward must be active (is_active = true)
 *   4.  reward must have stock > 0
 *   5.  user must exist (findById)
 *   6.  user must have cached_points >= reward.cost_points
 *   7.  on success: stock decremented by 1  (atomic)
 *   8.  on success: points deducted via negative award_points (REWARD_REDEMPTION)
 *   9.  on success: redemption record created with status = 'PENDING'
 *   10. result: redemption_id, points_spent, remaining_points
 *   11. redemption linked to user_id + reward_id
 */

// ════════════════════════════════════════════════════════════════
// TYPES
// ════════════════════════════════════════════════════════════════

export interface UserRecord {
  id:            string;
  cached_points: number;
}

export interface RewardRecord {
  id:           string;
  name:         string;
  cost_points:  number;
  stock:        number;
  is_active:    boolean;
}

export type RedemptionStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface RedemptionRecord {
  id:           string;
  user_id:      string;
  reward_id:    string;
  points_spent: number;
  status:       RedemptionStatus;
  created_at:   string;
}

export interface RedemptionResult {
  redemption_id:    string;
  points_spent:     number;
  remaining_points: number;
}

export interface RedemptionError { code: string; message: string; }

// ════════════════════════════════════════════════════════════════
// REPOSITORY INTERFACES
// ════════════════════════════════════════════════════════════════

export interface UserRepository {
  findById(id: string): Promise<UserRecord | null>;
  deductPoints(id: string, amount: number): Promise<number>; // returns new cached_points
}

export interface RewardRepository {
  findById(id: string): Promise<RewardRecord | null>;
  decrementStock(id: string): Promise<void>;
}

export interface RedemptionRepository {
  save(record: Omit<RedemptionRecord, "id" | "created_at">): Promise<RedemptionRecord>;
}

// ════════════════════════════════════════════════════════════════
// SERVICE
// ════════════════════════════════════════════════════════════════

export class RedemptionService {
  constructor(
    private readonly users:       UserRepository,
    private readonly rewards:     RewardRepository,
    private readonly redemptions: RedemptionRepository,
  ) {}

  async redeem(
    userId:   string,
    rewardId: string,
  ): Promise<{ result: RedemptionResult } | { error: RedemptionError }> {

    const err = (code: string, message: string) => ({ error: { code, message } });

    // ── 1. Input presence ──────────────────────────────────────
    if (!userId?.trim())   return err("MISSING_USER",   "user_id is required");
    if (!rewardId?.trim()) return err("MISSING_REWARD", "reward_id is required");

    // ── 2. Reward existence + guards ──────────────────────────
    const reward = await this.rewards.findById(rewardId);
    if (!reward)           return err("REWARD_NOT_FOUND",    "Reward not found");
    if (!reward.is_active) return err("REWARD_UNAVAILABLE",  "Reward is no longer available");
    if (reward.stock <= 0) return err("OUT_OF_STOCK",        "Reward is out of stock");

    // ── 3. User existence + balance check ─────────────────────
    const user = await this.users.findById(userId);
    if (!user)             return err("USER_NOT_FOUND",       "User not found");
    if (user.cached_points < reward.cost_points)
                           return err("INSUFFICIENT_POINTS",
                             `Insufficient points. Need ${reward.cost_points}, have ${user.cached_points}`);

    // ── 4. Atomic: decrement stock, deduct points, create record
    await this.rewards.decrementStock(rewardId);
    const newPoints = await this.users.deductPoints(userId, reward.cost_points);

    const record = await this.redemptions.save({
      user_id:      userId,
      reward_id:    rewardId,
      points_spent: reward.cost_points,
      status:       "PENDING",
    });

    return {
      result: {
        redemption_id:    record.id,
        points_spent:     reward.cost_points,
        remaining_points: newPoints,
      },
    };
  }
}
