"use client";

import { useLeaderboard, useUserStats } from "@/hooks/useSupabase";
import { useAuthStore } from "@/lib/authStore";
import { useRouter } from "next/navigation";
import type { LeaderboardEntry } from "@/types/api";

// Rank colour mapping (for badges on leaderboard)
const RANK_PILL: Record<string, string> = {
  Pioneer:   "bg-slate-700/40 text-slate-400 border-slate-500/30",
  Advocate:  "bg-emerald-900/40 text-emerald-400 border-emerald-500/30",
  Vanguard:  "bg-blue-900/40 text-blue-400 border-blue-500/30",
  Elite:     "bg-purple-900/40 text-purple-400 border-purple-500/30",
  Visionary: "bg-amber-900/40 text-amber-400 border-amber-500/30",
};

// ── Podium styling ──
const PODIUM_CONFIG = [
  { order: "order-2 md:order-1", size: "w-28 h-28", cardBg: "bg-[#0c0c0c]", borderColor: "border-slate-500/30", badgeBg: "bg-slate-500", badgeText: "2ND", ptsStyle: "bg-slate-500/10 text-slate-300 border border-slate-500/20", rankColor: "text-slate-500", glow: "" },
  { order: "order-1 md:order-2", size: "w-36 h-36", cardBg: "bg-[#222222]", borderColor: "border-primary", badgeBg: "bg-primary", badgeText: "★", ptsStyle: "bg-primary text-black", rankColor: "text-primary", glow: "border-2 border-primary shadow-[0_0_50px_rgba(204,255,0,0.15)] mb-4" },
  { order: "order-3", size: "w-28 h-28", cardBg: "bg-[#0c0c0c]", borderColor: "border-[#cd7f32]/30", badgeBg: "bg-[#cd7f32]", badgeText: "3RD", ptsStyle: "bg-[#cd7f32]/10 text-[#cd7f32] border border-[#cd7f32]/20", rankColor: "text-[#cd7f32]", glow: "" },
];

