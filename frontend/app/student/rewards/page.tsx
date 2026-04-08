"use client";

/**
 * Student Rewards Marketplace
 *
 * Shows ONLY rewards that exist in the DB (created by admin) with is_active = true.
 * Students can redeem if: enough points AND stock > 0 AND no PENDING request for same reward.
 * Redeem button is disabled during in-flight requests (double-click prevention).
 */

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  useRewards,
  useCurrentUser,
  useRedeemReward,
  useMyRedemptions,
} from "@/hooks/useSupabase";
import type { Reward } from "@/types/api";

// ─── Helpers ─────────────────────────────────────────────────────

function getStockBadge(stock: number): { label: string; color: string } {
  if (stock === 0)  return { label: "Out of Stock", color: "text-slate-500 border-slate-600/30" };
  if (stock <= 3)   return { label: "Low Stock",    color: "text-rose-400 border-rose-400/30" };
  if (stock <= 10)  return { label: "Limited",      color: "text-orange-400 border-orange-400/30" };
  return              { label: "Available",         color: "text-primary border-primary/20" };
}

// ─── Toast ───────────────────────────────────────────────────────

function Toast({
  message,
  type,
  onClose,
}: {
  message: string;
  type: "success" | "error";
  onClose: () => void;
}) {
  useEffect(() => {
    const t = setTimeout(onClose, 4500);
    return () => clearTimeout(t);
  }, [onClose]);

  return (
    <div
      className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-4 rounded-2xl border shadow-2xl
        max-w-sm animate-in slide-in-from-bottom-4 duration-300
        ${type === "success"
          ? "bg-[#070f00] border-primary/30 text-primary"
          : "bg-[#120000] border-rose-500/30 text-rose-400"
        }`}
    >
      <span className="material-symbols-outlined text-xl flex-shrink-0">
        {type === "success" ? "check_circle" : "error"}
      </span>
      <p className="text-sm font-medium flex-1">{message}</p>
      <button onClick={onClose} className="opacity-50 hover:opacity-100 transition-opacity flex-shrink-0">
        <span className="material-symbols-outlined text-sm">close</span>
      </button>
    </div>
  );
}

// ─── Reward Card ──────────────────────────────────────────────────

function RewardCard({
  reward,
  userPoints,
  hasPendingRequest,
  isRedeeming,
  onRedeem,
}: {
  reward: Reward;
  userPoints: number;
  hasPendingRequest: boolean;
  isRedeeming: boolean;
  onRedeem: (id: string) => void;
}) {
  const canAfford = userPoints >= reward.cost_points;
  const inStock   = reward.stock > 0;
  const { label: stockLabel, color: stockColor } = getStockBadge(reward.stock);

  // Determine button state
  let btnLabel  = "Redeem";
  let btnTitle  = "";
  let btnStyle  = "bg-primary text-black hover:brightness-110 shadow-[0_0_15px_rgba(204,255,0,0.1)]";
  let disabled  = false;

  if (isRedeeming) {
    btnLabel = "…"; disabled = true;
    btnStyle = "bg-primary/40 text-black cursor-wait";
  } else if (!inStock) {
    btnLabel = "Out of Stock"; btnTitle = "No stock available"; disabled = true;
    btnStyle = "bg-[#1a1a1a] text-slate-600 border border-[#222222] cursor-not-allowed";
  } else if (hasPendingRequest) {
    btnLabel = "Requested"; btnTitle = "Awaiting admin approval"; disabled = true;
    btnStyle = "bg-amber-500/10 text-amber-400 border border-amber-500/20 cursor-default";
  } else if (!canAfford) {
    btnLabel = "Insufficient"; disabled = true;
    btnTitle = `Need ${(reward.cost_points - userPoints).toLocaleString()} more points`;
    btnStyle = "bg-[#1a1a1a] text-slate-500 border border-[#222222] cursor-not-allowed";
  }

  return (
    <div className="bg-[#121212] border border-[#222222] rounded-3xl p-8 flex flex-col gap-6 hover:border-primary/60 hover:shadow-[0_0_24px_rgba(204,255,0,0.07)] transition-all group">
      {/* Icon + Stock */}
      <div className="flex items-start justify-between">
        <div className="size-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center group-hover:scale-110 transition-transform">
          <span className="material-symbols-outlined text-primary text-3xl">
            {reward.icon ?? "redeem"}
          </span>
        </div>
        <span className={`text-[10px] font-label font-bold uppercase tracking-widest px-3 py-1 rounded-full border ${stockColor}`}>
          {stockLabel}
        </span>
      </div>

      {/* Category + Name + Description */}
      <div className="flex-1">
        {reward.category && (
          <p className="font-label text-[10px] uppercase tracking-widest text-slate-600 mb-1">
            {reward.category}
          </p>
        )}
        <h3 className="font-headline font-black text-xl leading-tight mb-1">{reward.name}</h3>
        {reward.description && (
          <p className="text-sm text-slate-500 line-clamp-2">{reward.description}</p>
        )}
      </div>

      {/* Cost + CTA */}
      <div className="flex items-center justify-between pt-4 border-t border-[#222222]">
        <div>
          <p className="font-label text-[10px] uppercase tracking-widest text-slate-600">Cost</p>
          <p className={`font-headline font-black text-2xl ${canAfford && inStock ? "text-primary" : "text-slate-500"}`}>
            {reward.cost_points.toLocaleString()}
            <span className="text-sm font-label ml-1">pts</span>
          </p>
        </div>

        {/* Button with tooltip */}
        <div className="relative group/btn">
          <button
            id={`redeem-${reward.id}`}
            onClick={() => !disabled && onRedeem(reward.id)}
            disabled={disabled}
            className={`flex items-center gap-2 px-5 py-3 rounded-xl font-bold text-sm uppercase tracking-tight transition-all ${btnStyle}`}
          >
            {isRedeeming && (
              <span className="w-3 h-3 border-2 border-black border-t-transparent rounded-full animate-spin flex-shrink-0" />
            )}
            {!isRedeeming && hasPendingRequest && (
              <span className="material-symbols-outlined text-[16px]">pending</span>
            )}
            {btnLabel}
          </button>
          {btnTitle && (
            <div className="absolute bottom-full right-0 mb-2 hidden group-hover/btn:block z-10 pointer-events-none">
              <div className="bg-[#1c1c1c] border border-[#333] text-slate-300 text-xs px-3 py-2 rounded-xl whitespace-nowrap shadow-xl">
                {btnTitle}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────

export default function RewardsPage() {
  const { data: rewards = [], isLoading: rewardsLoading } = useRewards();
  const { data: currentUser } = useCurrentUser();
  const { data: myRedemptions = [] } = useMyRedemptions();
  const redeemMutation = useRedeemReward();

  const [activeCategory, setActiveCategory] = useState("All");
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const userPoints = currentUser?.cached_points ?? 0;

  // Derive category list from live DB data
  const categories = [
    "All",
    ...Array.from(
      new Set(rewards.map((r) => r.category).filter(Boolean) as string[])
    ),
  ];

  const filtered = activeCategory === "All"
    ? rewards
    : rewards.filter((r) => r.category === activeCategory);

  // Set of reward IDs with a current PENDING redemption (duplicate guard)
  const pendingRewardIds = new Set(
    myRedemptions
      .filter((r) => r.status === "PENDING")
      .map((r) => r.reward_id)
  );

  const handleRedeem = async (rewardId: string) => {
    setRedeemingId(rewardId);
    try {
      await redeemMutation.mutateAsync(rewardId);
      setToast({
        type: "success",
        message: "✅ Redemption request sent! Admin will review and approve it shortly.",
      });
    } catch (err) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Redemption failed. Please try again.",
      });
    } finally {
      setRedeemingId(null);
    }
  };

  // Summary counts for the ticker
  const totalActive   = rewards.length;
  const totalRedeemable = rewards.filter((r) => r.stock > 0 && userPoints >= r.cost_points).length;

  return (
    <div className="min-h-screen bg-[#080808] text-[#f5f6f8] font-body">
      <main className="p-6 lg:p-12 pb-28 lg:pb-12 min-w-0">

        {/* ── HEADER ── */}
        <header className="flex flex-col xl:flex-row xl:items-end justify-between gap-6 mb-12">
          <div>
            <span className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-3 block">
              Redemption Center
            </span>
            <h1 className="font-headline text-5xl lg:text-6xl font-black tracking-tighter leading-none mb-3">
              REWARDS <span className="italic text-primary">MARKETPLACE.</span>
            </h1>
            <p className="text-[#94a3b8] text-lg">
              Redeem your hard-earned points for exclusive rewards.
            </p>
          </div>

          {/* Live Point Balance */}
          <div className="flex items-center gap-4 bg-primary/10 border border-primary/20 rounded-2xl px-7 py-5 min-w-[260px]">
            <div className="size-14 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
              <span className="material-symbols-outlined text-primary text-3xl">database</span>
            </div>
            <div>
              <p className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8]">Points Balance</p>
              <p className="font-headline text-3xl font-black text-primary">
                {userPoints.toLocaleString()}
              </p>
              <p className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8]">Spendable · XP unaffected</p>
            </div>
          </div>
        </header>

        {/* ── CATEGORY FILTER ── */}
        {categories.length > 1 && (
          <div className="flex gap-3 overflow-x-auto hide-scrollbar mb-8 pb-2">
            {categories.map((cat) => (
              <button
                key={cat}
                id={`cat-${cat.toLowerCase()}`}
                onClick={() => setActiveCategory(cat)}
                className={`px-5 py-2.5 rounded-full font-label font-bold text-xs uppercase tracking-widest whitespace-nowrap transition-all ${
                  activeCategory === cat
                    ? "bg-primary text-black shadow-[0_0_15px_rgba(204,255,0,0.2)]"
                    : "bg-[#121212] border border-[#222222] text-[#94a3b8] hover:text-white hover:border-[#444]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {/* ── ACTIVITY TICKER ── */}
        {!rewardsLoading && rewards.length > 0 && (
          <div className="flex items-center gap-8 overflow-x-auto hide-scrollbar mb-10 py-3 border-y border-[#1a1a1a]/80 text-sm font-label">
            <div className="flex items-center gap-2 whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              <span className="text-[#94a3b8]">
                <strong className="text-white">{totalActive}</strong> active rewards
              </span>
            </div>
            <div className="flex items-center gap-2 whitespace-nowrap pl-6 border-l border-[#222]">
              <span className="material-symbols-outlined text-primary text-sm">redeem</span>
              <span className="text-primary font-bold">{totalRedeemable} redeemable with your points</span>
            </div>
            {myRedemptions.filter((r) => r.status === "PENDING").length > 0 && (
              <div className="flex items-center gap-2 whitespace-nowrap pl-6 border-l border-[#222]">
                <span className="material-symbols-outlined text-amber-400 text-sm">pending</span>
                <span className="text-amber-400">
                  {myRedemptions.filter((r) => r.status === "PENDING").length} pending approval
                </span>
              </div>
            )}
          </div>
        )}

        {/* ── REWARDS GRID ── */}
        {rewardsLoading ? (
          <div className="flex flex-col items-center justify-center py-32 gap-4">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-slate-600 text-sm font-label">Loading rewards…</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-28 text-center">
            <div className="w-20 h-20 rounded-3xl bg-[#141414] border border-[#222] flex items-center justify-center mb-6">
              <span className="material-symbols-outlined text-4xl text-slate-700">redeem</span>
            </div>
            <h3 className="font-headline text-xl font-bold text-slate-400 mb-2">
              {activeCategory !== "All" ? `No "${activeCategory}" rewards available` : "No rewards available yet"}
            </h3>
            <p className="text-slate-600 text-sm max-w-xs">
              {activeCategory !== "All"
                ? "Try a different category or check back soon."
                : "The admin hasn't added any rewards yet. Complete tasks to earn points while you wait!"}
            </p>
            {activeCategory !== "All" && (
              <button
                onClick={() => setActiveCategory("All")}
                className="mt-4 text-primary text-sm font-bold hover:brightness-110 transition-all"
              >
                View all rewards →
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((reward) => (
              <RewardCard
                key={reward.id}
                reward={reward}
                userPoints={userPoints}
                hasPendingRequest={pendingRewardIds.has(reward.id)}
                isRedeeming={redeemingId === reward.id}
                onRedeem={handleRedeem}
              />
            ))}
          </div>
        )}

        {/* ── EARN MORE BANNER ── */}
        {!rewardsLoading && (
          <div className="mt-16 bg-primary/5 border border-primary/20 rounded-3xl p-10 flex flex-col md:flex-row items-center justify-between gap-6">
            <div>
              <h3 className="font-headline text-2xl font-black mb-2">Need more points?</h3>
              <p className="text-[#94a3b8]">
                Complete active tasks to earn both points and XP.
                Points are spent here; XP builds your rank and never decreases.
              </p>
            </div>
            <Link
              href="/student/tasks"
              className="bg-primary text-black font-bold px-8 py-4 rounded-full hover:brightness-110 transition-all whitespace-nowrap shadow-[0_0_20px_rgba(204,255,0,0.2)] flex items-center gap-2"
            >
              Browse Tasks
              <span className="material-symbols-outlined">arrow_forward</span>
            </Link>
          </div>
        )}
      </main>

      {/* ── TOAST ── */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}
