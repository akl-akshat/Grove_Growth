/**
 * integrationTesting/backend/__tests__/redemption.integration.test.ts
 *
 * ══════════════════════════════════════════════════════════════════
 * INTEGRATION TESTS — Reward Redemption Flow
 * ══════════════════════════════════════════════════════════════════
 *
 * Calls the REAL Supabase RPC: redeem_reward_atomic()
 * Source: supabase/migrations/005_atomic_operations.sql
 *
 * The RPC atomically (all-or-nothing):
 *   1. Locks reward row → checks is_active + stock > 0
 *   2. Locks user row   → checks cached_points >= cost_points
 *   3. Decrements reward.stock by 1
 *   4. Calls award_points(user, -cost_points, REWARD_REDEMPTION, ...)
 *      → inserts points_transaction (negative amount)
 *      → decrements users.cached_points
 *   5. Inserts redemption row (status = PENDING)
 *   6. Returns: redemption_id, points_spent, remaining_points
 *
 * DB tables validated across all tests:
 *   reward             → stock (decremented by 1)
 *   users              → cached_points (decremented by cost_points)
 *   points_transaction → type=REWARD_REDEMPTION, amount=-cost_points, reference_id
 *   redemption         → user_id, reward_id, points_spent, status=PENDING
 *
 * Lifecycle:
 *   beforeAll  – create student user with known points balance
 *   beforeEach – seed fresh reward row; reset student.cached_points
 *   afterEach  – delete redemption records, points_transactions, reward
 *   afterAll   – delete auth user
 */

import { SupabaseClient } from "@supabase/supabase-js";
import { v4 as uuidv4 }  from "uuid";
import { getServiceClient, getAnonClient, hasCredentials } from "../../setup/supabaseClients";
import { uniqueEmail, VALID_PASSWORD, cleanupUser } from "../../setup/testHelpers";
import { verifyUser } from "../../setup/seedHelpers";

// ════════════════════════════════════════════════════════════════
// SKIP GUARD
// ════════════════════════════════════════════════════════════════

const SKIP = !hasCredentials();
const maybeDescribe = SKIP ? describe.skip : describe;
if (SKIP) console.warn("\n⏭️  SKIPPING redemption integration tests — .env.test not found.\n");

// ════════════════════════════════════════════════════════════════
// SEED HELPERS
// ════════════════════════════════════════════════════════════════

interface SeedRewardOpts {
  cost_points?: number;
  stock?:       number;
  is_active?:   boolean;
}

async function seedReward(
  svc: SupabaseClient,
  opts: SeedRewardOpts = {},
): Promise<string> {
  const { data, error } = await svc
    .from("reward")
    .insert({
      name:        `Test Reward ${uuidv4().slice(0, 6)}`,
      description: "Integration test reward",
      cost_points: opts.cost_points ?? 100,
      stock:       opts.stock       ?? 10,
      is_active:   opts.is_active   ?? true,
    })
    .select("id")
    .single();

  if (error) throw new Error(`seedReward failed: ${error.message}`);
  return data.id as string;
}

async function callRedeem(
  svc: SupabaseClient,
  userId: string,
  rewardId: string,
): Promise<{ data: any; error: any }> {
  return svc.rpc("redeem_reward_atomic", {
    p_user_id:   userId,
    p_reward_id: rewardId,
  });
}

// ════════════════════════════════════════════════════════════════
// SUITE
// ════════════════════════════════════════════════════════════════

