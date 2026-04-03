"use client";

import { useCurrentUser, useUserStats } from "@/hooks/useSupabase";

export default function StudentProfilePage() {
  const { data: user } = useCurrentUser();
  const { data: stats } = useUserStats();

  const MOCK = {
    name: user?.full_name ?? "Arjun Mehta",
    email: user?.email ?? "student@grovegrowth.com",
    college: "IIT Bombay",
    level: stats?.level?.level ?? user?.level ?? 1,
    levelName: "Explorer",
    totalPts: stats?.cached_points ?? user?.cached_points ?? 0,
    rank: stats?.rank?.rank ?? "-",
    tasksCompleted: stats?.tasks_completed ?? 0,
    streak: stats?.streak_days ?? user?.streak_days ?? 0,
    badges: [
      { icon: "workspace_premium", label: "Early Bird", locked: false },
      { icon: "local_fire_department", label: "7 Day Streak", locked: false },
      { icon: "lock", label: "Top 1%", locked: true },
      { icon: "lock", label: "Master", locked: true },
    ],
  };

  return (
    <main className="p-6 lg:p-12 min-h-screen min-w-0">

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
              <div className="absolute -bottom-1 -right-1 bg-primary text-black text-[10px] font-black px-2 py-0.5 rounded-full">
                LVL {MOCK.level}
              </div>
            </div>

            <h2 className="font-headline font-black text-2xl mb-1">{MOCK.name}</h2>
            <p className="text-slate-500 text-sm mb-1">{MOCK.email}</p>
            <p className="text-slate-600 text-xs font-label uppercase tracking-widest mb-6">{MOCK.college}</p>

            <div className="w-full bg-white/5 rounded-full h-2 mb-2 overflow-hidden">
              <div className="h-full bg-primary shadow-[0_0_10px_rgba(204,255,0,0.4)]" style={{ width: `${stats?.level?.progress_pct ?? 0}%` }} />
            </div>
            <p className="text-xs text-slate-500 font-label">{stats?.level?.points_to_next ?? 0} pts until Level {MOCK.level + 1} Elite</p>
          </div>
        </div>

        {/* ── Stats + Badges ── */}
        <div className="lg:col-span-8 space-y-6">

          {/* Stats Strip */}
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: "Total Points", value: MOCK.totalPts.toLocaleString(), icon: "stars" },
              { label: "Global Rank", value: `#${MOCK.rank}`, icon: "leaderboard" },
              { label: "Tasks Done", value: MOCK.tasksCompleted, icon: "task_alt" },
            ].map((stat) => (
              <div key={stat.label} className="bg-[#121212] border border-[#222222] rounded-2xl p-5 text-center">
                <span className="material-symbols-outlined text-primary text-2xl leading-none mb-2 block">{stat.icon}</span>
                <p className="font-headline font-black text-2xl text-primary">{stat.value}</p>
                <p className="font-label text-[0.6rem] uppercase tracking-widest text-slate-500 mt-1">{stat.label}</p>
              </div>
            ))}
          </div>

          {/* Badges */}
          <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-label text-xs uppercase tracking-[0.2em] text-slate-500">Badges</h3>
              <button className="text-xs text-primary font-label uppercase tracking-widest hover:brightness-125 transition-all">View All</button>
            </div>
            <div className="flex gap-4 overflow-x-auto pb-1">
              {MOCK.badges.map((badge) => (
                <div
                  key={badge.label}
                  className={`min-w-[90px] flex flex-col items-center gap-2 p-3 rounded-xl border ${badge.locked ? "opacity-40 bg-white/[0.02] border-white/5" : "bg-primary/5 border-primary/15"}`}
                >
                  <div className={`size-12 rounded-full flex items-center justify-center ${badge.locked ? "bg-white/5" : "bg-primary/10"}`}>
                    <span className={`material-symbols-outlined text-2xl ${badge.locked ? "text-white" : "text-primary"}`}>{badge.icon}</span>
                  </div>
                  <span className="text-[9px] font-bold uppercase text-center font-label">{badge.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Info Card */}
          <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
            <h3 className="font-label text-xs uppercase tracking-[0.2em] text-slate-500 mb-4">Account Info</h3>
            <div className="space-y-3">
              {[
                { label: "Full Name", value: MOCK.name },
                { label: "Email", value: MOCK.email },
                { label: "College", value: MOCK.college },
                { label: "Role", value: "Campus Ambassador" },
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
  );
}
