"use client";

import { useState } from "react";
import {
  useAllRedemptions,
  useProcessRedemption,
} from "@/hooks/useSupabase";
import type { RedemptionRequest } from "@/types/api";

// ─── Helpers ────────────────────────────────────────────────────

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

// ─── Redemption Card ─────────────────────────────────────────────

function RedemptionCard({ request }: { request: RedemptionRequest }) {
  const processMutation = useProcessRedemption();
  const [decision, setDecision] = useState<"FULFILLED" | "CANCELLED" | null>(null);

  const alreadyProcessed = request.status !== "PENDING";
  const isPending = processMutation.isPending;

  const effectiveStatus = decision ?? request.status;
  const isFulfilled = effectiveStatus === "FULFILLED";
  const isCancelled = effectiveStatus === "CANCELLED";

  async function handleAction(action: "APPROVE" | "REJECT") {
    try {
      await processMutation.mutateAsync({ redemptionId: request.id, action });
      setDecision(action === "APPROVE" ? "FULFILLED" : "CANCELLED");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Action failed");
    }
  }

  return (
    <div className={`flex items-start gap-5 p-6 rounded-2xl border transition-all duration-300 border-l-4 ${
      alreadyProcessed || decision
        ? "border-[#222222] bg-[#121212] border-l-slate-700"
        : "border-amber-500/20 bg-amber-500/[0.03] border-l-amber-400"
    }`}>

      {/* Icon */}
      <div className={`size-12 rounded-xl flex items-center justify-center flex-shrink-0 ${
        isFulfilled ? "bg-emerald-500/10 text-emerald-400" :
        isCancelled ? "bg-rose-500/10 text-rose-400" :
        "bg-amber-500/10 text-amber-400"
      }`}>
        <span className="material-symbols-outlined text-xl">redeem</span>
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <h4 className="font-bold text-white text-base">{request.user.full_name}</h4>
            <p className="text-slate-500 text-xs">{request.user.email}</p>
          </div>
          <span className="font-label text-[0.6rem] text-slate-600 tracking-widest whitespace-nowrap flex-shrink-0">
            {timeAgo(request.redeemed_at)}
          </span>
        </div>

        {/* Reward details */}
        <div className="grid grid-cols-3 gap-4 p-4 bg-[#1a1a1a] rounded-xl border border-[#2a2a2a] mb-4">
          <div>
            <p className="font-label text-[9px] uppercase tracking-widest text-slate-600 mb-1">Reward</p>
            <p className="text-sm font-bold text-white truncate">{request.reward.name}</p>
          </div>
          <div>
            <p className="font-label text-[9px] uppercase tracking-widest text-slate-600 mb-1">Points Spent</p>
            <p className="text-sm font-black text-primary">{request.points_spent.toLocaleString()} PTS</p>
          </div>
          <div>
            <p className="font-label text-[9px] uppercase tracking-widest text-slate-600 mb-1">Status</p>
            <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
              isFulfilled ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" :
              isCancelled ? "bg-rose-500/10 text-rose-400 border-rose-500/20" :
              "bg-amber-500/10 text-amber-400 border-amber-500/20"
            }`}>
              {isFulfilled ? "Fulfilled" : isCancelled ? "Cancelled" : "Pending"}
            </span>
          </div>
        </div>

        {/* Actions */}
        {!alreadyProcessed && !decision ? (
          <div className="flex gap-3">
            <button
              onClick={() => handleAction("APPROVE")}
              disabled={isPending}
              className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 text-sm font-bold hover:bg-emerald-500/20 transition-colors border border-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPending ? (
                <span className="w-3 h-3 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
              ) : (
                <span className="material-symbols-outlined text-base">check_circle</span>
              )}
              Approve
            </button>
            <button
              onClick={() => handleAction("REJECT")}
              disabled={isPending}
              className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-rose-500/10 text-rose-400 text-sm font-bold hover:bg-rose-500/20 transition-colors border border-rose-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPending ? (
                <span className="w-3 h-3 border-2 border-rose-400 border-t-transparent rounded-full animate-spin" />
              ) : (
                <span className="material-symbols-outlined text-base">cancel</span>
              )}
              Reject
            </button>
          </div>
        ) : (
          <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg ${
            isFulfilled
              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
              : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
          }`}>
            <span className="material-symbols-outlined text-sm">
              {isFulfilled ? "check_circle" : "cancel"}
            </span>
            {isFulfilled ? "Fulfilled" : "Cancelled"}
          </span>
        )}
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────

const TABS = [
  { key: "pending",   label: "Pending" },
  { key: "processed", label: "Processed" },
];

export default function AdminNotificationsPage() {
  const [tab, setTab] = useState<"pending" | "processed">("pending");
  const { data: allRedemptions = [], isLoading } = useAllRedemptions();

  const pending   = allRedemptions.filter((r) => r.status === "PENDING");
  const processed = allRedemptions.filter((r) => r.status !== "PENDING");
  const shown     = tab === "pending" ? pending : processed;

  return (
    <main className="min-h-screen min-w-0">
      {/* Header */}
      <header className="p-8 lg:p-12 pb-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <span className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-3 block">Admin</span>
            <h1 className="font-headline text-4xl font-black tracking-tight">Reward Verification</h1>
            <p className="text-slate-400 mt-1">Approve or reject student reward redemption requests.</p>
          </div>

          {/* Pending badge */}
          {pending.length > 0 && (
            <div className="flex items-center gap-3 bg-amber-500/10 border border-amber-500/20 rounded-xl px-5 py-3">
              <span className="material-symbols-outlined text-amber-400">pending_actions</span>
              <div>
                <p className="font-bold text-amber-400 text-sm">{pending.length} Pending</p>
                <p className="text-amber-600 text-xs">Awaiting your review</p>
              </div>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-[#222222]">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key as "pending" | "processed")}
              className={`font-label text-xs tracking-widest uppercase px-6 py-3 border-b-2 transition-all flex items-center gap-2 ${
                tab === t.key
                  ? "text-primary border-primary font-bold"
                  : "text-slate-500 border-transparent hover:text-white hover:border-[#333333]"
              }`}
            >
              {t.label}
              <span className={`text-[0.55rem] px-1.5 py-0.5 rounded-full font-bold ${
                t.key === "pending"
                  ? "bg-amber-500/10 text-amber-400"
                  : "bg-white/5 text-slate-500"
              }`}>
                {t.key === "pending" ? pending.length : processed.length}
              </span>
            </button>
          ))}
        </div>
      </header>

      {/* List */}
      <section className="p-8 lg:px-12">
        {isLoading ? (
          <div className="flex items-center justify-center py-24">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : shown.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 gap-4">
            <div className="size-16 rounded-2xl bg-primary/5 border border-primary/20 flex items-center justify-center">
              <span className="material-symbols-outlined text-primary text-3xl">
                {tab === "pending" ? "inbox" : "fact_check"}
              </span>
            </div>
            <p className="text-slate-400 text-lg">
              {tab === "pending" ? "No pending requests" : "No processed requests yet"}
            </p>
            <p className="text-slate-600 text-sm">
              {tab === "pending" ? "All reward requests have been reviewed." : "Approved or rejected requests will appear here."}
            </p>
          </div>
        ) : (
          <div className="space-y-4 max-w-4xl">
            {shown.map((r: RedemptionRequest) => (
              <RedemptionCard key={r.id} request={r} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
