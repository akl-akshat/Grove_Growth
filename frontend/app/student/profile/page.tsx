"use client";

import { useState } from "react";
import { useCurrentUser, useUserStats } from "@/hooks/useSupabase";

// ── Rank definitions ────────────────────────────────────────────────────────

const RANKS = [
  { name: "Pioneer",   minXP: 0,     icon: "emoji_flags",     color: "text-slate-300",  border: "border-slate-500/40",  bg: "bg-slate-700/30",   glow: "" },
  { name: "Advocate",  minXP: 2000,  icon: "campaign",        color: "text-emerald-400", border: "border-emerald-500/40", bg: "bg-emerald-900/30", glow: "shadow-[0_0_16px_rgba(52,211,153,0.2)]" },
  { name: "Vanguard",  minXP: 5000,  icon: "shield",          color: "text-blue-400",   border: "border-blue-500/40",   bg: "bg-blue-900/30",    glow: "shadow-[0_0_16px_rgba(96,165,250,0.2)]" },
  { name: "Elite",     minXP: 15000, icon: "military_tech",   color: "text-purple-400", border: "border-purple-500/40", bg: "bg-purple-900/30",  glow: "shadow-[0_0_16px_rgba(192,132,252,0.2)]" },
  { name: "Visionary", minXP: 40000, icon: "flare",           color: "text-amber-400",  border: "border-amber-500/40",  bg: "bg-amber-900/30",   glow: "shadow-[0_0_16px_rgba(251,191,36,0.25)]" },
];

const RANK_STYLES: Record<string, { text: string; border: string; bg: string }> = {
  Pioneer:   { text: "text-slate-300",  border: "border-slate-500/40",  bg: "bg-slate-700/30" },
  Advocate:  { text: "text-emerald-400", border: "border-emerald-500/40", bg: "bg-emerald-900/30" },
  Vanguard:  { text: "text-blue-400",   border: "border-blue-500/40",   bg: "bg-blue-900/30" },
  Elite:     { text: "text-purple-400", border: "border-purple-500/40", bg: "bg-purple-900/30" },
  Visionary: { text: "text-amber-400",  border: "border-amber-500/40",  bg: "bg-amber-900/30" },
};

// ── Rank Ladder Modal ───────────────────────────────────────────────────────

