"use client";

import { useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/authStore";
import {
  usePublicUserProfile,
  usePublicUserStats,
  usePublicXPHistory,
  usePublicSkillsRadar,
  useFollowStats,
  useIsConnected,
  useMyFollowRequest,
  useSendFollowRequest,
  useRemoveConnection,
} from "@/hooks/useSupabase";
import { RANKS, RANK_STYLES, RankLadderModal } from "@/components/student/RankLadderModal";
import { FollowListModal } from "@/components/student/FollowListModal";
import { useState } from "react";

function ConnectionButton({ targetUserId }: { targetUserId: string }) {
  const { data: isConnected, isLoading: loadingConnected } = useIsConnected(targetUserId);
  const { data: myRequest, isLoading: loadingReq } = useMyFollowRequest(targetUserId);
  const sendRequest = useSendFollowRequest();
  const removeConn = useRemoveConnection();

  if (loadingConnected || loadingReq) {
    return <button disabled className="px-6 py-2 rounded-full bg-[#222] text-[#64748b] text-xs font-bold uppercase tracking-widest cursor-wait">Loading...</button>;
  }

  if (isConnected) {
    return (
      <button 
        onClick={() => {
          if (confirm("Are you sure you want to unfollow this user?")) {
            removeConn.mutate(targetUserId);
          }
        }}
        disabled={removeConn.isPending}
        className="px-6 py-2 rounded-full border border-red-500/50 text-red-500 text-xs font-bold uppercase tracking-widest bg-red-500/10 hover:bg-red-500/20 transition-all flex items-center gap-2"
        title="Disconnect"
      >
        <span className="material-symbols-outlined text-sm">person_remove</span>
        Connected
      </button>
    );
  }

  if (myRequest) {
    if (myRequest.status === "pending") {
      return (
        <button 
          onClick={() => {
            if (confirm("Cancel pending request?")) {
              removeConn.mutate(targetUserId);
            }
          }}
          disabled={removeConn.isPending}
          className="px-6 py-2 rounded-full border border-[#444] text-[#94a3b8] text-xs font-bold uppercase tracking-widest bg-[#1a1a1a] hover:bg-red-500/10 hover:text-red-500 hover:border-red-500/50 transition-all"
        >
          Request Pending
        </button>
      );
    }
  }

  return (
    <button
      onClick={() => sendRequest.mutate(targetUserId)}
      disabled={sendRequest.isPending}
      className="px-6 py-2 rounded-full bg-primary text-black text-xs font-bold uppercase tracking-widest hover:brightness-110 transition-all flex items-center gap-2"
    >
      <span className="material-symbols-outlined text-sm">person_add</span>
      Connect
    </button>
  );
}

function MessageButton({ targetUserId, targetName, targetAvatar }: { targetUserId: string; targetName: string; targetAvatar?: string }) {
  const router = useRouter();
  const { data: isConnected, isLoading } = useIsConnected(targetUserId);

  // Only show after loading is done and users are mutually connected
  if (isLoading || !isConnected) return null;

  const params = new URLSearchParams({
    chat: targetUserId,
    name: targetName,
    ...(targetAvatar ? { avatar: targetAvatar } : {}),
  });

  return (
    <button
      onClick={() => router.push(`/student/notifications?${params.toString()}`)}
      className="px-6 py-2 rounded-full border border-primary/40 text-primary text-xs font-bold uppercase tracking-widest bg-primary/10 hover:bg-primary/20 transition-all flex items-center gap-2"
    >
      <span className="material-symbols-outlined text-sm">chat</span>
      Message
    </button>
  );
}

function CircularProgress({ value, max, label, sublabel, showRaw = false }: { value: number; max: number; label: string; sublabel: string; showRaw?: boolean }) {
  const pct = Math.max(0, Math.min(100, (value / (max || 1)) * 100));
  return (
    <div className="flex flex-col items-center">
      <div className="relative w-28 h-28 mb-3">
        <svg className="w-full h-full -rotate-90 transform-gpu" viewBox="0 0 36 36">
          <path className="text-[#1a1a1a]" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeWidth="3" />
          <path className="text-primary drop-shadow-[0_0_5px_rgba(204,255,0,0.5)]" strokeDasharray={`${pct}, 100`} d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center flex-col shadow-inner rounded-full">
          <span className="font-headline font-black text-2xl text-white drop-shadow-md">{showRaw ? value : value.toLocaleString()}</span>
        </div>
      </div>
      <p className="text-[10px] font-bold tracking-widest text-[#f5f6f8] uppercase mb-0.5">{label}</p>
      <p className="text-[8px] font-medium tracking-widest text-[#64748b] uppercase">{sublabel}</p>
    </div>
  );
}

const RANK_COLORS: Record<string, string> = { Pioneer: "#ccff00", Advocate: "#ccff00", Vanguard: "#38bdf8", Elite: "#c084fc", Visionary: "#fbbf24" };
const CHART_SVG_W = 400, CHART_SVG_H = 160, CHART_PAD_L = 36, CHART_PAD_R = 8, CHART_PAD_T = 8, CHART_PAD_B = 20;
const CHART_PLOT_W = CHART_SVG_W - CHART_PAD_L - CHART_PAD_R;
const CHART_PLOT_H = CHART_SVG_H - CHART_PAD_T - CHART_PAD_B;

export default function PublicProfilePage() {
  const params = useParams();
  const userId = typeof params?.userId === "string" ? params.userId : Array.isArray(params?.userId) ? params.userId[0] : "";
  const myId = useAuthStore((s) => s.userId);
  const [showRankModal, setShowRankModal] = useState(false);
  const [followModalConfig, setFollowModalConfig] = useState<{ isOpen: boolean; type: "followers" | "following" }>({
    isOpen: false,
    type: "followers",
  });

  const { data: user } = usePublicUserProfile(userId);
  const { data: stats } = usePublicUserStats(userId);
  const { data: xpHistory = [] } = usePublicXPHistory(userId);
  const { data: skillsData } = usePublicSkillsRadar(userId);
  const { data: followStats } = useFollowStats(userId);

  const fullName       = user?.full_name ?? "—";
  const college        = user?.college?.name ?? "—";
  const rankName       = stats?.level?.rank_name ?? "Pioneer";
  const nextRank       = stats?.level?.next_rank_name ?? null;
  const totalXP        = stats?.cached_xp ?? 0;
  const xpProgress     = stats?.level?.progress_pct ?? 0;
  const xpToNext       = stats?.level?.xp_to_next ?? 0;
  const globalRank     = stats?.rank?.rank ?? "—";
  const tasksCompleted = stats?.tasks_completed ?? 0;
  const tasksEnrolled  = stats?.tasks_enrolled ?? 0;
  const streakDays     = stats?.streak_days ?? 0;
  const badgeCount     = stats?.badge_count ?? 0;
  const rankStyle      = RANK_STYLES[rankName] ?? RANK_STYLES.Pioneer;
  const isOwnProfile   = myId === userId;

  const cumulativePoints = useMemo(() => {
    let running = 0;
    return xpHistory.map((ev) => { running += ev.amount; return { xp: running, created_at: ev.created_at, description: ev.description, amount: ev.amount }; });
  }, [xpHistory]);

  const hasChartData = cumulativePoints.length > 0;
  const chartCurrentXP = hasChartData ? cumulativePoints[cumulativePoints.length - 1].xp : totalXP;
  const chartNextRankXP = RANKS.find(r => r.minXP > chartCurrentXP)?.minXP ?? chartCurrentXP;
  const chartMaxY = Math.max(chartNextRankXP, chartCurrentXP * 1.15, 500);
  const chartToSvgY = (xp: number) => CHART_PAD_T + CHART_PLOT_H - (xp / chartMaxY) * CHART_PLOT_H;
  const chartToSvgX = (i: number, total: number) => CHART_PAD_L + (total <= 1 ? CHART_PLOT_W : (i / (total - 1)) * CHART_PLOT_W);
  const chartAllPoints = [{ xp: 0 }, ...cumulativePoints.map(p => ({ xp: p.xp }))];
  const chartSvgCoords = chartAllPoints.map((pt, i) => ({ x: chartToSvgX(i, chartAllPoints.length), y: chartToSvgY(pt.xp) }));
  const chartLinePoints = chartSvgCoords.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const chartFillPoints = chartLinePoints + ` ${(CHART_PAD_L + CHART_PLOT_W).toFixed(1)},${(CHART_PAD_T + CHART_PLOT_H).toFixed(1)} ${CHART_PAD_L.toFixed(1)},${(CHART_PAD_T + CHART_PLOT_H).toFixed(1)}`;
  const chartYTicks = [0, 0.25, 0.5, 0.75, 1].map(f => Math.round(f * chartMaxY));
  const chartVisibleRanks = RANKS.filter(r => r.minXP > 0 && r.minXP <= chartMaxY);
  const chartCurrentRankObj = [...RANKS].reverse().find(r => chartCurrentXP >= r.minXP) ?? RANKS[0];

  const MILESTONES = [
    { label: "10+ Tasks", icon: "task_alt", met: tasksCompleted >= 10 },
    { label: "20+ Tasks", icon: "military_tech", met: tasksCompleted >= 20 },
    { label: "50+ Tasks", icon: "emoji_events", met: tasksCompleted >= 50 },
    { label: `${badgeCount} Badge${badgeCount !== 1 ? "s" : ""}`, icon: "workspace_premium", met: badgeCount > 0 },
    { label: `${streakDays}d Streak`, icon: "local_fire_department", met: streakDays >= 3 },
  ];

  if (!userId) return <main className="p-8 text-[#64748b]">Invalid profile link.</main>;

  return (
    <>
      <svg width="0" height="0" className="hidden">
        <defs>
          <filter id="neonGlow"><feGaussianBlur stdDeviation="2.5" result="coloredBlur" /><feMerge><feMergeNode in="coloredBlur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ccff00" stopOpacity="0.12" /><stop offset="100%" stopColor="#ccff00" stopOpacity="0" /></linearGradient>
        </defs>
      </svg>

      {showRankModal && <RankLadderModal currentXP={totalXP} currentRank={rankName} onClose={() => setShowRankModal(false)} />}
      {followModalConfig.isOpen && (
        <FollowListModal
          userId={userId}
          type={followModalConfig.type}
          onClose={() => setFollowModalConfig(prev => ({ ...prev, isOpen: false }))}
        />
      )}

      <main className="p-4 md:p-8 min-w-0 mx-auto max-w-screen-2xl">
        {isOwnProfile && (
          <div className="mb-4 flex items-center gap-2 text-[10px] font-label uppercase tracking-widest text-[#64748b]">
            <span className="material-symbols-outlined text-sm text-primary">visibility</span>
            This is your public profile — visible to all users
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full">

          {/* COL 1 — IDENTITY */}
          <div className="lg:col-span-3 flex flex-col gap-6">
            <div className="bg-[#121212] border border-[#222222] rounded-[1.5rem] p-6 lg:p-8 flex flex-col h-full relative overflow-hidden shadow-2xl">
              <div className="absolute inset-0 bg-primary/5 blur-[80px] pointer-events-none" />
              <div className="relative z-10 flex flex-col items-center text-center pt-4">
                <div className="w-28 h-28 md:w-36 md:h-36 rounded-full border-[3px] border-primary p-2 mb-4 relative drop-shadow-[0_0_15px_rgba(204,255,0,0.4)]">
                  <div className="w-full h-full rounded-full bg-black border border-[#222] flex items-center justify-center relative overflow-hidden">
                    {user?.avatar_url
                      ? <img src={user.avatar_url} alt={fullName} className="w-full h-full object-cover rounded-full" />
                      : <span className="material-symbols-outlined text-[#64748b] text-6xl">person</span>}
                  </div>
                  <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 px-4 py-1 bg-[#1a1a1a] border border-[#333] rounded-full text-[10px] font-black uppercase text-white shadow-xl whitespace-nowrap tracking-wider cursor-pointer hover:bg-white hover:text-black transition-colors" onClick={() => setShowRankModal(true)}>
                    {rankName}
                  </div>
                </div>
                <h2 className="font-headline font-black text-2xl text-white mt-4">{fullName}</h2>
                <p className="text-[#64748b] text-sm mt-1">{college}</p>
                
                <div className="flex items-center gap-6 mt-4 mb-2 border-t border-[#222] pt-4 w-full justify-center">
                  <button 
                    onClick={() => setFollowModalConfig({ isOpen: true, type: "followers" })}
                    className="text-center group hover:opacity-80 transition-opacity"
                  >
                    <p className="text-xl font-black text-white leading-none group-hover:text-primary transition-colors">{followStats?.followers ?? 0}</p>
                    <p className="text-[9px] font-label text-[#64748b] uppercase tracking-widest mt-1">Followers</p>
                  </button>
                  <div className="w-px h-8 bg-[#222]" />
                  <button 
                    onClick={() => setFollowModalConfig({ isOpen: true, type: "following" })}
                    className="text-center group hover:opacity-80 transition-opacity"
                  >
                    <p className="text-xl font-black text-white leading-none group-hover:text-primary transition-colors">{followStats?.following ?? 0}</p>
                    <p className="text-[9px] font-label text-[#64748b] uppercase tracking-widest mt-1">Following</p>
                  </button>
                </div>

                {!isOwnProfile && (
                  <div className="mt-4 w-full flex flex-col items-center gap-2">
                    <ConnectionButton targetUserId={userId} />
                    <MessageButton
                      targetUserId={userId}
                      targetName={fullName}
                      targetAvatar={user?.avatar_url ?? undefined}
                    />
                  </div>
                )}
              </div>

              {/* Global Rank */}
              <div className="mt-8 relative z-10 w-full">
                <div className="relative rounded-2xl border border-[#2a2a2a] bg-[#0d0d0d] p-5 flex flex-col items-center gap-1 overflow-hidden">
                  <div className="absolute inset-0 bg-primary/[0.04] blur-[40px] pointer-events-none" />
                  <div className="absolute top-0 left-4 w-6 h-[1.5px] bg-primary/60" /><div className="absolute top-0 right-4 w-6 h-[1.5px] bg-primary/60" />
                  <div className="absolute bottom-0 left-4 w-6 h-[1.5px] bg-primary/60" /><div className="absolute bottom-0 right-4 w-6 h-[1.5px] bg-primary/60" />
                  <p className="text-[9px] font-label tracking-[0.3em] text-[#64748b] uppercase">Global Rank</p>
                  <p className="font-headline font-black text-4xl text-primary drop-shadow-[0_0_20px_rgba(204,255,0,0.55)] tabular-nums italic leading-none">#{globalRank}</p>
                  <p className="text-[9px] font-label tracking-widest text-[#64748b] uppercase mt-1">Among all students</p>
                </div>
              </div>

              {/* Milestones */}
              <div className="mt-6 relative z-10 w-full">
                <p className="text-[9px] font-label tracking-[0.3em] text-[#64748b] uppercase mb-3">Milestones</p>
                <div className="flex flex-col gap-2">
                  {MILESTONES.map((m) => (
                    <div key={m.label} className={`flex items-center gap-3 px-3 py-2 rounded-xl border transition-colors ${m.met ? "border-primary/30 bg-primary/5" : "border-[#222] bg-[#0d0d0d] opacity-40"}`}>
                      <span className={`material-symbols-outlined text-lg ${m.met ? "text-primary" : "text-[#444]"}`}>{m.icon}</span>
                      <span className={`text-[11px] font-bold tracking-wider uppercase ${m.met ? "text-white" : "text-[#555]"}`}>{m.label}</span>
                      {m.met && <span className="ml-auto material-symbols-outlined text-primary text-sm">check_circle</span>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* COL 2 — DASHBOARD CORE */}
          <div className="lg:col-span-6 flex flex-col gap-6">
            {/* Progress rings — XP + Tasks only, no Points Balance */}
            <div className="bg-[#121212] border border-[#222222] rounded-[1.5rem] p-6 lg:p-8 flex flex-col shadow-xl">
              <h3 className="font-headline font-bold text-sm tracking-widest uppercase text-white mb-8 border-b border-[#222] pb-4">Progress &amp; Achievements</h3>
              <div className="grid grid-cols-2 gap-6 my-auto max-w-xs mx-auto w-full">
                <CircularProgress value={totalXP} max={nextRank ? totalXP + xpToNext : totalXP} label="Total XP" sublabel="Never Decreases" />
                <CircularProgress value={tasksCompleted} max={50} label="Tasks Done" sublabel="Total Completed" showRaw={true} />
              </div>
            </div>

            {/* XP Chart */}
            <div className="bg-[#121212] border border-[#222222] rounded-[1.5rem] p-6 lg:p-8 relative overflow-hidden shadow-xl cursor-pointer group" onClick={() => setShowRankModal(true)}>
              <div className="absolute inset-0 bg-primary/[0.03] blur-[80px] pointer-events-none" />
              <div className="relative z-10 flex items-center justify-between mb-1">
                <h3 className="font-headline font-bold text-sm tracking-widest uppercase text-white">XP Progression</h3>
                <span className="text-[10px] font-label tracking-widest text-[#64748b] uppercase group-hover:text-primary transition-colors">View rank ladder →</span>
              </div>
              <div className="flex justify-between items-center mb-4 relative z-10">
                <span className={`text-[10px] font-bold uppercase tracking-widest ${rankStyle.text}`}>{rankName}</span>
                <span className="text-[10px] font-bold text-[#64748b] uppercase tracking-widest">{nextRank ?? "MAX RANK"}</span>
              </div>
              <div className="relative z-10 w-full rounded-2xl border border-primary/10 bg-[#0a0a0a] overflow-visible group-hover:border-primary/25 transition-colors" style={{ height: "280px" }}>
                <svg viewBox={`0 0 ${CHART_SVG_W} ${CHART_SVG_H}`} className="w-full h-full overflow-visible" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="dynXpFill2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={RANK_COLORS[chartCurrentRankObj.name]} stopOpacity="0.25" /><stop offset="100%" stopColor={RANK_COLORS[chartCurrentRankObj.name]} stopOpacity="0" /></linearGradient>
                  </defs>
                  {chartYTicks.map(tick => <line key={tick} x1={CHART_PAD_L} y1={chartToSvgY(tick)} x2={CHART_SVG_W - CHART_PAD_R} y2={chartToSvgY(tick)} stroke="#1e1e1e" strokeWidth="1" />)}
                  {chartVisibleRanks.map(rank => (
                    <g key={rank.name}>
                      <line x1={CHART_PAD_L} y1={chartToSvgY(rank.minXP)} x2={CHART_SVG_W - CHART_PAD_R} y2={chartToSvgY(rank.minXP)} stroke={RANK_COLORS[rank.name]} strokeWidth="0.8" strokeDasharray="3,3" opacity="0.5" />
                      <text x={CHART_SVG_W - CHART_PAD_R - 2} y={chartToSvgY(rank.minXP) - 2} textAnchor="end" fontSize="5" fill={RANK_COLORS[rank.name]} opacity="0.8" fontFamily="monospace">{rank.name.toUpperCase()}</text>
                    </g>
                  ))}
                  {chartYTicks.map(tick => <text key={tick} x={CHART_PAD_L - 3} y={chartToSvgY(tick) + 2} textAnchor="end" fontSize="5.5" fill="#444" fontFamily="monospace">{tick >= 1000 ? `${(tick / 1000).toFixed(tick % 1000 === 0 ? 0 : 1)}k` : tick}</text>)}
                  {hasChartData ? (
                    <>
                      <polygon points={chartFillPoints} fill="url(#dynXpFill2)" />
                      <polyline points={chartLinePoints} fill="none" stroke={RANK_COLORS[chartCurrentRankObj.name]} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" filter="url(#neonGlow)" />
                      {chartSvgCoords.length > 0 && (() => { const last = chartSvgCoords[chartSvgCoords.length - 1]; return (<g><circle cx={last.x} cy={last.y} r="7" fill={RANK_COLORS[chartCurrentRankObj.name]} fillOpacity="0.12" /><circle cx={last.x} cy={last.y} r="4" fill={RANK_COLORS[chartCurrentRankObj.name]} /><circle cx={last.x} cy={last.y} r="1.8" fill="#000" /></g>); })()}
                    </>
                  ) : <text x={CHART_SVG_W / 2} y={CHART_SVG_H / 2} textAnchor="middle" fontSize="8" fill="#444" fontFamily="monospace">No XP history yet</text>}
                </svg>
              </div>
              <div className="mt-5 relative z-10">
                {nextRank ? (
                  <div className="flex items-center gap-4">
                    <div className="flex-shrink-0 text-right"><p className="text-[9px] font-label tracking-[0.25em] text-[#64748b] uppercase leading-none mb-0.5">Until</p><p className={`text-[11px] font-black uppercase tracking-widest leading-none ${rankStyle.text}`}>{nextRank}</p></div>
                    <div className="flex-1 relative"><div className="w-full bg-[#1a1a1a] rounded-full h-[6px] overflow-hidden border border-[#2a2a2a]"><div className="h-full rounded-full transition-all duration-700" style={{ width: `${xpProgress}%`, background: `linear-gradient(90deg, #ccff00cc, #ccff00)`, boxShadow: "0 0 14px rgba(204,255,0,0.7)" }} /></div></div>
                    <div className="flex-shrink-0 flex items-baseline gap-1"><span className="font-headline font-black text-lg text-primary drop-shadow-[0_0_8px_rgba(204,255,0,0.6)] leading-none tabular-nums">{xpToNext.toLocaleString()}</span><span className="text-[9px] font-label tracking-widest text-[#64748b] uppercase">XP</span></div>
                  </div>
                ) : <p className="text-center text-[10px] font-label font-bold tracking-widest text-primary uppercase drop-shadow-[0_0_8px_rgba(204,255,0,0.5)]">✦ MAX RANK REACHED ✦</p>}
              </div>
            </div>

            {/* Account Details — no email */}
            <div className="bg-[#121212] border border-[#222222] rounded-[1.5rem] p-6 lg:p-8 flex-1 shadow-xl">
              <h3 className="font-headline font-bold text-sm tracking-widest uppercase text-white mb-6 border-b border-[#222] pb-4">Profile Details</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { icon: "badge", label: "Full Name", value: fullName, c: "text-primary bg-primary/10" },
                  { icon: "school", label: "College", value: college, c: "text-amber-400 bg-amber-400/10" },
                  { icon: "local_fire_department", label: "Streak", value: `${streakDays} Days`, c: "text-emerald-400 bg-emerald-400/10" },
                  { icon: "admin_panel_settings", label: "Role", value: "Campus Ambassador", c: "text-purple-400 bg-purple-400/10" },
                ].map((item) => (
                  <div key={item.label} className="flex items-center gap-4 bg-[#1a1a1a] border border-[#2a2a2a] p-4 rounded-2xl hover:border-[#444] transition-colors cursor-default">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.c}`}><span className="material-symbols-outlined text-xl">{item.icon}</span></div>
                    <div className="flex-1 min-w-0"><p className="text-[9px] text-[#64748b] uppercase tracking-widest font-bold font-label mb-0.5">{item.label}</p><p className="text-xs text-white font-bold truncate">{item.value}</p></div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* COL 3 — PUBLIC STATS + SKILLS RADAR */}
          <div className="lg:col-span-3 flex flex-col gap-6">
            {/* Public Stats panel (replaces Recent Activity) */}
            <div className="bg-[#121212] border border-[#222222] rounded-[1.5rem] p-6 lg:p-8 shadow-xl">
              <h3 className="font-headline font-bold text-sm tracking-widest uppercase text-white mb-6 border-b border-[#222] pb-4">Public Stats</h3>
              <div className="flex flex-col gap-4">
                {[
                  { icon: "task_alt", label: "Tasks Completed", value: tasksCompleted, color: "text-primary" },
                  { icon: "assignment", label: "Tasks Enrolled", value: tasksEnrolled, color: "text-sky-400" },
                  { icon: "workspace_premium", label: "Badges Earned", value: badgeCount, color: "text-amber-400" },
                  { icon: "local_fire_department", label: "Day Streak", value: streakDays, color: "text-emerald-400" },
                ].map((s) => (
                  <div key={s.label} className="flex items-center gap-4 bg-[#0d0d0d] border border-[#222] rounded-2xl p-4">
                    <span className={`material-symbols-outlined text-2xl ${s.color}`}>{s.icon}</span>
                    <div className="flex-1"><p className="text-[9px] text-[#64748b] uppercase tracking-widest font-bold font-label">{s.label}</p><p className={`text-xl font-black tabular-nums ${s.color}`}>{s.value}</p></div>
                  </div>
                ))}
              </div>
            </div>

            {/* Skills Radar */}
            <div className="bg-[#121212] border border-[#222222] rounded-[1.5rem] p-6 lg:p-8 flex-1 min-h-[300px] flex flex-col shadow-xl">
              <h3 className="font-headline font-bold text-sm tracking-widest uppercase text-white mb-1 border-b border-[#222] pb-4">Skills Radar</h3>
              <p className="text-[9px] text-[#64748b] font-label uppercase tracking-widest mt-3 mb-4">Based on tasks completed</p>
              {(() => {
                const CX = 165, CY = 160, R = 135;
                const scores = skillsData ?? Array.from({ length: 6 }).map((_, i) => ({ key: `EMPTY_${i}`, label: "-", score: 0 }));
                const angles = scores.map((_, i) => (-90 + i * 60) * (Math.PI / 180));
                const pt = (angle: number, frac: number) => ({ x: CX + R * frac * Math.cos(angle), y: CY + R * frac * Math.sin(angle) });
                const ring = (f: number) => angles.map(a => pt(a, f)).map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
                const maxScore = Math.max(...scores.map(s => s.score), 0.05);
                const anyData = scores.some(s => s.score > 0);
                const dataPolygon = scores.map((s, i) => { const frac = Math.max(0.04, anyData ? (s.score / maxScore) * 0.9 : 0); return pt(angles[i], frac); });
                const dataPoints = dataPolygon.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
                return (
                  <div className="flex-1 flex items-center justify-center relative mt-2 mb-2 min-h-[280px]">
                    <svg viewBox="0 0 320 320" className="w-full h-full overflow-visible">
                      <defs><filter id="radarGlow2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs>
                      {[0.33, 0.66, 1].map(f => <polygon key={f} points={ring(f)} fill="none" stroke="#1e1e1e" strokeWidth={f === 1 ? "1.2" : "0.8"} />)}
                      {angles.map((a, i) => { const outer = pt(a, 1); return <line key={i} x1={CX} y1={CY} x2={outer.x} y2={outer.y} stroke="#1e1e1e" strokeWidth="0.8" />; })}
                      <polygon points={dataPoints} fill="rgba(204,255,0,0.1)" stroke="#ccff00" strokeWidth="1.8" strokeLinejoin="round" filter="url(#radarGlow2)" />
                      {dataPolygon.map((p, i) => { const active = scores[i].score > 0; return (<g key={i}><circle cx={p.x} cy={p.y} r="6" fill="#ccff00" fillOpacity={active ? "0.15" : "0.04"} filter="url(#radarGlow2)" /><circle cx={p.x} cy={p.y} r="3.2" fill={active ? "#ccff00" : "#333"} filter={active ? "url(#radarGlow2)" : undefined} /><circle cx={p.x} cy={p.y} r="1.2" fill="#000" /></g>); })}
                      {scores.map((skill, i) => { const lx = CX + R * 1.15 * Math.cos(angles[i]); const ly = CY + R * 1.15 * Math.sin(angles[i]); const active = skill.score > 0; const lines = skill.label.split("\n"); return (<text key={i} x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="12.5" fontWeight="600" fontFamily="monospace" letterSpacing="0.08em" fill={active ? "#ccff00" : "#64748b"} filter={active ? "url(#radarGlow2)" : undefined}>{lines.map((line, li) => <tspan key={li} x={lx} dy={li === 0 ? (lines.length > 1 ? "-0.6em" : "0") : "1.3em"}>{line.toUpperCase()}</tspan>)}</text>); })}
                    </svg>
                  </div>
                );
              })()}
              {skillsData && (
                <div className="mt-2 grid grid-cols-3 gap-x-3 gap-y-1.5">
                  {skillsData.map((item) => (
                    <div key={item.key} className="flex items-center gap-1.5">
                      <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: item.score > 0 ? "#ccff00" : "#333", boxShadow: item.score > 0 ? "0 0 6px #ccff00" : "none" }} />
                      <span className="text-[8px] font-label uppercase tracking-widest text-[#64748b] truncate">{item.label}</span>
                      <span className="text-[8px] font-black text-primary ml-auto">{Math.round(item.score * 100)}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

        </div>
      </main>
    </>
  );
}


