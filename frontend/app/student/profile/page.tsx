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

// ── Shared SVG Ring Component ───────────────────────────────────────────────

function CircularProgress({ value, max, label, sublabel, showRaw = false }: { value: number, max: number, label: string, sublabel: string, showRaw?: boolean }) {
  const percentage = Math.max(0, Math.min(100, (value / (max || 1)) * 100));
  return (
    <div className="flex flex-col items-center">
      <div className="relative w-28 h-28 mb-3">
        <svg className="w-full h-full -rotate-90 transform-gpu" viewBox="0 0 36 36">
          <path className="text-[#1a1a1a]" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeWidth="3" />
          <path 
            className="text-primary drop-shadow-[0_0_5px_rgba(204,255,0,0.5)]" 
            strokeDasharray={`${percentage}, 100`} 
            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" 
            fill="none" 
            stroke="currentColor" 
            strokeWidth="3" 
            strokeLinecap="round" 
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center flex-col shadow-inner rounded-full">
          <span className="font-headline font-black text-2xl text-white drop-shadow-md">
            {showRaw ? value : value.toLocaleString()}
          </span>
        </div>
      </div>
      <p className="text-[10px] font-bold tracking-widest text-[#f5f6f8] uppercase mb-0.5">{label}</p>
      <p className="text-[8px] font-medium tracking-widest text-[#64748b] uppercase">{sublabel}</p>
    </div>
  );
}

// ── Rank Ladder Modal ───────────────────────────────────────────────────────

