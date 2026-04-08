"use client";

import Link from "next/link";
import { useState } from "react";
import { useUserStats, useMyEnrollments, useCurrentUser } from "@/hooks/useSupabase";
import { useQueryClient } from "@tanstack/react-query";
import { uploadVerificationDoc } from "@/lib/api/queries";

// Rank badge colour mapping
const RANK_STYLES: Record<string, { bg: string; text: string; border: string; glow: string }> = {
  Pioneer:   { bg: "bg-slate-700/30",   text: "text-slate-300",  border: "border-slate-500/40", glow: "" },
  Advocate:  { bg: "bg-emerald-900/30", text: "text-emerald-400", border: "border-emerald-500/40", glow: "shadow-[0_0_12px_rgba(52,211,153,0.15)]" },
  Vanguard:  { bg: "bg-blue-900/30",    text: "text-blue-400",   border: "border-blue-500/40",  glow: "shadow-[0_0_12px_rgba(96,165,250,0.15)]" },
  Elite:     { bg: "bg-purple-900/30",  text: "text-purple-400", border: "border-purple-500/40", glow: "shadow-[0_0_12px_rgba(192,132,252,0.15)]" },
  Visionary: { bg: "bg-amber-900/30",   text: "text-amber-400",  border: "border-amber-500/40", glow: "shadow-[0_0_16px_rgba(251,191,36,0.2)]" },
};

