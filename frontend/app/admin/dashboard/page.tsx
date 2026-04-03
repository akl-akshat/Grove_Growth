"use client";

import Link from "next/link";
import { useAdminStats, useLeaderboard, usePendingSubmissions } from "@/hooks/useSupabase";
import type { LeaderboardEntry } from "@/types/api";

export default function AdminDashboardPage() {
  const { data: stats, isLoading } = useAdminStats();
  const { data: lbEntries } = useLeaderboard("all", 3);
  const { data: pendingSubs } = usePendingSubmissions();

  const top3 = ((lbEntries ?? []) as LeaderboardEntry[]).slice(0, 3);
  const pendingCount = pendingSubs?.length ?? stats?.pending_submissions ?? 0;

  if (isLoading) {
    return (
      <main className="p-6 lg:p-8 min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  return (
    <main className="p-6 lg:p-8 min-w-0 overflow-x-hidden">



      {/* ═══ 2. SYSTEM SUMMARY STRIP ═══ */}
      <section className="mb-10 overflow-x-auto hide-scrollbar">
        <div className="flex items-center whitespace-nowrap gap-12 text-slate-400 font-label text-sm py-2 border-y border-[#222222]/50">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            <span><strong className="text-white">{(stats?.total_students ?? 0).toLocaleString()}</strong> students</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-primary">•</span>
            <span><strong className="text-white">{stats?.active_campaigns ?? 0}</strong> active campaigns</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-primary">•</span>
            <span><strong className="text-white">{(stats?.total_enrollments ?? 0).toLocaleString()}</strong> enrollments</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-primary">•</span>
            <span><strong className="text-primary">{(stats?.total_points_awarded ?? 0).toLocaleString()}</strong> total XP awarded</span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-12 gap-6">
        {/* ═══ 3. LEFT COLUMN — Stats + Metrics ═══ */}
        <div className="col-span-12 lg:col-span-7 space-y-10">

          {/* STATS CARDS */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "Total Students", value: stats?.total_students ?? 0, icon: "group", color: "text-primary" },
              { label: "Total Submissions", value: (stats?.total_enrollments ?? 0), icon: "assignment_turned_in", color: "text-emerald-400" },
              { label: "Points Awarded", value: stats?.total_points_awarded ?? 0, icon: "workspace_premium", color: "text-primary" },
              { label: "Avg Points", value: Math.round(stats?.avg_points_per_student ?? 0), icon: "analytics", color: "text-amber-400" },
            ].map((s, i) => (
              <div key={i} className="bg-[#121212] border border-[#222222] rounded-2xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <span className={`material-symbols-outlined text-sm ${s.color}`}>{s.icon}</span>
                  <span className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8]">{s.label}</span>
                </div>
                <p className="font-headline text-2xl font-black">{s.value.toLocaleString()}</p>
              </div>
            ))}
          </div>

          {/* DETAILED STATS */}
          <div className="bg-[#121212] p-8 rounded-[1.5rem] border border-[#222222]">
            <h3 className="font-label text-xs tracking-[0.3em] text-primary mb-6 uppercase font-bold">System Overview</h3>
            <div className="space-y-4">
              {[
                { label: "Pending Submissions", value: pendingCount, urgent: pendingCount > 5 },
                { label: "Total Badges Awarded", value: stats?.total_badges_awarded ?? 0, urgent: false },
                { label: "Total Rewards Redeemed", value: stats?.total_rewards_redeemed ?? 0, urgent: false },
                { label: "Active Tasks", value: stats?.active_tasks ?? 0, urgent: false },
              ].map((row, i) => (
                <div key={i} className="flex items-center justify-between py-3 border-b border-[#222222]/30 last:border-0">
                  <span className="text-sm text-slate-300 font-medium">{row.label}</span>
                  <span className={`font-bold font-headline text-lg ${row.urgent ? "text-amber-400" : "text-white"}`}>
                    {row.value.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>


        </div>

        {/* ═══ 4. RIGHT COLUMN — Leaderboard + Pending Queue ═══ */}
        <div className="col-span-12 lg:col-span-5 space-y-10">

          {/* TOP AMBASSADORS LEADERBOARD */}
          <div className="bg-[#121212] p-8 rounded-[1.5rem] border border-[#222222]">
            <h3 className="font-label text-xs tracking-[0.3em] text-slate-500 mb-6 uppercase font-bold">Top Ambassadors</h3>
            {top3.length === 0 ? (
              <p className="text-slate-500 text-sm text-center py-6">No leaderboard data yet.</p>
            ) : (
              <div className="space-y-5">
                {top3.map((a, idx) => (
                  <div key={a.user_id} className="flex items-center justify-between group">
                    <div className="flex items-center gap-4">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-headline font-black italic ${
                        idx === 0 ? "bg-primary/10 border border-primary/20 text-primary" : "bg-[#1a1a1a] border border-[#222222] text-slate-400"
                      }`}>
                        {a.rank}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-white">{a.full_name}</p>
                        {a.college_name && <p className="font-label text-[0.6rem] text-slate-500 uppercase tracking-widest">{a.college_name}</p>}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold text-primary tracking-tight">
                        {a.cached_points.toLocaleString()} <span className="text-[0.6rem] text-slate-600 font-label uppercase">PTS</span>
                      </p>
                      <p className="text-[0.55rem] text-slate-600 font-label">Level {a.level}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-6 pt-5 border-t border-[#222222]">
              <Link className="text-[0.6rem] font-label text-primary block uppercase tracking-[0.2em] font-bold text-center hover:brightness-125 transition-all" href="/student/leaderboard">View Full Leaderboard</Link>
            </div>
          </div>

          {/* PENDING SUBMISSIONS QUEUE */}
          <div className="border border-primary/20 bg-primary/5 p-6 rounded-xl space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-headline font-bold text-lg">Review Queue</h3>
              <span className="font-label text-[0.6rem] bg-white text-[#080808] px-2 py-0.5 rounded font-bold">{pendingCount} PENDING</span>
            </div>
            {pendingCount === 0 ? (
              <p className="text-sm text-slate-400 text-center py-4">No pending submissions.</p>
            ) : (
              <div className="space-y-2">
                {(pendingSubs ?? []).slice(0, 3).map((sub) => {
                  const enrollment = sub.enrollment;
                  const user = enrollment?.user;
                  const task = enrollment?.task;
                  return (
                    <Link
                      key={sub.id}
                      href={`/admin/submissions/${sub.id}`}
                      className="flex items-center justify-between text-xs py-2.5 border-b border-[#222222] last:border-0 hover:bg-white/5 rounded px-2 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <span className="material-symbols-outlined text-[16px] text-slate-400">
                          {sub.file_url ? "upload_file" : sub.link_url ? "link" : "quiz"}
                        </span>
                        <div>
                          <span className="text-slate-200 font-medium">{user?.full_name ?? "Unknown"}</span>
                          <p className="text-[0.6rem] text-slate-500 font-label">{task?.title ?? "Task"}</p>
                        </div>
                      </div>
                      <span className="material-symbols-outlined text-primary text-sm">arrow_forward</span>
                    </Link>
                  );
                })}
              </div>
            )}
            <Link className="block text-center font-label text-[0.7rem] tracking-widest text-primary pt-2 hover:brightness-125" href="/admin/submissions">VIEW FULL QUEUE</Link>
          </div>
        </div>
      </div>
    </main>
  );
}