function RankLadderModal({ currentXP, currentRank, onClose }: { currentXP: number; currentRank: string; onClose: () => void }) {
  const currentIdx = RANKS.findIndex((r) => r.name === currentRank);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div className="relative w-full max-w-md bg-[#111111] border border-[#2a2a2a] rounded-3xl p-6 shadow-[0_0_60px_rgba(0,0,0,0.8)]" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} className="absolute top-4 right-4 w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white transition-colors">
          <span className="material-symbols-outlined text-lg leading-none">close</span>
        </button>
        <div className="mb-6">
          <p className="font-label text-[10px] uppercase tracking-[0.3em] text-primary/70 mb-1">Rank System</p>
          <h2 className="font-headline font-black text-2xl tracking-tight">Rank Progression</h2>
          <p className="text-slate-500 text-xs mt-1">Ranks are based on total XP earned — spending points never affects your rank.</p>
        </div>
        <div className="space-y-2">
          {RANKS.map((rank, idx) => {
            const isCurrent = rank.name === currentRank;
            const isUnlocked = idx <= currentIdx;
            const isNext = idx === currentIdx + 1;

            let progressPct = 0;
            if (isCurrent) {
              const nextMinXP = RANKS[idx + 1]?.minXP ?? rank.minXP;
              const range = nextMinXP - rank.minXP;
              progressPct = range > 0 ? Math.min(100, Math.round(((currentXP - rank.minXP) / range) * 100)) : 100;
            } else if (isUnlocked) {
              progressPct = 100;
            }

            const xpNeeded = isNext ? rank.minXP - currentXP : 0;

            return (
              <div key={rank.name} className={`relative rounded-2xl border p-4 transition-all ${isCurrent ? `${rank.bg} ${rank.border} ${rank.glow}` : isUnlocked ? "bg-white/[0.03] border-white/10" : "bg-[#0d0d0d] border-[#1a1a1a] opacity-50"}`}>
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border ${isUnlocked ? `${rank.bg} ${rank.border}` : "bg-white/5 border-white/5"}`}>
                    <span className={`material-symbols-outlined text-xl leading-none ${isUnlocked ? rank.color : "text-slate-600"}`}>
                      {isUnlocked ? rank.icon : "lock"}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className={`font-headline font-black text-sm leading-none ${isCurrent ? rank.color : isUnlocked ? "text-slate-200" : "text-slate-600"}`}>
                        {rank.name.toUpperCase()}
                      </p>
                      {isCurrent && <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest border ${rank.bg} ${rank.border} ${rank.color}`}>You are here</span>}
                      {isNext && <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest bg-primary/10 border border-primary/20 text-primary">Next rank</span>}
                    </div>
                    <p className="text-[10px] text-slate-600 font-label mt-0.5">
                      {rank.minXP === 0 ? "Starting rank" : `${rank.minXP.toLocaleString()} XP required`}
                    </p>
                    {isCurrent && RANKS[idx + 1] && (
                      <div className="mt-2">
                        <div className="flex justify-between text-[9px] font-label text-slate-500 mb-1">
                          <span>{currentXP.toLocaleString()} XP</span>
                          <span>{RANKS[idx + 1].minXP.toLocaleString()} XP</span>
                        </div>
                        <div className="h-1.5 w-full bg-black/40 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full bg-primary shadow-[0_0_8px_rgba(204,255,0,0.5)] transition-all duration-700`} style={{ width: `${progressPct}%` }} />
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex-shrink-0">
                    {isUnlocked && !isCurrent ? (
                      <span className="material-symbols-outlined text-emerald-500 text-xl leading-none">check_circle</span>
                    ) : isNext ? (
                      <p className="text-[10px] text-right font-label text-slate-500 leading-tight">{xpNeeded.toLocaleString()}<br /><span className="text-[8px]">XP away</span></p>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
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

  // Mock timeline activity for aesthetic purposes based on inspiration
  const RECENT_ACTIVITY = [
    { text: "Completed Ambassdor Onboarding", pts: "+150 XP", time: "2 hours ago", type: "add" },
    { text: "Attended Welcome Webinar", pts: "+100 XP", time: "4 hours ago", type: "add" },
    { text: "Redeemed Points for Swag", pts: "-50 Points", time: "Yesterday", type: "sub" },
  ];

  return (
    <>
      <svg width="0" height="0" className="hidden">
        <defs>
          <filter id="neonGlow">
            <feGaussianBlur stdDeviation="2.5" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ccff00" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#ccff00" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      {/* Rank Ladder Modal */}
      {showRankModal && (
        <RankLadderModal currentXP={totalXP} currentRank={rankName} onClose={() => setShowRankModal(false)} />
      )}

      <main className="p-4 md:p-8 min-w-0 mx-auto max-w-screen-2xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full">
          
          {/* ─────────────────────────────────────────────────────────────
              COLUMN 1: IDENTITY & PROGRESSION (lg:col-span-3)
              ───────────────────────────────────────────────────────────── */}
          <div className="lg:col-span-3 flex flex-col gap-6">
            
            <div className="bg-[#121212] border border-[#222222] rounded-[1.5rem] p-6 lg:p-8 flex flex-col h-full relative overflow-hidden shadow-2xl">
              <div className="absolute inset-0 bg-primary/5 blur-[80px] pointer-events-none" />
              
              <div className="relative z-10 flex flex-col items-center text-center pt-4">
                <div className="w-28 h-28 md:w-36 md:h-36 rounded-full border-[3px] border-primary p-2 mb-4 relative drop-shadow-[0_0_15px_rgba(204,255,0,0.4)]">
                  <div className="w-full h-full rounded-full bg-black border border-[#222] flex items-center justify-center relative overflow-hidden">
                     <span className="material-symbols-outlined text-[#64748b] text-6xl">person</span>
                  </div>
                  <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 px-4 py-1 bg-[#1a1a1a] border border-[#333] rounded-full text-[10px] font-black uppercase text-white shadow-xl whitespace-nowrap tracking-wider cursor-pointer hover:bg-white hover:text-black transition-colors" onClick={() => setShowRankModal(true)}>
                    {rankName}
                  </div>
                </div>
                
                <h2 className="font-headline font-black text-2xl text-white mt-4">{fullName}</h2>
                <p className="text-[#64748b] text-sm mt-1">{email}</p>
              </div>

              {/* Glowing Line Chart */}
              <div className="mt-8 relative z-10 w-full cursor-pointer group" onClick={() => setShowRankModal(true)}>
                <div className="flex justify-between items-center px-1 mb-2">
                  <span className={`text-[10px] font-bold uppercase tracking-widest ${rankStyle.text}`}>{rankName}</span>
                  <span className="text-[10px] font-bold text-[#64748b] uppercase tracking-widest">{nextRank || 'Advocate'}</span>
                </div>
                
                <div className="w-full h-32 relative rounded-xl border border-white/5 bg-[#0a0a0a] overflow-hidden flex items-end mb-4 group-hover:border-primary/30 transition-colors">
                  <svg viewBox="0 0 100 40" className="w-full h-full preserve-3d" preserveAspectRatio="none">
                    <path d="M-5,35 Q15,30 30,20 T60,15 T85,10 T105,5" fill="none" stroke="#ccff00" strokeWidth="2" filter="url(#neonGlow)" />
                    <path d="M-5,35 Q15,30 30,20 T60,15 T85,10 T105,5 L105,45 L-5,45 Z" fill="url(#chartGradient)" />
                    {/* Simulated current progress dot */}
                    <circle cx={Math.max(10, xpProgress)} cy={35 - (xpProgress/100)*30} r="3" fill="#ccff00" filter="url(#neonGlow)" />
                    <circle cx={Math.max(10, xpProgress)} cy={35 - (xpProgress/100)*30} r="1.5" fill="#000" />
                  </svg>
                </div>
                
                <div className="w-full bg-[#1e1e1e] rounded-full h-[6px] overflow-hidden shadow-inner">
                  <div className="bg-primary h-full rounded-full shadow-[0_0_10px_rgba(204,255,0,0.8)]" style={{ width: `${xpProgress}%` }} />
                </div>
                <p className="text-center text-[9px] text-[#64748b] mt-3 tracking-widest font-label uppercase">
                  {nextRank ? `${xpToNext.toLocaleString()} XP until ${nextRank}` : "MAX RANK REACHED 🏆"}
                </p>
              </div>
            </div>

          </div>

          {/* ─────────────────────────────────────────────────────────────
              COLUMN 2: DASHBOARD CORE (lg:col-span-6)
              ───────────────────────────────────────────────────────────── */}
          <div className="lg:col-span-6 flex flex-col gap-6">
            
            {/* Progress & Achievements Rings */}
            <div className="bg-[#121212] border border-[#222222] rounded-[1.5rem] p-6 lg:p-8 flex flex-col shadow-xl">
              <h3 className="font-headline font-bold text-sm tracking-widest uppercase text-white mb-8 border-b border-[#222] pb-4">Progress &amp; Achievements</h3>
              
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 my-auto">
                {/* Ring 1 - Total XP */}
                <CircularProgress 
                  value={totalXP} 
                  max={nextRank ? totalXP + xpToNext : totalXP} 
                  label="Total XP" 
                  sublabel="Never Decreases" 
                />
                {/* Ring 2 - Points */}
                <CircularProgress 
                  value={totalPts} 
                  max={10000} // Dummy max for visual arc
                  label="Points Balance" 
                  sublabel="Spendable" 
                />
                {/* Ring 3 - Tasks Done */}
                <CircularProgress 
                  value={tasksCompleted} 
                  max={50} // Dummy max for visual arc
                  label="Tasks Done" 
                  sublabel="Total Completed"
                  showRaw={true}
                />
              </div>
            </div>

            {/* Global Rank Focus Block */}
            <div className="bg-[#121212] border border-[#222222] rounded-[1.5rem] p-6 relative overflow-hidden flex flex-col items-center justify-center py-12 shadow-xl">
               <div className="absolute inset-0 bg-[#0a0a0a] border border-[#222]" />
               <div className="absolute inset-0 bg-primary/5 blur-[100px] pointer-events-none" />
               
               <div className="border border-[#333] rounded-3xl p-8 relative bg-black/60 backdrop-blur-md w-full max-w-sm text-center transform-gpu shadow-[inset_0_0_40px_rgba(0,0,0,0.5)]">
                  {/* Decorative Tech Corners */}
                  <div className="absolute top-0 left-6 w-8 h-[2px] bg-primary/70" />
                  <div className="absolute top-0 right-6 w-8 h-[2px] bg-primary/70" />
                  <div className="absolute bottom-0 left-6 w-8 h-[2px] bg-primary/70" />
                  <div className="absolute bottom-0 right-6 w-8 h-[2px] bg-primary/70" />
                  <div className="absolute top-6 left-0 w-[2px] h-8 bg-primary/70" />
                  <div className="absolute bottom-6 left-0 w-[2px] h-8 bg-primary/70" />
                  <div className="absolute top-6 right-0 w-[2px] h-8 bg-primary/70" />
                  <div className="absolute bottom-6 right-0 w-[2px] h-8 bg-primary/70" />
                  
                  <p className="font-label text-xs tracking-[0.3em] text-[#64748b] uppercase mb-1">Global Rank</p>
                  <h1 className="font-headline font-black text-6xl md:text-7xl text-primary drop-shadow-[0_0_30px_rgba(204,255,0,0.6)] tabular-nums italic">
                    #{globalRank}
                  </h1>
               </div>
            </div>

            {/* Account Details */}
            <div className="bg-[#121212] border border-[#222222] rounded-[1.5rem] p-6 lg:p-8 flex-1 shadow-xl">
              <h3 className="font-headline font-bold text-sm tracking-widest uppercase text-white mb-6 border-b border-[#222] pb-4">Account Details</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                 {[
                   { icon: "badge", label: "Full Name", value: fullName, c: "text-primary bg-primary/10" },
                   { icon: "mail", label: "Email", value: email, c: "text-primary bg-primary/10" },
                   { icon: "school", label: "College", value: college, c: "text-amber-400 bg-amber-400/10" },
                   { icon: "local_fire_department", label: "Streak", value: `${streakDays} Days`, c: "text-emerald-400 bg-emerald-400/10" },
                   { icon: "admin_panel_settings", label: "Role", value: "Campus Ambassador", c: "text-purple-400 bg-purple-400/10" },
                 ].map((item) => (
                   <div key={item.label} className="flex items-center gap-4 bg-[#1a1a1a] border border-[#2a2a2a] p-4 rounded-2xl hover:border-[#444] transition-colors cursor-default">
                     <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.c}`}>
                       <span className="material-symbols-outlined text-xl">{item.icon}</span>
                     </div>
                     <div className="flex-1 min-w-0">
                       <p className="text-[9px] text-[#64748b] uppercase tracking-widest font-bold font-label mb-0.5">{item.label}</p>
                       <p className="text-xs text-white font-bold truncate">{item.value}</p>
                     </div>
                   </div>
                 ))}
              </div>
            </div>

          </div>

          {/* ─────────────────────────────────────────────────────────────
              COLUMN 3: METRICS & ACTIVITY (lg:col-span-3)
              ───────────────────────────────────────────────────────────── */}
          <div className="lg:col-span-3 flex flex-col gap-6">
            
            {/* Recent Activity Timeline */}
            <div className="bg-[#121212] border border-[#222222] rounded-[1.5rem] p-6 lg:p-8 flex-1 min-h-[300px] shadow-xl">
               <h3 className="font-headline font-bold text-sm tracking-widest uppercase text-white mb-8 border-b border-[#222] pb-4">Recent Activity</h3>
               
               <div className="relative pl-[18px] space-y-7 h-full text-left">
                  {RECENT_ACTIVITY.map((act, i) => {
                    const isLast = i === RECENT_ACTIVITY.length - 1;
                    return (
                      <div key={i} className="relative">
                         {/* Timeline Line connecting to next element */}
                         {!isLast && (
                            <div className="absolute -left-[18.5px] top-4 w-px bg-[#333]" style={{ bottom: "-28px" }} />
                         )}
                         
                         {/* Timeline Dot */}
                         <div className="absolute -left-[24px] top-1.5 w-[11px] h-[11px] rounded-full bg-[#121212] flex items-center justify-center border-2 border-[#555]">
                           <div className={`w-[5px] h-[5px] rounded-full ${act.type === 'add' ? 'bg-primary shadow-[0_0_8px_rgba(204,255,0,0.8)]' : 'bg-[#64748b]'}`} />
                         </div>
                         
                         <p className="text-xs text-white font-bold pr-16 leading-tight">{act.text}</p>
                         <p className="text-[10px] text-[#64748b] mt-1 font-label uppercase tracking-wider">{act.time}</p>
                         <span className={`absolute right-0 top-0 text-[10px] font-black tracking-wider ${act.type === 'add' ? 'text-primary' : 'text-rose-500'}`}>
                           {act.pts}
                         </span>
                      </div>
                    );
                  })}
               </div>
            </div>

            {/* Skills Radar Chart */}
            <div className="bg-[#121212] border border-[#222222] rounded-[1.5rem] p-6 lg:p-8 flex-1 min-h-[300px] flex flex-col shadow-xl">
               <h3 className="font-headline font-bold text-sm tracking-widest uppercase text-white mb-6 border-b border-[#222] pb-4">Skills Radar</h3>
               
               <div className="flex-1 relative w-full h-full min-h-[220px] flex items-center justify-center pointer-events-none mt-2">
                 <svg className="w-full h-full max-w-[220px] max-h-[220px] overflow-visible" viewBox="0 0 100 100">
                    {/* Pentagon base grids */}
                    <polygon points="50,10 90,39 75,85 25,85 10,39" fill="none" stroke="#222" strokeWidth="1" />
                    <polygon points="50,25 75,43 65,71 35,71 25,43" fill="none" stroke="#222" strokeWidth="1" />
                    <polygon points="50,40 60,47 55,57 45,57 40,47" fill="none" stroke="#222" strokeWidth="1" />
                    
                    {/* Axis Lines */}
                    <line x1="50" y1="50" x2="50" y2="10" stroke="#333" strokeWidth="1" />
                    <line x1="50" y1="50" x2="90" y2="39" stroke="#333" strokeWidth="1" />
                    <line x1="50" y1="50" x2="75" y2="85" stroke="#333" strokeWidth="1" />
                    <line x1="50" y1="50" x2="25" y2="85" stroke="#333" strokeWidth="1" />
                    <line x1="50" y1="50" x2="10" y2="39" stroke="#333" strokeWidth="1" />
                    
                    {/* Data Polygon */}
                    <polygon 
                      points="50,18 75,40 68,75 30,78 15,48" 
                      fill="rgba(204,255,0,0.15)" 
                      stroke="#ccff00" 
                      strokeWidth="1.5" 
                      filter="url(#neonGlow)" 
                    />
                    
                    {/* Data Vertices */}
                    <circle cx="50" cy="18" r="2.5" fill="#ccff00" />
                    <circle cx="75" cy="40" r="2.5" fill="#ccff00" />
                    <circle cx="68" cy="75" r="2.5" fill="#ccff00" />
                    <circle cx="30" cy="78" r="2.5" fill="#ccff00" />
                    <circle cx="15" cy="48" r="2.5" fill="#ccff00" />
                 </svg>
                 
                 {/* CSS Labels mapped roughly to axes */}
                 <span className="absolute top-0 text-[10px] text-white/80 font-bold uppercase tracking-wider">Coding</span>
                 <span className="absolute right-0 top-[35%] text-[10px] text-white/80 font-bold uppercase tracking-wider">Leadership</span>
                 <span className="absolute right-4 bottom-0 text-[10px] text-white/80 font-bold uppercase tracking-wider">Comms</span>
                 <span className="absolute left-0 bottom-0 text-[10px] text-white/80 font-bold uppercase tracking-wider">Problem Solv</span>
                 <span className="absolute left-0 top-[35%] text-[10px] text-white/80 font-bold uppercase tracking-wider">Teamwork</span>
               </div>
            </div>

          </div>

        </div>
      </main>
    </>
  );
}
