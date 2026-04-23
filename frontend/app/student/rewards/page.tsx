"use client";

/**
 * Student Rewards Marketplace — Dual-Mode with Expiry
 *
 * COUPON rewards:
 *   - Instant code delivery shown in a modal immediately on redeem
 *   - Expiry date shown prominently ("Use before DD Mon YYYY")
 *   - My Orders shows "Expired" badge if coupon_expires_at is in the past
 *
 * MANUAL rewards:
 *   - Creates a PENDING request; admin reviews and ships/fulfils.
 *   - My Orders shows Pending / Fulfilled / Cancelled status
 */

import { useState, useCallback } from "react";
import Link from "next/link";
import {
  useRewards,
  useCurrentUser,
  useRedeemReward,
  useMyRedemptions,
} from "@/hooks/useSupabase";
import type { Reward, Redemption } from "@/types/api";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";

// ─── Helpers ─────────────────────────────────────────────────────

const TODAY = new Date().toISOString().slice(0, 10);

function isCouponExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return false;
  return expiresAt < TODAY;
}

function formatDate(d: string | null | undefined): string {
  if (!d) return "—";
  return new Date(d + "T00:00:00").toLocaleDateString("en-IN", {
    day: "numeric", month: "short", year: "numeric",
  });
}

/** Days remaining until expiry. Returns null if no expiry. */
function daysUntil(expiresAt: string | null): number | null {
  if (!expiresAt) return null;
  const diff = new Date(expiresAt + "T23:59:59").getTime() - Date.now();
  return Math.ceil(diff / 86_400_000);
}

function stockBadge(stock: number): { label: string; color: string } {
  if (stock === 0)  return { label: "Out of Stock", color: "text-slate-500 border-slate-600/30" };
  if (stock <= 3)   return { label: "Low Stock",    color: "text-rose-400 border-rose-400/30" };
  if (stock <= 10)  return { label: "Limited",      color: "text-orange-400 border-orange-400/30" };
  return              { label: "Available",          color: "text-primary border-primary/20" };
}

function fulfillBadge(reward: Reward): { label: string; icon: string; color: string } {
  if (reward.fulfillment_type === "COUPON")
    return { label: "Instant Code", icon: "flash_on", color: "text-primary border-primary/30 bg-primary/10" };
  return { label: "Admin Ships", icon: "local_shipping", color: "text-sky-400 border-sky-400/30 bg-sky-400/10" };
}

/** Compute the effective display status for a redemption, including EXPIRED. */
function effectiveStatus(r: Redemption): "PENDING" | "FULFILLED" | "CANCELLED" | "EXPIRED" {
  if (r.status === "FULFILLED" && r.coupon_code && isCouponExpired(r.coupon_expires_at))
    return "EXPIRED";
  return r.status;
}

function statusBadge(status: ReturnType<typeof effectiveStatus>): { label: string; icon: string; cls: string } {
  if (status === "FULFILLED") return { label: "Fulfilled",     icon: "check_circle",  cls: "text-emerald-400 bg-emerald-400/10 border-emerald-400/20" };
  if (status === "CANCELLED") return { label: "Cancelled",     icon: "cancel",        cls: "text-rose-400 bg-rose-400/10 border-rose-400/20" };
  if (status === "EXPIRED")   return { label: "Code Expired",  icon: "event_busy",    cls: "text-slate-400 bg-slate-400/10 border-slate-400/20" };
  return                             { label: "Pending",       icon: "pending",       cls: "text-amber-400 bg-amber-400/10 border-amber-400/20" };
}

// ─── Toast ───────────────────────────────────────────────────────