maybeDescribe("REDEMPTION Integration — Reward Redemption Flow", () => {
  let svc:          SupabaseClient;
  let studentEmail: string;
  let studentId:    string;
  let rewardId:     string;

  const COST        = 200;
  const INIT_POINTS = 500;

  // ── One-time user setup ──────────────────────────────────────

  beforeAll(async () => {
    svc          = getServiceClient();
    studentEmail = uniqueEmail("redeemer");

    const { data: s } = await getAnonClient().auth.signUp({
      email: studentEmail, password: VALID_PASSWORD,
      options: { data: { full_name: "Redeemer Student" } },
    });
    studentId = s.user!.id;
    await verifyUser(svc, studentId);
  });

  afterAll(async () => {
    await cleanupUser(svc, studentEmail);
  });

  // ── Per-test: fresh reward + reset student points ────────────

  beforeEach(async () => {
    rewardId = await seedReward(svc, { cost_points: COST, stock: 10 });

    // Known starting balance: INIT_POINTS
    await svc.from("users").update({ cached_points: INIT_POINTS }).eq("id", studentId);

    // Clear any leftover transactions + redemptions
    await svc.from("points_transaction").delete().eq("user_id", studentId);
    await svc.from("redemption").delete().eq("user_id", studentId);
  });

  afterEach(async () => {
    await svc.from("points_transaction").delete().eq("user_id", studentId);
    await svc.from("redemption").delete().eq("user_id", studentId);
    await svc.from("reward").delete().eq("id", rewardId);
  });

  // ════════════════════════════════════════════════════════════
  // 1. Successful redemption — RPC result shape
  // ════════════════════════════════════════════════════════════

  describe("Successful redemption — result shape", () => {
    test("RPC returns no error", async () => {
      const { error } = await callRedeem(svc, studentId, rewardId);
      expect(error).toBeNull();
    });

    test("data contains redemption_id (non-empty)", async () => {
      const { data } = await callRedeem(svc, studentId, rewardId);
      expect(data?.redemption_id).toBeTruthy();
    });

    test("data.points_spent = reward.cost_points", async () => {
      const { data } = await callRedeem(svc, studentId, rewardId);
      expect(data?.points_spent).toBe(COST);
    });

    test("data.remaining_points = initial - cost_points", async () => {
      const { data } = await callRedeem(svc, studentId, rewardId);
      expect(data?.remaining_points).toBe(INIT_POINTS - COST);
    });
  });

  // ════════════════════════════════════════════════════════════
  // 2. Points deducted — users table
  // ════════════════════════════════════════════════════════════

  describe("Points deducted — users.cached_points", () => {
    test("cached_points decremented by cost_points after redemption", async () => {
      await callRedeem(svc, studentId, rewardId);
      const { data } = await svc
        .from("users").select("cached_points").eq("id", studentId).single();
      expect(data?.cached_points).toBe(INIT_POINTS - COST);
    });

    test("exact boundary: user has exactly cost_points → deducted to 0", async () => {
      await svc.from("users").update({ cached_points: COST }).eq("id", studentId);
      const { error } = await callRedeem(svc, studentId, rewardId);
      expect(error).toBeNull();

      const { data } = await svc
        .from("users").select("cached_points").eq("id", studentId).single();
      expect(data?.cached_points).toBe(0);
    });

    test("multiple redemptions reduce points cumulatively", async () => {
      const reward2 = await seedReward(svc, { cost_points: COST, stock: 5 });
      await callRedeem(svc, studentId, rewardId);
      await callRedeem(svc, studentId, reward2);

      const { data } = await svc
        .from("users").select("cached_points").eq("id", studentId).single();
      expect(data?.cached_points).toBe(INIT_POINTS - COST * 2);

      await svc.from("reward").delete().eq("id", reward2);
    });
  });

  // ════════════════════════════════════════════════════════════
  // 3. Inventory reduced — reward table
  // ════════════════════════════════════════════════════════════

  describe("Inventory reduced — reward.stock", () => {
    test("reward.stock decremented by 1 after redemption", async () => {
      const { data: before } = await svc
        .from("reward").select("stock").eq("id", rewardId).single();

      await callRedeem(svc, studentId, rewardId);

      const { data: after } = await svc
        .from("reward").select("stock").eq("id", rewardId).single();
      expect(after?.stock).toBe((before?.stock ?? 0) - 1);
    });

    test("stock = 1 (last item): decremented to 0 after redemption", async () => {
      const lastStockReward = await seedReward(svc, { cost_points: COST, stock: 1 });
      await callRedeem(svc, studentId, lastStockReward);

      const { data } = await svc
        .from("reward").select("stock").eq("id", lastStockReward).single();
      expect(data?.stock).toBe(0);

      await svc.from("reward").delete().eq("id", lastStockReward);
    });

    test("stock is an integer (not float) after decrement", async () => {
      await callRedeem(svc, studentId, rewardId);
      const { data } = await svc
        .from("reward").select("stock").eq("id", rewardId).single();
      expect(Number.isInteger(data?.stock)).toBe(true);
    });
  });

  // ════════════════════════════════════════════════════════════
  // 4. Redemption record created
  // ════════════════════════════════════════════════════════════

  describe("Redemption record created", () => {
    test("exactly one redemption row created", async () => {
      await callRedeem(svc, studentId, rewardId);
      const { count } = await svc
        .from("redemption")
        .select("id", { count: "exact", head: true })
        .eq("user_id", studentId)
        .eq("reward_id", rewardId);
      expect(count).toBe(1);
    });

    test("redemption.user_id = studentId", async () => {
      const { data: rpc } = await callRedeem(svc, studentId, rewardId);
      const { data } = await svc
        .from("redemption").select("user_id").eq("id", rpc.redemption_id).single();
      expect(data?.user_id).toBe(studentId);
    });

    test("redemption.reward_id = rewardId", async () => {
      const { data: rpc } = await callRedeem(svc, studentId, rewardId);
      const { data } = await svc
        .from("redemption").select("reward_id").eq("id", rpc.redemption_id).single();
      expect(data?.reward_id).toBe(rewardId);
    });

    test("redemption.status = PENDING", async () => {
      const { data: rpc } = await callRedeem(svc, studentId, rewardId);
      const { data } = await svc
        .from("redemption").select("status").eq("id", rpc.redemption_id).single();
      expect(data?.status).toBe("PENDING");
    });

    test("redemption.points_spent = cost_points", async () => {
      const { data: rpc } = await callRedeem(svc, studentId, rewardId);
      const { data } = await svc
        .from("redemption").select("points_spent").eq("id", rpc.redemption_id).single();
      expect(data?.points_spent).toBe(COST);
    });
  });

  // ════════════════════════════════════════════════════════════
  // 5. PointsTransaction created (negative deduction)
  // ════════════════════════════════════════════════════════════

  describe("PointsTransaction record", () => {
    test("exactly one points_transaction row created", async () => {
      await callRedeem(svc, studentId, rewardId);
      const { count } = await svc
        .from("points_transaction")
        .select("id", { count: "exact", head: true })
        .eq("user_id", studentId);
      expect(count).toBe(1);
    });

    test("transaction type = REWARD_REDEMPTION", async () => {
      await callRedeem(svc, studentId, rewardId);
      const { data } = await svc
        .from("points_transaction")
        .select("type")
        .eq("user_id", studentId)
        .single();
      expect(data?.type).toBe("REWARD_REDEMPTION");
    });

    test("transaction amount = -cost_points (negative deduction)", async () => {
      await callRedeem(svc, studentId, rewardId);
      const { data } = await svc
        .from("points_transaction")
        .select("amount")
        .eq("user_id", studentId)
        .single();
      expect(data?.amount).toBe(-COST);
    });

    test("transaction reference_id = reward_id", async () => {
      await callRedeem(svc, studentId, rewardId);
      const { data } = await svc
        .from("points_transaction")
        .select("reference_id, reference_type")
        .eq("user_id", studentId)
        .single();
      expect(data?.reference_id).toBe(rewardId);
      expect(data?.reference_type).toBe("reward");
    });
  });

  // ════════════════════════════════════════════════════════════
  // 6. Insufficient points — blocked
  // ════════════════════════════════════════════════════════════

  describe("Insufficient points — fails", () => {
    test("user with 0 points → RPC error", async () => {
      await svc.from("users").update({ cached_points: 0 }).eq("id", studentId);
      const { error } = await callRedeem(svc, studentId, rewardId);
      expect(error).not.toBeNull();
    });

    test("user with cost_points - 1 → RPC error (exact boundary)", async () => {
      await svc.from("users").update({ cached_points: COST - 1 }).eq("id", studentId);
      const { error } = await callRedeem(svc, studentId, rewardId);
      expect(error).not.toBeNull();
    });

    test("insufficient points: cached_points NOT deducted", async () => {
      await svc.from("users").update({ cached_points: COST - 1 }).eq("id", studentId);
      await callRedeem(svc, studentId, rewardId);
      const { data } = await svc
        .from("users").select("cached_points").eq("id", studentId).single();
      expect(data?.cached_points).toBe(COST - 1); // unchanged
    });

    test("insufficient points: reward.stock NOT decremented", async () => {
      const { data: before } = await svc
        .from("reward").select("stock").eq("id", rewardId).single();
      await svc.from("users").update({ cached_points: 0 }).eq("id", studentId);
      await callRedeem(svc, studentId, rewardId);
      const { data: after } = await svc
        .from("reward").select("stock").eq("id", rewardId).single();
      expect(after?.stock).toBe(before?.stock); // unchanged
    });

    test("insufficient points: NO redemption row created", async () => {
      await svc.from("users").update({ cached_points: 0 }).eq("id", studentId);
      await callRedeem(svc, studentId, rewardId);
      const { count } = await svc
        .from("redemption")
        .select("id", { count: "exact", head: true })
        .eq("user_id", studentId);
      expect(count).toBe(0);
    });

    test("insufficient points: NO points_transaction row created", async () => {
      await svc.from("users").update({ cached_points: 0 }).eq("id", studentId);
      await callRedeem(svc, studentId, rewardId);
      const { count } = await svc
        .from("points_transaction")
        .select("id", { count: "exact", head: true })
        .eq("user_id", studentId);
      expect(count).toBe(0);
    });
  });

  // ════════════════════════════════════════════════════════════
  // 7. Out of stock — blocked
  // ════════════════════════════════════════════════════════════

  describe("Out of stock — fails", () => {
    test("stock = 0 → RPC error", async () => {
      const outOfStock = await seedReward(svc, { cost_points: COST, stock: 0 });
      const { error } = await callRedeem(svc, studentId, outOfStock);
      expect(error).not.toBeNull();
      await svc.from("reward").delete().eq("id", outOfStock);
    });

    test("out of stock: cached_points NOT deducted", async () => {
      const outOfStock = await seedReward(svc, { cost_points: COST, stock: 0 });
      await callRedeem(svc, studentId, outOfStock);
      const { data } = await svc
        .from("users").select("cached_points").eq("id", studentId).single();
      expect(data?.cached_points).toBe(INIT_POINTS); // unchanged
      await svc.from("reward").delete().eq("id", outOfStock);
    });

    test("out of stock: NO redemption row created", async () => {
      const outOfStock = await seedReward(svc, { cost_points: COST, stock: 0 });
      await callRedeem(svc, studentId, outOfStock);
      const { count } = await svc
        .from("redemption")
        .select("id", { count: "exact", head: true })
        .eq("user_id", studentId);
      expect(count).toBe(0);
      await svc.from("reward").delete().eq("id", outOfStock);
    });

    test("inactive reward (is_active=false) → RPC error", async () => {
      const inactive = await seedReward(svc, { cost_points: COST, stock: 5, is_active: false });
      const { error } = await callRedeem(svc, studentId, inactive);
      expect(error).not.toBeNull();
      await svc.from("reward").delete().eq("id", inactive);
    });

    test("inactive reward: NO points deducted, NO redemption row", async () => {
      const inactive = await seedReward(svc, { cost_points: COST, stock: 5, is_active: false });
      await callRedeem(svc, studentId, inactive);

      const [{ data: user }, { count }] = await Promise.all([
        svc.from("users").select("cached_points").eq("id", studentId).single(),
        svc.from("redemption").select("id", { count: "exact", head: true }).eq("user_id", studentId),
      ]);
      expect(user?.cached_points).toBe(INIT_POINTS);
      expect(count).toBe(0);
      await svc.from("reward").delete().eq("id", inactive);
    });
  });

  // ════════════════════════════════════════════════════════════
  // 8. Cross-table atomicity
  // ════════════════════════════════════════════════════════════

  describe("Cross-table atomicity", () => {
    test("success: all 4 tables updated consistently in one RPC call", async () => {
      const { data: rpc } = await callRedeem(svc, studentId, rewardId);

      const [
        { data: user },
        { data: reward },
        { count: txCount },
        { count: redCount },
      ] = await Promise.all([
        svc.from("users").select("cached_points").eq("id", studentId).single(),
        svc.from("reward").select("stock").eq("id", rewardId).single(),
        svc.from("points_transaction").select("id", { count: "exact", head: true }).eq("user_id", studentId),
        svc.from("redemption").select("id", { count: "exact", head: true }).eq("id", rpc.redemption_id),
      ]);

      expect(user?.cached_points).toBe(INIT_POINTS - COST);
      expect(reward?.stock).toBe(9);          // started at 10
      expect(txCount).toBe(1);
      expect(redCount).toBe(1);
    });

    test("failure (insufficient pts): all 4 tables remain unchanged", async () => {
      await svc.from("users").update({ cached_points: 0 }).eq("id", studentId);

      const [stockBefore] = await Promise.all([
        svc.from("reward").select("stock").eq("id", rewardId).single(),
      ]);

      await callRedeem(svc, studentId, rewardId);

      const [
        { data: user },
        { data: reward },
        { count: txCount },
        { count: redCount },
      ] = await Promise.all([
        svc.from("users").select("cached_points").eq("id", studentId).single(),
        svc.from("reward").select("stock").eq("id", rewardId).single(),
        svc.from("points_transaction").select("id", { count: "exact", head: true }).eq("user_id", studentId),
        svc.from("redemption").select("id", { count: "exact", head: true }).eq("user_id", studentId),
      ]);

      expect(user?.cached_points).toBe(0);
      expect(reward?.stock).toBe(stockBefore.data?.stock);
      expect(txCount).toBe(0);
      expect(redCount).toBe(0);
    });
  });
});
