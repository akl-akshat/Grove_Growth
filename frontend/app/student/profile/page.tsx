"use client";

import { useCurrentUser, useUserStats } from "@/hooks/useSupabase";

// Rank colour mapping
const RANK_STYLES: Record<string, { text: string; border: string; bg: string }> = {
  Pioneer:   { text: "text-slate-300",  border: "border-slate-500/40", bg: "bg-slate-700/30" },
  Advocate:  { text: "text-emerald-400", border: "border-emerald-500/40", bg: "bg-emerald-900/30" },
  Vanguard:  { text: "text-blue-400",   border: "border-blue-500/40",  bg: "bg-blue-900/30" },
  Elite:     { text: "text-purple-400", border: "border-purple-500/40", bg: "bg-purple-900/30" },
  Visionary: { text: "text-amber-400",  border: "border-amber-500/40", bg: "bg-amber-900/30" },
};

export default function StudentProfilePage() {
  const { data: user } = useCurrentUser();
  const { data: stats } = useUserStats();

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
                {nextRank && <span className="text-xs text-slate-600 font-label">{nextRank} →</span>}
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

        {/* ── Stats + Badges ── */}
        <div className="lg:col-span-8 space-y-6">

          {/* Stats Strip — 4 cards: XP, Points, Rank, Tasks */}
          <div className="grid grid-cols-2 gap-4">
            {/* XP — primary metric */}
            <div className="bg-primary/10 border border-primary/20 rounded-2xl p-5 text-center">
              <span className="material-symbols-outlined text-primary text-2xl leading-none mb-2 block">military_tech</span>
              <p className="font-headline font-black text-2xl text-primary">{totalXP.toLocaleString()}</p>
              <p className="font-label text-[0.6rem] uppercase tracking-widest text-slate-500 mt-1">Total XP</p>
              <p className="font-label text-[0.5rem] uppercase tracking-widest text-slate-600">Never decreases</p>
            </div>

            {/* Spendable Points */}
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

          {/* Rank Info Card */}
          <div className={`${rankStyle.bg} border ${rankStyle.border} rounded-2xl p-6`}>
            <div className="flex items-center gap-3 mb-3">
              <span className={`material-symbols-outlined text-2xl ${rankStyle.text}`}>military_tech</span>
              <div>
                <p className="font-label text-[0.6rem] uppercase tracking-widest text-slate-500">Current Rank</p>
                <p className={`font-headline font-black text-xl ${rankStyle.text}`}>{rankName}</p>
              </div>
            </div>
            <p className="text-slate-500 text-xs leading-relaxed">
              Your rank is based on XP earned from completing tasks — it never decreases, even if you spend points in the marketplace.
              {nextRank && ` Reach ${xpToNext.toLocaleString()} more XP to become ${nextRank}.`}
            </p>
          </div>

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
  );
}