function RankLadderModal({ currentXP, currentRank, onClose }: {
  currentXP: number;
  currentRank: string;
  onClose: () => void;
}) {
  const currentIdx = RANKS.findIndex((r) => r.name === currentRank);

  return (
    // Backdrop
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      {/* Panel */}
      <div
        className="relative w-full max-w-md bg-[#111111] border border-[#2a2a2a] rounded-3xl p-6 shadow-[0_0_60px_rgba(0,0,0,0.8)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white transition-colors"
        >
          <span className="material-symbols-outlined text-lg leading-none">close</span>
        </button>

        {/* Header */}
        <div className="mb-6">
          <p className="font-label text-[10px] uppercase tracking-[0.3em] text-primary/70 mb-1">Rank System</p>
          <h2 className="font-headline font-black text-2xl tracking-tight">Rank Progression</h2>
          <p className="text-slate-500 text-xs mt-1">Ranks are based on total XP earned — spending points never affects your rank.</p>
        </div>

        {/* Rank list */}
        <div className="space-y-2">
          {RANKS.map((rank, idx) => {
            const isCurrent = rank.name === currentRank;
            const isUnlocked = idx <= currentIdx;
            const isNext = idx === currentIdx + 1;

            // Progress within this rank's band
            let progressPct = 0;
            if (isCurrent) {
              const nextMinXP = RANKS[idx + 1]?.minXP ?? rank.minXP;
              const range = nextMinXP - rank.minXP;
              progressPct = range > 0
                ? Math.min(100, Math.round(((currentXP - rank.minXP) / range) * 100))
                : 100;
            } else if (isUnlocked) {
              progressPct = 100;
            }

            const xpNeeded = isNext ? rank.minXP - currentXP : 0;

            return (
              <div
                key={rank.name}
                className={`relative rounded-2xl border p-4 transition-all ${
                  isCurrent
                    ? `${rank.bg} ${rank.border} ${rank.glow}`
                    : isUnlocked
                    ? "bg-white/[0.03] border-white/10"
                    : "bg-[#0d0d0d] border-[#1a1a1a] opacity-50"
                }`}
              >
                <div className="flex items-center gap-3">
                  {/* Icon */}
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border ${
                    isUnlocked ? `${rank.bg} ${rank.border}` : "bg-white/5 border-white/5"
                  }`}>
                    <span className={`material-symbols-outlined text-xl leading-none ${
                      isUnlocked ? rank.color : "text-slate-600"
                    }`}>
                      {isUnlocked ? rank.icon : "lock"}
                    </span>
                  </div>

                  {/* Name + XP threshold */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className={`font-headline font-black text-sm leading-none ${
                        isCurrent ? rank.color : isUnlocked ? "text-slate-200" : "text-slate-600"
                      }`}>
                        {rank.name.toUpperCase()}
                      </p>
                      {isCurrent && (
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest border ${rank.bg} ${rank.border} ${rank.color}`}>
                          You are here
                        </span>
                      )}
                      {isNext && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest bg-primary/10 border border-primary/20 text-primary">
                          Next rank
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-600 font-label mt-0.5">
                      {rank.minXP === 0 ? "Starting rank" : `${rank.minXP.toLocaleString()} XP required`}
                    </p>

                    {/* Progress bar for current rank */}
                    {isCurrent && RANKS[idx + 1] && (
                      <div className="mt-2">
                        <div className="flex justify-between text-[9px] font-label text-slate-500 mb-1">
                          <span>{currentXP.toLocaleString()} XP</span>
                          <span>{RANKS[idx + 1].minXP.toLocaleString()} XP</span>
                        </div>
                        <div className="h-1.5 w-full bg-black/40 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full bg-primary shadow-[0_0_8px_rgba(204,255,0,0.5)] transition-all duration-700`}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                        <p className={`text-[9px] font-label mt-1 ${rank.color}`}>
                          {progressPct}% through {rank.name}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Right side: check or XP needed */}
                  <div className="flex-shrink-0">
                    {isUnlocked && !isCurrent ? (
                      <span className="material-symbols-outlined text-emerald-500 text-xl leading-none">check_circle</span>
                    ) : isNext ? (
                      <p className="text-[10px] text-right font-label text-slate-500 leading-tight">
                        {xpNeeded.toLocaleString()}<br />
                        <span className="text-[8px]">XP away</span>
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer note */}
        <p className="text-center text-[10px] font-label text-slate-600 uppercase tracking-widest mt-5">
          Complete tasks to earn XP · XP never decreases
        </p>
      </div>
    </div>
  );
}

// ── Profile Page ────────────────────────────────────────────────────────────

export default function StudentProfilePage() {
  const { data: user } = useCurrentUser();
  const { data: stats } = useUserStats();
  const [showRankModal, setShowRankModal] = useState(false);

  const fullName        = user?.full_name ?? "—";
  const email           = user?.email ?? "—";
  const college         = user?.college?.name ?? "—";
  const rankName        = stats?.level?.rank_name ?? "Pioneer";
  const nextRank        = stats?.level?.next_rank_name ?? null;
  const totalXP         = stats?.cached_xp ?? stats?.level?.current_xp ?? 0;
  const totalPts        = stats?.cached_points ?? 0;
  const xpProgress      = stats?.level?.progress_pct ?? 0;
  const xpToNext        = stats?.level?.xp_to_next ?? 0;
  const globalRank      = stats?.rank?.rank ?? "—";
  const tasksCompleted  = stats?.tasks_completed ?? 0;
  const streakDays      = stats?.streak_days ?? 0;

  const rankStyle = RANK_STYLES[rankName] ?? RANK_STYLES.Pioneer;

  return (
    <>
      {/* ── Rank Ladder Modal ── */}
      {showRankModal && (
        <RankLadderModal
          currentXP={totalXP}
          currentRank={rankName}
          onClose={() => setShowRankModal(false)}
        />
      )}

      <main className="p-6 lg:p-12 min-w-0">

        {/* ── HEADER ── */}
        <div className="mb-10">
          <span className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-3 block">My Account</span>
          <h1 className="font-headline text-4xl font-black tracking-tight">Profile</h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-5xl">

          {/* ── Profile Card ── */}
          <div className="lg:col-span-4">
            <div className="bg-[#121212] border border-[#222222] rounded-2xl p-8 flex flex-col items-center text-center">
              {/* Avatar */}
              <div className="w-24 h-24 rounded-full border-4 border-primary/30 bg-primary/10 flex items-center justify-center mb-4 relative">
                <span className="material-symbols-outlined text-primary text-5xl leading-none">person</span>
                {/* Rank badge */}
                <div className={`absolute -bottom-1 -right-1 ${rankStyle.bg} border ${rankStyle.border} text-[9px] font-black px-2 py-0.5 rounded-full ${rankStyle.text} whitespace-nowrap`}>
                  {rankName.toUpperCase()}
                </div>
              </div>

              <h2 className="font-headline font-black text-2xl mb-1">{fullName}</h2>
              <p className="text-slate-500 text-sm mb-1">{email}</p>
              <p className="text-slate-600 text-xs font-label uppercase tracking-widest mb-6">{college}</p>

              {/* XP Progress Bar */}
              <div className="w-full mb-2">
                <div className="flex justify-between items-center mb-1">
                  <span className={`text-xs font-bold font-label uppercase tracking-widest ${rankStyle.text}`}>{rankName}</span>
                  {nextRank && (
                    <button
                      onClick={() => setShowRankModal(true)}
                      className="flex items-center gap-1 text-xs text-slate-500 font-label hover:text-primary transition-colors group"
                      title="View all ranks"
                    >
                      {nextRank}
                      <span className="material-symbols-outlined text-sm leading-none group-hover:translate-x-0.5 transition-transform">
                        arrow_forward
                      </span>
                    </button>
                  )}
                  {!nextRank && (
                    <button
                      onClick={() => setShowRankModal(true)}
                      className="flex items-center gap-1 text-xs text-amber-400 font-label hover:brightness-125 transition-all"
                      title="View all ranks"
                    >
                      <span className="material-symbols-outlined text-sm leading-none">flare</span>
                      Max Rank
                    </button>
                  )}
                </div>
                <div className="w-full bg-white/5 rounded-full h-2 overflow-hidden">
                  <div className="h-full bg-primary shadow-[0_0_10px_rgba(204,255,0,0.4)] transition-all duration-700" style={{ width: `${xpProgress}%` }} />
                </div>
                <p className="text-xs text-slate-500 font-label mt-1">
                  {nextRank ? `${xpToNext.toLocaleString()} XP until ${nextRank}` : "Max rank reached 🏆"}
                </p>
              </div>
            </div>
          </div>

          {/* ── Stats + Info ── */}
          <div className="lg:col-span-8 space-y-6">

            {/* Stats Strip */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-primary/10 border border-primary/20 rounded-2xl p-5 text-center">
                <span className="material-symbols-outlined text-primary text-2xl leading-none mb-2 block">military_tech</span>
                <p className="font-headline font-black text-2xl text-primary">{totalXP.toLocaleString()}</p>
                <p className="font-label text-[0.6rem] uppercase tracking-widest text-slate-500 mt-1">Total XP</p>
                <p className="font-label text-[0.5rem] uppercase tracking-widest text-slate-600">Never decreases</p>
              </div>

              <div className="bg-[#121212] border border-[#222222] rounded-2xl p-5 text-center">
                <span className="material-symbols-outlined text-primary text-2xl leading-none mb-2 block">database</span>
                <p className="font-headline font-black text-2xl text-primary">{totalPts.toLocaleString()}</p>
                <p className="font-label text-[0.6rem] uppercase tracking-widest text-slate-500 mt-1">Points Balance</p>
                <p className="font-label text-[0.5rem] uppercase tracking-widest text-slate-600">Spendable</p>
              </div>

              <div className="bg-[#121212] border border-[#222222] rounded-2xl p-5 text-center">
                <span className="material-symbols-outlined text-primary text-2xl leading-none mb-2 block">leaderboard</span>
                <p className="font-headline font-black text-2xl text-primary">#{globalRank}</p>
                <p className="font-label text-[0.6rem] uppercase tracking-widest text-slate-500 mt-1">Global Rank</p>
              </div>

              <div className="bg-[#121212] border border-[#222222] rounded-2xl p-5 text-center">
                <span className="material-symbols-outlined text-primary text-2xl leading-none mb-2 block">task_alt</span>
                <p className="font-headline font-black text-2xl text-primary">{tasksCompleted}</p>
                <p className="font-label text-[0.6rem] uppercase tracking-widest text-slate-500 mt-1">Tasks Done</p>
              </div>
            </div>

            {/* Rank Info Card — clickable to open modal */}
            <button
              onClick={() => setShowRankModal(true)}
              className={`w-full text-left ${rankStyle.bg} border ${rankStyle.border} rounded-2xl p-6 hover:brightness-110 transition-all group`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className={`material-symbols-outlined text-2xl ${rankStyle.text}`}>military_tech</span>
                  <div>
                    <p className="font-label text-[0.6rem] uppercase tracking-widest text-slate-500">Current Rank</p>
                    <p className={`font-headline font-black text-xl ${rankStyle.text}`}>{rankName}</p>
                  </div>
                </div>
                <span className="material-symbols-outlined text-slate-500 group-hover:text-primary group-hover:translate-x-1 transition-all">
                  arrow_forward
                </span>
              </div>
              <p className="text-slate-500 text-xs leading-relaxed mt-3">
                Your rank is based on XP earned from completing tasks — it never decreases, even if you spend points in the marketplace.
                {nextRank && ` Reach ${xpToNext.toLocaleString()} more XP to become ${nextRank}.`}
              </p>
              <p className="text-[10px] font-label text-primary/50 mt-2 uppercase tracking-widest">Tap to view all ranks →</p>
            </button>

            {/* Account Info Card */}
            <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
              <h3 className="font-label text-xs uppercase tracking-[0.2em] text-slate-500 mb-4">Account Info</h3>
              <div className="space-y-3">
                {[
                  { label: "Full Name",   value: fullName },
                  { label: "Email",       value: email },
                  { label: "College",     value: college },
                  { label: "Streak",      value: `${streakDays} days` },
                  { label: "Role",        value: "Campus Ambassador" },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between py-2 border-b border-[#222222] last:border-0">
                    <span className="font-label text-[0.65rem] uppercase tracking-widest text-slate-500">{row.label}</span>
                    <span className="text-sm font-medium text-slate-200">{row.value}</span>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </div>
      </main>
    </>
  );
}