export default function LeaderboardPage() {
  const userId = useAuthStore((s) => s.userId);
  const router = useRouter();
  const { data: entries, isLoading } = useLeaderboard("all", 50);
  const { data: myStats } = useUserStats();

  const leaderboard = (entries ?? []) as LeaderboardEntry[];
  const top3 = leaderboard.slice(0, 3);
  const rest = leaderboard.slice(3);

  // Find current user
  const myIdx = leaderboard.findIndex((e) => e.user_id === userId);
  const myEntry = myIdx >= 0 ? leaderboard[myIdx] : null;

  // Nearby entries (±3 around user)
  const nearbyStart = Math.max(0, myIdx - 3);
  const nearbyEnd = Math.min(leaderboard.length, myIdx + 4);
  const nearbyEntries = myIdx >= 0 ? leaderboard.slice(nearbyStart, nearbyEnd) : [];

  if (isLoading) {
    return (
      <main className="p-6 lg:p-8 pb-24 min-w-0 flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  return (
    <main className="p-4 lg:p-8 pb-24 min-w-0">

      {/* ── HEADING ── */}
      <section className="flex flex-col gap-4 mb-10 lg:mb-16">
        <div>
          <h1 className="font-headline text-3xl md:text-5xl lg:text-6xl font-black tracking-tighter mb-3 leading-none" style={{ textShadow: "0 0 10px rgba(204,255,0,0.3)" }}>
            LEADERBOARD
          </h1>
          <p className="text-[#94a3b8] font-medium text-sm lg:text-lg max-w-xl">
            Top ambassadors ranked by XP earned through task completions only. Spending points never affects your rank.
          </p>
        </div>
      </section>

      {/* ── PODIUM (Top 3) ── */}
      {top3.length >= 3 && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-8 items-end mb-12 lg:mb-20">
          {[top3[1], top3[0], top3[2]].map((entry, idx) => {
            const p = PODIUM_CONFIG[idx];
            return (
              <div
                key={entry.user_id}
                onClick={() => {
                  if (entry.user_id === userId) {
                    router.push("/student/profile");
                  } else {
                    router.push(`/student/profile/${entry.user_id}`);
                  }
                }}
                className={`${p.order} ${p.cardBg} rounded-3xl p-5 md:p-10 border ${p.glow || "border-[#222222]/30"} flex flex-col items-center justify-center text-center relative overflow-hidden group hover:scale-[1.02] transition-all cursor-pointer`}
              >
                <div className={`absolute top-6 left-6 ${p.rankColor} font-black text-5xl opacity-10 italic`}>
                  {String(entry.rank).padStart(2, "0")}
                </div>
                <div className={`${p.size} rounded-full border-4 ${p.borderColor} p-1.5 mb-8 relative flex-shrink-0`}>
                  <div className="w-full h-full rounded-full bg-[#222222] flex items-center justify-center overflow-hidden">
                    <img 
                      src={entry.avatar_url || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(entry.full_name)}`} 
                      alt="Avatar" 
                      className="w-full h-full object-cover" 
                      onError={(e) => { e.currentTarget.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(entry.full_name)}`; }}
                    />
                  </div>
                  <div className={`absolute -bottom-1 -right-1 ${p.badgeBg} ${entry.rank === 1 ? "text-black w-10 h-10 border-4 border-[#222222]" : "text-white w-7 h-7 border-2 border-[#0c0c0c]"} rounded-full flex items-center justify-center shadow-lg`}>
                    <span className={entry.rank === 1 ? "material-symbols-outlined text-xl" : "text-[10px] font-black italic"}>
                      {entry.rank === 1 ? "star" : p.badgeText}
                    </span>
                  </div>
                </div>
                <h3 className={`${entry.rank === 1 ? "text-3xl font-black" : "text-2xl font-bold"} mb-1 italic tracking-tighter`}>
                  {entry.full_name.toUpperCase().replace(/_/g, " ")}
                </h3>
                {entry.college_name && (
                  <p className="text-[#94a3b8] text-[0.65rem] mb-6 uppercase tracking-[0.2em] font-label font-bold">{entry.college_name}</p>
                )}
                <div className={`${p.ptsStyle} px-6 py-2 rounded-xl ${entry.rank === 1 ? "px-10 py-3 text-xl" : "text-base"} font-black tracking-tight`}>
                  {(entry.cached_xp ?? entry.cached_points).toLocaleString()} XP
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* ── YOUR POSITION ── */}
      {myEntry && nearbyEntries.length > 0 && (
        <section className="mb-24">
          <div className="flex items-center justify-center gap-3 mb-8">
            <span className="material-symbols-outlined text-primary text-xl">location_on</span>
            <h2 className="text-xs font-bold font-label tracking-[0.3em] uppercase text-[#94a3b8]">YOUR CURRENT RANK</h2>
          </div>
          <div className="max-w-4xl mx-auto">
            <div className="bg-[#0c0c0c] rounded-3xl border border-[#222222]/30 overflow-hidden shadow-2xl">
              {nearbyEntries.map((row) => {
                const isYou = row.user_id === userId;
                return isYou ? (
                  <div key={row.user_id} onClick={() => router.push("/student/profile")} className="flex items-center justify-between p-8 px-10 bg-primary/5 border-y border-primary/20 relative z-10 shadow-[0_0_20px_rgba(204,255,0,0.1)] cursor-pointer group">
                    <div className="flex items-center gap-8">
                      <span className="text-3xl font-black text-primary italic w-8 text-center drop-shadow-[0_0_8px_rgba(204,255,0,0.4)]">{row.rank}</span>
                      <div className="w-16 h-16 rounded-full border-2 border-primary p-1 shadow-lg shadow-primary/10 bg-[#1a1a1a] flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                        <img 
                          src={row.avatar_url || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(row.full_name)}`} 
                          alt="Avatar" 
                          className="w-full h-full object-cover rounded-full" 
                          onError={(e) => { e.currentTarget.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(row.full_name)}`; }}
                        />
                      </div>
                      <div>
                        <span className="text-xl font-black italic block tracking-tight group-hover:text-primary transition-colors">{row.full_name.toUpperCase().replace(/_/g, " ")}</span>
                        {row.college_name && <span className="text-[0.7rem] text-[#94a3b8] uppercase tracking-[0.2em] font-label font-bold">{row.college_name}</span>}
                      </div>
                    </div>
                    <div className="text-right flex flex-col items-end gap-2">
                      <span className="text-3xl font-black tracking-tighter block text-primary leading-none">{(row.cached_xp ?? row.cached_points).toLocaleString()} XP</span>
                      <span className="text-[0.6rem] bg-primary text-black font-black px-3 py-1 rounded-md uppercase tracking-widest">CURRENT_RANK</span>
                    </div>
                  </div>
                ) : (
                  <div key={row.user_id} onClick={() => router.push(`/student/profile/${row.user_id}`)} className="flex items-center justify-between p-5 px-10 opacity-30 hover:opacity-50 transition-opacity bg-[#080808]/20 cursor-pointer group">
                    <div className="flex items-center gap-8">
                      <span className="text-sm font-black font-label italic w-6 text-center">{row.rank}</span>
                      <div className="w-10 h-10 rounded-full border border-[#222222]/50 bg-[#1a1a1a] flex items-center justify-center overflow-hidden flex-shrink-0">
                        <img 
                          src={row.avatar_url || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(row.full_name)}`} 
                          alt="Avatar" 
                          className="w-full h-full object-cover" 
                          onError={(e) => { e.currentTarget.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(row.full_name)}`; }}
                        />
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-semibold tracking-tight">{row.full_name.toUpperCase().replace(/_/g, " ")}</span>
                        {row.rank_name && (
                          <span className={`text-[0.55rem] font-black px-2 py-0.5 rounded-full border uppercase tracking-widest ${RANK_PILL[row.rank_name] ?? RANK_PILL.Pioneer}`}>
                            {row.rank_name}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-sm font-bold">{(row.cached_xp ?? row.cached_points).toLocaleString()} XP</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ── GLOBAL DIRECTORY TABLE ── */}
      {rest.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-10 border-b border-[#222222]/20 pb-6">
            <div className="flex items-center gap-4">
              <span className="material-symbols-outlined text-slate-500 text-2xl">format_list_numbered</span>
              <h2 className="text-sm font-bold font-label tracking-[0.25em] uppercase text-[#94a3b8]">GLOBAL_DIRECTORY</h2>
            </div>
            <span className="text-[0.7rem] font-black font-label tracking-[0.15em] text-[#94a3b8] uppercase">{leaderboard.length} AMBASSADORS</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#222222]/30">
                  <th className="py-6 px-6 text-[0.7rem] font-bold font-label tracking-[0.2em] text-slate-500 uppercase">Rank</th>
                  <th className="py-6 px-6 text-[0.7rem] font-bold font-label tracking-[0.2em] text-slate-500 uppercase">Student</th>
                  <th className="py-6 px-6 text-[0.7rem] font-bold font-label tracking-[0.2em] text-slate-500 uppercase hidden md:table-cell">College</th>
                  <th className="py-6 px-6 text-[0.7rem] font-bold font-label tracking-[0.2em] text-slate-500 uppercase hidden lg:table-cell">Rank Tier</th>
                  <th className="py-6 px-6 text-[0.7rem] font-bold font-label tracking-[0.2em] text-slate-500 uppercase text-right">XP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222222]/10">
                {rest.map((r) => {
                  const isYou = r.user_id === userId;
                  return (
                    <tr 
                      key={r.user_id} 
                      onClick={() => {
                        if (isYou) {
                          router.push("/student/profile");
                        } else {
                          router.push(`/student/profile/${r.user_id}`);
                        }
                      }}
                      className={`group hover:bg-[#121212]/50 transition-all h-24 cursor-pointer ${isYou ? "bg-primary/5 border-l-2 border-l-primary" : ""}`}
                    >
                      <td className="py-4 px-6">
                        <span className={`text-2xl font-black italic ${isYou ? "text-primary" : "text-slate-600 group-hover:text-primary"} transition-colors`}>{String(r.rank).padStart(2, "0")}</span>
                      </td>
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-5">
                          <div className={`w-12 h-12 rounded-full ${isYou ? "bg-primary/10 border-primary/30" : "bg-[#121212] border-[#222222]/30"} border flex items-center justify-center overflow-hidden flex-shrink-0`}>
                            <img 
                              src={r.avatar_url || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(r.full_name)}`} 
                              alt="Avatar" 
                              className="w-full h-full object-cover" 
                              onError={(e) => { e.currentTarget.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(r.full_name)}`; }}
                            />
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`font-bold text-base tracking-tight ${isYou ? "text-primary" : "group-hover:text-primary"} transition-all`}>
                              {r.full_name.toUpperCase().replace(/_/g, " ")}
                            </span>
                            {isYou && <span className="text-[0.5rem] bg-primary text-black font-black px-2 py-0.5 rounded uppercase tracking-widest">YOU</span>}
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-6 hidden md:table-cell">
                        <span className="text-[0.65rem] text-[#94a3b8] uppercase tracking-[0.15em] font-label font-bold">{r.college_name ?? ""}</span>
                      </td>
                      <td className="py-4 px-6 hidden lg:table-cell">
                        {r.rank_name && (
                          <span className={`text-[0.6rem] font-black px-2.5 py-1 rounded-full border uppercase tracking-widest ${RANK_PILL[r.rank_name] ?? RANK_PILL.Pioneer}`}>
                            {r.rank_name}
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-6 text-right">
                        <span className={`text-base font-black ${isYou ? "text-primary" : "group-hover:text-primary"} transition-colors tracking-tight`}>
                          {(r.cached_xp ?? r.cached_points).toLocaleString()} XP
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Empty state */}
      {leaderboard.length === 0 && !isLoading && (
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <span className="material-symbols-outlined text-4xl text-slate-600">leaderboard</span>
          <p className="text-slate-400 text-lg">No leaderboard data yet.</p>
          <p className="text-slate-500 text-sm">Complete tasks to earn points and climb the ranks!</p>
        </div>
      )}
    </main>
  );
}