export default function StudentDashboard() {
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const { data: stats, isLoading } = useUserStats();
  const { data: enrollments } = useMyEnrollments();
  const [isUploading, setIsUploading] = useState(false);

  // Derived
  const name         = stats?.full_name?.split(" ")[0] ?? "Champ";
  const totalPts     = stats?.cached_points ?? 0;
  const totalXP      = stats?.cached_xp ?? stats?.level?.current_xp ?? 0;
  const rankName     = stats?.level?.rank_name ?? "Pioneer";
  const nextRank     = stats?.level?.next_rank_name ?? null;
  const xpToNext     = stats?.level?.xp_to_next ?? 0;
  const levelProgress = stats?.level?.progress_pct ?? 0;
  const rank         = stats?.rank?.rank ?? 0;
  const percentile   = stats?.rank?.percentile ?? 0;
  const tasksEnrolled  = stats?.tasks_enrolled ?? 0;
  const tasksCompleted = stats?.tasks_completed ?? 0;
  const streakDays   = stats?.streak_days ?? 0;
  const badgeCount   = stats?.badge_count ?? 0;
  const pendingSubs  = stats?.pending_submissions ?? 0;

  const rankStyle = RANK_STYLES[rankName] ?? RANK_STYLES.Pioneer;

  // Active enrollments
  const activeEnrollments = (enrollments ?? []).filter((e) => e.status === "ENROLLED").slice(0, 3);

  if (isLoading) {
    return (
      <main className="p-4 lg:p-8 flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  return (
    <main className="p-4 lg:p-8 min-w-0">

        {/* ── ALERTS / BANNERS ── */}
        {user?.verification_status === "REJECTED" && (
          <div className="mb-8 bg-[#1a0a0a] border border-[#d53d18]/50 rounded-xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex gap-4 items-start">
              <span className="material-symbols-outlined text-[#d53d18] mt-1">warning</span>
              <div>
                <h3 className="text-white font-bold text-lg leading-tight">Verification Rejected</h3>
                <p className="text-[#d53d18] text-sm mt-1 max-w-xl">
                  There was an issue with your submitted identity or college document, and your verification request was rejected. Please re-upload a clear, valid document to get verified.
                </p>
              </div>
            </div>
            <div>
              <label className="bg-[#d53d18] hover:bg-[#ff4e22] text-white font-bold text-sm px-6 py-3 rounded-lg cursor-pointer transition-colors whitespace-nowrap disabled:opacity-50 inline-flex items-center gap-2">
                {isUploading ? (
                  <>
                    <span className="material-symbols-outlined animate-spin text-[18px]">progress_activity</span>
                    Uploading...
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[18px]">upload</span>
                    Re-upload Document
                  </>
                )}
                <input
                  type="file"
                  className="hidden"
                  accept="image/*,application/pdf"
                  disabled={isUploading}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file || !user?.id) return;
                    setIsUploading(true);
                    try {
                      await uploadVerificationDoc(user.id, file);
                      queryClient.invalidateQueries({ queryKey: ["current_user"] });
                      alert("Document uploaded successfully! Your status is back to Pending.");
                    } catch (err: any) {
                      alert(`Upload failed: ${err.message}`);
                    } finally {
                      setIsUploading(false);
                    }
                  }}
                />
              </label>
            </div>
          </div>
        )}

        {/* ── HEADER ── */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <h1 className="font-accent text-4xl lg:text-6xl tracking-tight leading-none mb-2">
              WELCOME BACK,<br />
              <span className="text-primary uppercase">{name}!</span>
            </h1>
            <p className="text-slate-400 text-lg">
              {percentile > 0 ? `You're in the top ${Math.round(percentile)}% this week. Keep crushing it.` : "Start completing tasks to climb the leaderboard!"}
            </p>
          </div>

          {/* ── DUAL STAT CARDS: Points + XP ── */}
          <div className="flex gap-3">
            {/* Spendable Points */}
            <div className="bg-[#161616] border border-white/5 p-5 rounded-xl flex items-center gap-4 min-w-[150px]">
              <div className="bg-primary/10 p-2.5 rounded-lg">
                <span className="material-symbols-outlined text-primary text-2xl">database</span>
              </div>
              <div>
                <p className="text-slate-500 uppercase text-[10px] tracking-widest font-bold">Points</p>
                <p className="font-accent text-3xl text-white leading-none">{totalPts.toLocaleString()}</p>
                <p className="text-slate-600 text-[9px] tracking-widest uppercase">Spendable</p>
              </div>
            </div>

            {/* XP (rank progression — never decreases) */}
            <div className="bg-primary p-5 rounded-xl flex items-center gap-4 min-w-[150px] shadow-[0_0_30px_rgba(217,255,0,0.15)]">
              <div className="bg-black/10 p-2.5 rounded-lg">
                <span className="material-symbols-outlined text-black text-2xl">military_tech</span>
              </div>
              <div>
                <p className="text-black font-bold uppercase text-[10px] tracking-widest opacity-70">Total XP</p>
                <p className="text-black font-accent text-3xl leading-none">{totalXP.toLocaleString()}</p>
                <p className="text-black/50 text-[9px] tracking-widest uppercase">Never decreases</p>
              </div>
            </div>
          </div>
        </header>

        {/* ── BENTO GRID ── */}
        <div className="bento-grid">

          {/* Rank & XP Progress — 8 col */}
          <div className="col-span-12 lg:col-span-8 bg-[#161616] rounded-xl p-8 flex flex-col justify-between">
            <div className="flex justify-between items-start mb-6">
              <div>
                {/* Rank badge pill */}
                <div className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border mb-3 ${rankStyle.bg} ${rankStyle.border} ${rankStyle.glow}`}>
                  <span className={`material-symbols-outlined text-base ${rankStyle.text}`}>military_tech</span>
                  <span className={`font-accent text-sm uppercase tracking-widest ${rankStyle.text}`}>{rankName}</span>
                </div>
                <h3 className="font-accent text-3xl uppercase leading-none mb-1 text-white">
                  {totalXP.toLocaleString()} XP
                </h3>
                <p className="text-slate-500 font-medium">
                  {nextRank
                    ? `${xpToNext.toLocaleString()} XP until ${nextRank}`
                    : "Max rank achieved! 🏆"}
                </p>
              </div>
              <div className="font-accent text-primary text-4xl">{Math.round(levelProgress)}%</div>
            </div>
            <div className="w-full h-4 bg-white/5 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary shadow-[0_0_15px_rgba(217,255,0,0.5)] transition-all duration-700"
                style={{ width: `${levelProgress}%` }}
              />
            </div>
            <p className="text-slate-600 text-xs mt-2 font-label uppercase tracking-widest">
              XP rank · only task completions build your rank
            </p>
          </div>

          {/* Quick Stats — 4 col */}
          <div className="col-span-12 lg:col-span-4 grid grid-cols-2 gap-4">
            <div className="bg-[#161616] rounded-xl p-5 flex flex-col justify-between">
              <span className="material-symbols-outlined text-primary text-xl mb-2">leaderboard</span>
              <p className="font-accent text-2xl">{rank > 0 ? `#${rank}` : "—"}</p>
              <p className="text-slate-500 text-[10px] uppercase tracking-widest font-label">Rank</p>
            </div>
            <div className="bg-[#161616] rounded-xl p-5 flex flex-col justify-between">
              <span className="material-symbols-outlined text-primary text-xl mb-2">local_fire_department</span>
              <p className="font-accent text-2xl">{streakDays}</p>
              <p className="text-slate-500 text-[10px] uppercase tracking-widest font-label">Streak</p>
            </div>
            <div className="bg-[#161616] rounded-xl p-5 flex flex-col justify-between">
              <span className="material-symbols-outlined text-primary text-xl mb-2">task_alt</span>
              <p className="font-accent text-2xl">{tasksCompleted}/{tasksEnrolled}</p>
              <p className="text-slate-500 text-[10px] uppercase tracking-widest font-label">Tasks</p>
            </div>
            <div className="bg-[#161616] rounded-xl p-5 flex flex-col justify-between">
              <span className="material-symbols-outlined text-primary text-xl mb-2">workspace_premium</span>
              <p className="font-accent text-2xl">{badgeCount}</p>
              <p className="text-slate-500 text-[10px] uppercase tracking-widest font-label">Badges</p>
            </div>
          </div>
        </div>
      </main>
  );
}