function Toast({ message, type, onClose }: { message: string; type: "success" | "error"; onClose: () => void }) {
  return (
    <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-4 rounded-2xl border shadow-2xl max-w-sm animate-in slide-in-from-bottom-4 duration-300
      ${type === "success" ? "bg-[#070f00] border-primary/30 text-primary" : "bg-[#120000] border-rose-500/30 text-rose-400"}`}>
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

// ─── Expiry Urgency Bar ───────────────────────────────────────────

function ExpiryBar({ expiresAt }: { expiresAt: string | null }) {
  if (!expiresAt) return null;
  const days = daysUntil(expiresAt);
  if (days === null) return null;

  if (days < 0) {
    return (
      <div className="flex items-center gap-1.5 text-xs text-slate-500 bg-slate-500/10 border border-slate-500/20 rounded-lg px-3 py-2">
        <span className="material-symbols-outlined text-[14px]">event_busy</span>
        Code expired on {formatDate(expiresAt)}
      </div>
    );
  }
  if (days === 0) {
    return (
      <div className="flex items-center gap-1.5 text-xs text-rose-400 bg-rose-400/10 border border-rose-400/20 rounded-lg px-3 py-2 animate-pulse">
        <span className="material-symbols-outlined text-[14px]">warning</span>
        Expires TODAY!
      </div>
    );
  }
  if (days <= 3) {
    return (
      <div className="flex items-center gap-1.5 text-xs text-orange-400 bg-orange-400/10 border border-orange-400/20 rounded-lg px-3 py-2">
        <span className="material-symbols-outlined text-[14px]">warning_amber</span>
        Expires in {days} day{days !== 1 ? "s" : ""} — {formatDate(expiresAt)}
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1.5 text-xs text-primary bg-primary/10 border border-primary/20 rounded-lg px-3 py-2">
      <span className="material-symbols-outlined text-[14px]">schedule</span>
      Valid until {formatDate(expiresAt)}
    </div>
  );
}

// ─── Coupon Delivery Modal ────────────────────────────────────────

function CouponDeliveryModal({
  rewardName,
  code,
  expiresAt,
  onClose,
}: {
  rewardName: string;
  code: string;
  expiresAt: string | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const days = daysUntil(expiresAt);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* ignore */ }
  };

  // Determine urgency color for expiry
  const expiryColor = days === null ? "" : days <= 0 ? "text-slate-400" : days <= 3 ? "text-orange-400" : days <= 7 ? "text-amber-400" : "text-emerald-400";
  const expiryBg    = days === null ? "" : days <= 0 ? "bg-slate-500/10 border-slate-500/20" : days <= 3 ? "bg-orange-400/10 border-orange-400/20" : days <= 7 ? "bg-amber-400/10 border-amber-400/20" : "bg-emerald-400/5 border-emerald-400/15";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-md bg-[#0d0d0d] border border-primary/30 rounded-3xl shadow-[0_0_60px_rgba(204,255,0,0.15)] overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-primary/10 px-8 py-7 border-b border-primary/20 text-center">
          <div className="w-16 h-16 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center mx-auto mb-4">
            <span className="material-symbols-outlined text-primary text-3xl">confirmation_number</span>
          </div>
          <h3 className="font-headline text-2xl font-black text-white mb-1">Your Coupon Code! 🎉</h3>
          <p className="text-slate-400 text-sm">For <span className="text-white font-semibold">{rewardName}</span></p>
        </div>

        <div className="px-8 py-8 space-y-5">
          {/* Code display */}
          <div>
            <p className="text-slate-500 text-xs font-label uppercase tracking-widest mb-3 text-center">Coupon Code</p>
            <div
              className="flex items-center gap-3 bg-[#111] border-2 border-primary/40 rounded-2xl px-6 py-5 cursor-pointer hover:border-primary/70 transition-all group"
              onClick={handleCopy}
            >
              <span className="font-mono text-2xl font-black text-primary tracking-widest flex-1 text-center select-all">
                {code}
              </span>
              <button
                id="copy-coupon-btn"
                onClick={(e) => { e.stopPropagation(); handleCopy(); }}
                className="flex-shrink-0 w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary hover:bg-primary/20 transition-all"
                title="Copy code"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {copied ? "check" : "content_copy"}
                </span>
              </button>
            </div>
            <p className="text-slate-600 text-xs text-center mt-2">Click anywhere on the code to copy</p>
          </div>

          {/* Expiry — the big important part */}
          {expiresAt && (
            <div className={`rounded-2xl border px-5 py-4 ${expiryBg}`}>
              <div className="flex items-center gap-3">
                <span className={`material-symbols-outlined text-2xl ${expiryColor}`}>
                  {days !== null && days <= 0 ? "event_busy" : days !== null && days <= 3 ? "warning_amber" : "schedule"}
                </span>
                <div>
                  <p className={`font-bold text-base ${expiryColor}`}>
                    {days !== null && days <= 0
                      ? "This code has already expired"
                      : days === 0
                      ? "Expires TODAY — use it now!"
                      : days !== null && days <= 3
                      ? `Expires in ${days} day${days !== 1 ? "s" : ""} — act fast!`
                      : `Valid until ${formatDate(expiresAt)}`}
                  </p>
                  <p className={`text-sm mt-0.5 ${expiryColor} opacity-70`}>
                    Expiry date: {formatDate(expiresAt)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {!expiresAt && (
            <div className="flex items-center gap-2 text-slate-500 text-xs">
              <span className="material-symbols-outlined text-[14px]">all_inclusive</span>
              No expiry date set for this code.
            </div>
          )}

          {/* Safety warning */}
          <div className="p-4 bg-amber-500/5 border border-amber-500/15 rounded-2xl text-amber-400/80 text-xs text-center">
            ⚠️ This code is unique to you. It's always visible in <strong>My Orders</strong> — but use it before it expires!
          </div>

          <button
            id="close-coupon-modal-btn"
            onClick={onClose}
            className="w-full bg-primary text-black font-bold py-3.5 rounded-xl hover:brightness-110 transition-all shadow-[0_0_20px_rgba(204,255,0,0.2)]"
          >
            Done — I've Saved My Code
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Manual Pending Modal ─────────────────────────────────────────

function ManualPendingModal({ rewardName, pointsSpent, onClose }: {
  rewardName: string; pointsSpent: number; onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-sm bg-[#0d0d0d] border border-sky-400/30 rounded-3xl shadow-2xl p-8 text-center animate-in zoom-in-95 duration-200">
        <div className="w-16 h-16 rounded-full bg-sky-400/10 border border-sky-400/20 flex items-center justify-center mx-auto mb-4">
          <span className="material-symbols-outlined text-sky-400 text-3xl">local_shipping</span>
        </div>
        <h3 className="font-headline text-xl font-black text-white mb-2">Request Submitted!</h3>
        <p className="text-slate-400 text-sm mb-4">
          Your request for <span className="text-white font-semibold">"{rewardName}"</span> is pending admin review.
          You'll be notified once approved with delivery details.
        </p>
        <p className="text-primary text-sm font-bold mb-6">{pointsSpent.toLocaleString()} pts deducted</p>
        <button id="close-pending-modal-btn" onClick={onClose}
          className="w-full bg-sky-400/10 border border-sky-400/20 text-sky-400 font-bold py-3 rounded-xl hover:bg-sky-400/20 transition-all">
          Close
        </button>
      </div>
    </div>
  );
}

// ─── Reward Card ──────────────────────────────────────────────────

function RewardCard({ reward, userPoints, hasPendingRequest, isRedeeming, onRedeem }: {
  reward: Reward; userPoints: number; hasPendingRequest: boolean;
  isRedeeming: boolean; onRedeem: (id: string) => void;
}) {
  const canAfford = userPoints >= reward.cost_points;
  const inStock   = reward.stock > 0;
  const { label: stockLabel, color: stockColor } = stockBadge(reward.stock);
  const fb = fulfillBadge(reward);

  let btnLabel  = "Redeem";
  let btnTitle  = "";
  let btnStyle  = "bg-primary text-black hover:brightness-110 shadow-[0_0_15px_rgba(204,255,0,0.1)]";
  let disabled  = false;

  if (isRedeeming) {
    btnLabel = "…"; disabled = true;
    btnStyle = "bg-primary/40 text-black cursor-wait";
  } else if (!inStock) {
    btnLabel = "Out of Stock"; btnTitle = "No codes available"; disabled = true;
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
    <div className="bg-[#121212] border border-[#222222] rounded-3xl p-8 flex flex-col gap-5 hover:border-primary/60 hover:shadow-[0_0_24px_rgba(204,255,0,0.07)] transition-all group">
      {/* Icon + Stock */}
      <div className="flex items-start justify-between">
        <div className="size-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center group-hover:scale-110 transition-transform">
          <span className="material-symbols-outlined text-primary text-3xl">{reward.icon ?? "redeem"}</span>
        </div>
        <span className={`text-[10px] font-label font-bold uppercase tracking-widest px-3 py-1 rounded-full border ${stockColor}`}>
          {stockLabel}
        </span>
      </div>

      {/* Fulfillment badge */}
      <span className={`flex items-center gap-1.5 text-[10px] font-label font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border w-fit ${fb.color}`}>
        <span className="material-symbols-outlined text-[12px]">{fb.icon}</span>
        {fb.label}
      </span>

      {/* Name + Description */}
      <div className="flex-1">
        {reward.category && (
          <p className="font-label text-[10px] uppercase tracking-widest text-slate-600 mb-1">{reward.category}</p>
        )}
        <h3 className="font-headline font-black text-xl leading-tight mb-1">{reward.name}</h3>
        {reward.description && <p className="text-sm text-slate-500 line-clamp-2">{reward.description}</p>}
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

        <div className="relative group/btn">
          <button
            id={`redeem-${reward.id}`}
            onClick={() => !disabled && onRedeem(reward.id)}
            disabled={disabled}
            className={`flex items-center gap-2 px-5 py-3 rounded-xl font-bold text-sm uppercase tracking-tight transition-all ${btnStyle}`}
          >
            {isRedeeming && <span className="w-3 h-3 border-2 border-black border-t-transparent rounded-full animate-spin flex-shrink-0" />}
            {!isRedeeming && hasPendingRequest && <span className="material-symbols-outlined text-[16px]">pending</span>}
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

// ─── My Orders Section ────────────────────────────────────────────

function MyOrdersSection({ redemptions, rewards }: { redemptions: Redemption[]; rewards: Reward[] }) {
  const rewardMap = new Map(rewards.map((r) => [r.id, r]));

  if (redemptions.length === 0) {
    return (
      <div className="text-center py-16">
        <span className="material-symbols-outlined text-4xl text-slate-700 mb-3 block">receipt_long</span>
        <p className="text-slate-500 text-sm">No redemptions yet. Redeem a reward above!</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {redemptions.map((r) => {
        const reward    = rewardMap.get(r.reward_id);
        const eff       = effectiveStatus(r);
        const { label, icon, cls } = statusBadge(eff);
        const couponExpired = eff === "EXPIRED";

        return (
          <div key={r.id} className={`flex flex-col sm:flex-row sm:items-start gap-4 bg-[#121212] border rounded-2xl p-5 ${couponExpired ? "border-[#1e1e1e] opacity-70" : "border-[#222]"}`}>
            {/* Icon */}
            <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
              <span className="material-symbols-outlined text-primary text-xl">{reward?.icon ?? "redeem"}</span>
            </div>

            {/* Info */}
            <div className="flex-1 min-w-0 space-y-2">
              <div>
                <p className="font-bold text-white text-sm">{reward?.name ?? "Unknown Reward"}</p>
                <p className="text-slate-500 text-xs mt-0.5">
                  {r.points_spent > 0 ? `${r.points_spent.toLocaleString()} pts` : "Free (won)"}
                  {" · "}{new Date(r.redeemed_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                </p>
              </div>

              {/* Coupon code with expiry bar */}
              {r.coupon_code && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary text-sm">confirmation_number</span>
                    <span className={`font-mono font-bold text-sm ${couponExpired ? "text-slate-500 line-through" : "text-primary"}`}>
                      {r.coupon_code}
                    </span>
                    {!couponExpired && (
                      <button
                        onClick={() => navigator.clipboard.writeText(r.coupon_code!)}
                        className="text-slate-500 hover:text-primary transition-colors"
                        title="Copy code"
                      >
                        <span className="material-symbols-outlined text-[14px]">content_copy</span>
                      </button>
                    )}
                  </div>
                  <ExpiryBar expiresAt={r.coupon_expires_at} />
                </div>
              )}

              {/* Expected delivery (manual approved) */}
              {r.expected_delivery && r.status === "FULFILLED" && !r.coupon_code && (
                <p className="text-sky-400 text-xs flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">local_shipping</span>
                  Expected delivery: {formatDate(r.expected_delivery)}
                  {r.admin_notes && <span className="text-slate-500"> · {r.admin_notes}</span>}
                </p>
              )}

              {/* Rejection reason */}
              {r.rejection_reason && (
                <p className="text-rose-400 text-xs flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">info</span>
                  Rejected: {r.rejection_reason}
                </p>
              )}
            </div>

            {/* Status badge */}
            <span className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full border whitespace-nowrap self-start ${cls}`}>
              <span className="material-symbols-outlined text-[14px]">{icon}</span>
              {label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────

export default function RewardsPage() {
  const { data: rewards = [], isLoading: rewardsLoading } = useRewards();
  const { data: currentUser } = useCurrentUser();
  const { data: myRedemptions = [] } = useMyRedemptions();
  const redeemMutation = useRedeemReward();
  const qc = useQueryClient();

  const [activeCategory, setActiveCategory] = useState("All");
  const [activeTab, setActiveTab]   = useState<"marketplace" | "orders">("marketplace");
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [toast, setToast]           = useState<{ message: string; type: "success" | "error" } | null>(null);
  const [couponModal, setCouponModal] = useState<{ rewardName: string; code: string; expiresAt: string | null } | null>(null);
  const [manualModal, setManualModal] = useState<{ rewardName: string; pointsSpent: number } | null>(null);

  const userPoints = currentUser?.cached_points ?? 0;

  const categories = [
    "All",
    ...Array.from(new Set(rewards.map((r) => r.category).filter(Boolean) as string[])),
  ];

  const filtered = activeCategory === "All"
    ? rewards
    : rewards.filter((r) => r.category === activeCategory);

  const pendingRewardIds = new Set(
    myRedemptions.filter((r) => r.status === "PENDING").map((r) => r.reward_id)
  );

  const handleRedeem = useCallback(async (rewardId: string) => {
    const reward = rewards.find((r) => r.id === rewardId);
    if (!reward) return;

    setRedeemingId(rewardId);
    try {
      const result = await redeemMutation.mutateAsync(rewardId);

      if (currentUser?.id) {
        qc.invalidateQueries({ queryKey: queryKeys.currentUser(currentUser.id) });
        qc.invalidateQueries({ queryKey: queryKeys.userStats(currentUser.id) });
      }
      qc.invalidateQueries({ queryKey: queryKeys.myRedemptions });

      if (result.fulfillment_type === "COUPON" && result.coupon_code) {
        setCouponModal({
          rewardName: reward.name,
          code:       result.coupon_code,
          expiresAt:  result.coupon_expires_at ?? null,
        });
      } else {
        setManualModal({ rewardName: reward.name, pointsSpent: result.points_spent });
      }
    } catch (err) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Redemption failed. Please try again.",
      });
    } finally {
      setRedeemingId(null);
    }
  }, [rewards, redeemMutation, currentUser?.id, qc]);

  const totalActive     = rewards.length;
  const totalRedeemable = rewards.filter((r) => r.stock > 0 && userPoints >= r.cost_points).length;
  const pendingCount    = myRedemptions.filter((r) => r.status === "PENDING").length;
  const expiringCount   = myRedemptions.filter((r) => {
    if (!r.coupon_expires_at || r.status !== "FULFILLED") return false;
    const d = daysUntil(r.coupon_expires_at);
    return d !== null && d >= 0 && d <= 7;
  }).length;

  return (
    <div className="min-h-screen bg-[#080808] text-[#f5f6f8] font-body">
      <main className="p-6 lg:p-12 pb-28 lg:pb-12 min-w-0">

        {/* ── HEADER ── */}
        <header className="flex flex-col xl:flex-row xl:items-end justify-between gap-6 mb-12">
          <div>
            <span className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-3 block">Redemption Center</span>
            <h1 className="font-headline text-5xl lg:text-6xl font-black tracking-tighter leading-none mb-3">
              REWARDS <span className="italic text-primary">MARKETPLACE.</span>
            </h1>
            <p className="text-[#94a3b8] text-lg">Redeem your hard-earned points for exclusive rewards.</p>
          </div>
          {/* Point Balance */}
          <div className="flex items-center gap-4 bg-primary/10 border border-primary/20 rounded-2xl px-7 py-5 min-w-[260px]">
            <div className="size-14 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
              <span className="material-symbols-outlined text-primary text-3xl">database</span>
            </div>
            <div>
              <p className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8]">Points Balance</p>
              <p className="font-headline text-3xl font-black text-primary">{userPoints.toLocaleString()}</p>
              <p className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8]">Spendable · XP unaffected</p>
            </div>
          </div>
        </header>

        {/* ── EXPIRY ALERT BANNER ── */}
        {expiringCount > 0 && (
          <div className="flex items-center gap-3 px-5 py-4 bg-orange-400/10 border border-orange-400/20 rounded-2xl mb-8 cursor-pointer hover:bg-orange-400/15 transition-all"
            onClick={() => setActiveTab("orders")}>
            <span className="material-symbols-outlined text-orange-400 text-xl">warning_amber</span>
            <p className="text-orange-400 text-sm font-medium">
              <strong>{expiringCount} coupon{expiringCount !== 1 ? "s" : ""}</strong> in your orders expire within 7 days — use them now!
            </p>
            <span className="material-symbols-outlined text-orange-400 text-base ml-auto">arrow_forward</span>
          </div>
        )}

        {/* ── TABS ── */}
        <div className="flex items-center gap-1 bg-[#141414] border border-[#222222] rounded-xl p-1 mb-8 w-fit">
          {([
            ["marketplace", "store",        "Marketplace"],
            ["orders",      "receipt_long", `My Orders${myRedemptions.length > 0 ? ` (${myRedemptions.length})` : ""}`],
          ] as const).map(([tab, icon, label]) => (
            <button key={tab} id={`tab-${tab}`} onClick={() => setActiveTab(tab as "marketplace" | "orders")}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg font-label font-bold text-xs uppercase tracking-widest transition-all ${
                activeTab === tab ? "bg-primary text-black shadow-sm" : "text-slate-500 hover:text-white"
              }`}>
              <span className="material-symbols-outlined text-[16px]">{icon}</span>
              {label}
            </button>
          ))}
        </div>

        {/* ─────── MARKETPLACE ─────── */}
        {activeTab === "marketplace" && (
          <>
            {/* Category filter */}
            {categories.length > 1 && (
              <div className="flex gap-3 overflow-x-auto hide-scrollbar mb-8 pb-2">
                {categories.map((cat) => (
                  <button key={cat} id={`cat-${cat.toLowerCase()}`} onClick={() => setActiveCategory(cat)}
                    className={`px-5 py-2.5 rounded-full font-label font-bold text-xs uppercase tracking-widest whitespace-nowrap transition-all ${
                      activeCategory === cat
                        ? "bg-primary text-black shadow-[0_0_15px_rgba(204,255,0,0.2)]"
                        : "bg-[#121212] border border-[#222222] text-[#94a3b8] hover:text-white hover:border-[#444]"
                    }`}>
                    {cat}
                  </button>
                ))}
              </div>
            )}

            {/* Activity ticker */}
            {!rewardsLoading && rewards.length > 0 && (
              <div className="flex items-center gap-8 overflow-x-auto hide-scrollbar mb-10 py-3 border-y border-[#1a1a1a]/80 text-sm font-label">
                <div className="flex items-center gap-2 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                  <span className="text-[#94a3b8]"><strong className="text-white">{totalActive}</strong> active rewards</span>
                </div>
                <div className="flex items-center gap-2 whitespace-nowrap pl-6 border-l border-[#222]">
                  <span className="material-symbols-outlined text-primary text-sm">redeem</span>
                  <span className="text-primary font-bold">{totalRedeemable} redeemable with your points</span>
                </div>
                {pendingCount > 0 && (
                  <div className="flex items-center gap-2 whitespace-nowrap pl-6 border-l border-[#222]">
                    <span className="material-symbols-outlined text-amber-400 text-sm">pending</span>
                    <span className="text-amber-400">{pendingCount} pending approval</span>
                  </div>
                )}
              </div>
            )}

            {/* Grid */}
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
                  {activeCategory !== "All" ? "Try a different category." : "Complete tasks to earn points while you wait!"}
                </p>
                {activeCategory !== "All" && (
                  <button onClick={() => setActiveCategory("All")} className="mt-4 text-primary text-sm font-bold hover:brightness-110 transition-all">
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

            {/* Earn more banner */}
            {!rewardsLoading && (
              <div className="mt-16 bg-primary/5 border border-primary/20 rounded-3xl p-10 flex flex-col md:flex-row items-center justify-between gap-6">
                <div>
                  <h3 className="font-headline text-2xl font-black mb-2">Need more points?</h3>
                  <p className="text-[#94a3b8]">Complete active tasks to earn both points and XP.</p>
                </div>
                <Link href="/student/tasks"
                  className="bg-primary text-black font-bold px-8 py-4 rounded-full hover:brightness-110 transition-all whitespace-nowrap shadow-[0_0_20px_rgba(204,255,0,0.2)] flex items-center gap-2">
                  Browse Tasks
                  <span className="material-symbols-outlined">arrow_forward</span>
                </Link>
              </div>
            )}
          </>
        )}

        {/* ─────── MY ORDERS ─────── */}
        {activeTab === "orders" && (
          <div>
            <h2 className="font-headline text-2xl font-black mb-6">
              My Redemptions
              <span className="text-slate-600 text-lg font-normal ml-3">({myRedemptions.length})</span>
            </h2>
            <MyOrdersSection redemptions={myRedemptions} rewards={rewards} />
          </div>
        )}
      </main>

      {/* ── MODALS ── */}
      {couponModal && (
        <CouponDeliveryModal
          rewardName={couponModal.rewardName}
          code={couponModal.code}
          expiresAt={couponModal.expiresAt}
          onClose={() => { setCouponModal(null); setActiveTab("orders"); }}
        />
      )}
      {manualModal && (
        <ManualPendingModal
          rewardName={manualModal.rewardName}
          pointsSpent={manualModal.pointsSpent}
          onClose={() => { setManualModal(null); setActiveTab("orders"); }}
        />
      )}

      {/* ── TOAST ── */}
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
}
