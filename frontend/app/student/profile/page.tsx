"use client";

import { useState, useMemo } from "react";
import { useCurrentUser, useUserStats, useXPHistory, useSkillsRadar } from "@/hooks/useSupabase";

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

  const { data: xpHistory = [] } = useXPHistory();
  const { data: skillsData } = useSkillsRadar();

  // ── XP chart computations (derived at top level to respect Rules of Hooks) ──
  const CHART_SVG_W = 400;
  const CHART_SVG_H = 160;
  const CHART_PAD_L = 36;
  const CHART_PAD_R = 8;
  const CHART_PAD_T = 8;
  const CHART_PAD_B = 20;
  const CHART_PLOT_W = CHART_SVG_W - CHART_PAD_L - CHART_PAD_R;
  const CHART_PLOT_H = CHART_SVG_H - CHART_PAD_T - CHART_PAD_B;

  const RANK_COLORS: Record<string, string> = {
    Pioneer:   "#ccff00",
    Advocate:  "#ccff00",
    Vanguard:  "#38bdf8",
    Elite:     "#c084fc",
    Visionary: "#fbbf24",
  };

  const cumulativePoints = useMemo(() => {
    let running = 0;
    return xpHistory.map((ev) => {
      running += ev.amount;
      return { xp: running, created_at: ev.created_at, description: ev.description, amount: ev.amount };
    });
  }, [xpHistory]);

  const hasChartData = cumulativePoints.length > 0;
  const chartCurrentXP = hasChartData ? cumulativePoints[cumulativePoints.length - 1].xp : totalXP;
  const chartNextRankXP = RANKS.find(r => r.minXP > chartCurrentXP)?.minXP ?? chartCurrentXP;
  const chartMaxY = Math.max(chartNextRankXP, chartCurrentXP * 1.15, 500);

  const chartToSvgY = (xp: number) => CHART_PAD_T + CHART_PLOT_H - (xp / chartMaxY) * CHART_PLOT_H;
  const chartToSvgX = (i: number, total: number) =>
    CHART_PAD_L + (total <= 1 ? CHART_PLOT_W : (i / (total - 1)) * CHART_PLOT_W);

  const chartAllPoints = [
    { xp: 0 },
    ...cumulativePoints.map(p => ({ xp: p.xp })),
  ];
  const chartSvgCoords = chartAllPoints.map((pt, i) => ({
    x: chartToSvgX(i, chartAllPoints.length),
    y: chartToSvgY(pt.xp),
  }));
  const chartLinePoints = chartSvgCoords.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const chartFillPoints = chartLinePoints
    + ` ${(CHART_PAD_L + CHART_PLOT_W).toFixed(1)},${(CHART_PAD_T + CHART_PLOT_H).toFixed(1)}`
    + ` ${CHART_PAD_L.toFixed(1)},${(CHART_PAD_T + CHART_PLOT_H).toFixed(1)}`;
  const chartYTicks = [0, 0.25, 0.5, 0.75, 1].map(f => Math.round(f * chartMaxY));

  const chartXDates: Array<{ label: string; x: number }> = [];
  if (cumulativePoints.length >= 2) {
    const step = Math.max(1, Math.floor((cumulativePoints.length - 1) / 4));
    for (let i = 0; i < cumulativePoints.length; i += step) {
      const d = new Date(cumulativePoints[i].created_at);
      chartXDates.push({
        label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
        x: chartToSvgX(i + 1, chartAllPoints.length),
      });
    }
  }
  const chartVisibleRanks = RANKS.filter(r => r.minXP > 0 && r.minXP <= chartMaxY);
  const chartCurrentRankObj = [...RANKS].reverse().find(r => chartCurrentXP >= r.minXP) ?? RANKS[0];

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

              {/* Compact Global Rank badge */}
              <div className="mt-8 relative z-10 w-full">
                <div className="relative rounded-2xl border border-[#2a2a2a] bg-[#0d0d0d] p-5 flex flex-col items-center gap-1 overflow-hidden">
                  <div className="absolute inset-0 bg-primary/[0.04] blur-[40px] pointer-events-none" />
                  {/* Corner accents */}
                  <div className="absolute top-0 left-4 w-6 h-[1.5px] bg-primary/60" />
                  <div className="absolute top-0 right-4 w-6 h-[1.5px] bg-primary/60" />
                  <div className="absolute bottom-0 left-4 w-6 h-[1.5px] bg-primary/60" />
                  <div className="absolute bottom-0 right-4 w-6 h-[1.5px] bg-primary/60" />
                  <p className="text-[9px] font-label tracking-[0.3em] text-[#64748b] uppercase">Global Rank</p>
                  <p className="font-headline font-black text-4xl text-primary drop-shadow-[0_0_20px_rgba(204,255,0,0.55)] tabular-nums italic leading-none">#{globalRank}</p>
                  <p className="text-[9px] font-label tracking-widest text-[#64748b] uppercase mt-1">Among all students</p>
                </div>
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

            {/* XP Progression Chart — dynamic, real data */}
            <div className="bg-[#121212] border border-[#222222] rounded-[1.5rem] p-6 lg:p-8 relative overflow-hidden shadow-xl cursor-pointer group" onClick={() => setShowRankModal(true)}>
              <div className="absolute inset-0 bg-primary/[0.03] blur-[80px] pointer-events-none" />

              {/* Header */}
              <div className="relative z-10 flex items-center justify-between mb-1">
                <h3 className="font-headline font-bold text-sm tracking-widest uppercase text-white">XP Progression</h3>
                <span className="text-[10px] font-label tracking-widest text-[#64748b] uppercase group-hover:text-primary transition-colors">View rank ladder →</span>
              </div>
              <div className="flex justify-between items-center mb-4 relative z-10">
                <span className={`text-[10px] font-bold uppercase tracking-widest ${rankStyle.text}`}>{rankName}</span>
                <span className="text-[10px] font-bold text-[#64748b] uppercase tracking-widest">{nextRank ?? "MAX RANK"}</span>
              </div>

              {/* Chart Canvas */}
              <div className="relative z-10 w-full rounded-2xl border border-primary/10 bg-[#0a0a0a] overflow-visible group-hover:border-primary/25 transition-colors" style={{ height: "280px" }}>
                <svg
                  viewBox={`0 0 ${CHART_SVG_W} ${CHART_SVG_H}`}
                  className="w-full h-full overflow-visible"
                  preserveAspectRatio="none"
                >
                  <defs>
                    <linearGradient id="dynXpFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={RANK_COLORS[chartCurrentRankObj.name]} stopOpacity="0.25" />
                      <stop offset="100%" stopColor={RANK_COLORS[chartCurrentRankObj.name]} stopOpacity="0" />
                    </linearGradient>
                    <filter id="dotGlow" x="-50%" y="-50%" width="200%" height="200%">
                      <feGaussianBlur stdDeviation="2" result="blur" />
                      <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
                    </filter>
                  </defs>

                  {/* Horizontal grid lines */}
                  {chartYTicks.map(tick => (
                    <line key={tick} x1={CHART_PAD_L} y1={chartToSvgY(tick)} x2={CHART_SVG_W - CHART_PAD_R} y2={chartToSvgY(tick)}
                      stroke="#1e1e1e" strokeWidth="1" />
                  ))}

                  {/* Rank threshold lines */}
                  {chartVisibleRanks.map(rank => (
                    <g key={rank.name}>
                      <line x1={CHART_PAD_L} y1={chartToSvgY(rank.minXP)} x2={CHART_SVG_W - CHART_PAD_R} y2={chartToSvgY(rank.minXP)}
                        stroke={RANK_COLORS[rank.name]} strokeWidth="0.8" strokeDasharray="3,3" opacity="0.5" />
                      <text x={CHART_SVG_W - CHART_PAD_R - 2} y={chartToSvgY(rank.minXP) - 2}
                        textAnchor="end" fontSize="5" fill={RANK_COLORS[rank.name]} opacity="0.8" fontFamily="monospace">
                        {rank.name.toUpperCase()}
                      </text>
                    </g>
                  ))}

                  {/* Y-axis labels */}
                  {chartYTicks.map(tick => (
                    <text key={tick} x={CHART_PAD_L - 3} y={chartToSvgY(tick) + 2}
                      textAnchor="end" fontSize="5.5" fill="#444" fontFamily="monospace">
                      {tick >= 1000 ? `${(tick / 1000).toFixed(tick % 1000 === 0 ? 0 : 1)}k` : tick}
                    </text>
                  ))}

                  {/* X-axis date labels */}
                  {chartXDates.map((d, i) => (
                    <text key={i} x={d.x} y={CHART_SVG_H - 2}
                      textAnchor="middle" fontSize="5" fill="#444" fontFamily="monospace">
                      {d.label}
                    </text>
                  ))}

                  {hasChartData ? (
                    <>
                      {/* Fill area */}
                      <polygon points={chartFillPoints} fill="url(#dynXpFill)" />

                      {/* Line */}
                      <polyline
                        points={chartLinePoints}
                        fill="none"
                        stroke={RANK_COLORS[chartCurrentRankObj.name]}
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        filter="url(#neonGlow)"
                      />

                      {/* Event dots — one per XP earn, colored by rank tier */}
                      {cumulativePoints.map((pt, i) => {
                        const rankAtPoint = [...RANKS].reverse().find(r => pt.xp >= r.minXP) ?? RANKS[0];
                        const color = RANK_COLORS[rankAtPoint.name];
                        const x = chartToSvgX(i + 1, chartAllPoints.length);
                        const y = chartToSvgY(pt.xp);
                        return (
                          <g key={pt.created_at + i}>
                            <title>{pt.description ?? pt.amount + " XP"} — {new Date(pt.created_at).toLocaleDateString()}</title>
                            <circle cx={x} cy={y} r="4.5" fill={color} fillOpacity="0.15" filter="url(#dotGlow)" />
                            <circle cx={x} cy={y} r="2.5" fill={color} filter="url(#dotGlow)" />
                            <circle cx={x} cy={y} r="1"   fill="#000" />
                          </g>
                        );
                      })}

                      {/* Current position pulse dot */}
                      {chartSvgCoords.length > 0 && (() => {
                        const last = chartSvgCoords[chartSvgCoords.length - 1];
                        return (
                          <g>
                            <circle cx={last.x} cy={last.y} r="7" fill={RANK_COLORS[chartCurrentRankObj.name]} fillOpacity="0.12" filter="url(#dotGlow)" />
                            <circle cx={last.x} cy={last.y} r="4" fill={RANK_COLORS[chartCurrentRankObj.name]} filter="url(#dotGlow)" />
                            <circle cx={last.x} cy={last.y} r="1.8" fill="#000" />
                          </g>
                        );
                      })()}
                    </>
                  ) : (
                    <text x={CHART_SVG_W / 2} y={CHART_SVG_H / 2} textAnchor="middle" fontSize="8" fill="#444" fontFamily="monospace">
                      Complete tasks to start tracking XP
                    </text>
                  )}
                </svg>
              </div>

              {/* XP-to-next styled widget */}
              <div className="mt-5 relative z-10">
                {nextRank ? (
                  <div className="flex items-center gap-4">
                    {/* Left: label stack */}
                    <div className="flex-shrink-0 text-right">
                      <p className="text-[9px] font-label tracking-[0.25em] text-[#64748b] uppercase leading-none mb-0.5">Until</p>
                      <p className={`text-[11px] font-black uppercase tracking-widest leading-none ${rankStyle.text}`}>{nextRank}</p>
                    </div>

                    {/* Center: bar */}
                    <div className="flex-1 relative">
                      <div className="w-full bg-[#1a1a1a] rounded-full h-[6px] overflow-hidden border border-[#2a2a2a]">
                        <div
                          className="h-full rounded-full transition-all duration-700"
                          style={{
                            width: `${xpProgress}%`,
                            background: `linear-gradient(90deg, #ccff00cc, #ccff00)`,
                            boxShadow: "0 0 14px rgba(204,255,0,0.7)",
                          }}
                        />
                      </div>
                      {/* Tick at current position */}
                      <div
                        className="absolute -top-1 w-[2px] h-[8px] bg-primary rounded-full"
                        style={{ left: `${xpProgress}%`, transform: "translateX(-50%)" }}
                      />
                    </div>

                    {/* Right: XP count */}
                    <div className="flex-shrink-0 flex items-baseline gap-1">
                      <span className="font-headline font-black text-lg text-primary drop-shadow-[0_0_8px_rgba(204,255,0,0.6)] leading-none tabular-nums">
                        {xpToNext.toLocaleString()}
                      </span>
                      <span className="text-[9px] font-label tracking-widest text-[#64748b] uppercase">XP</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-center text-[10px] font-label font-bold tracking-widest text-primary uppercase drop-shadow-[0_0_8px_rgba(204,255,0,0.5)]">
                    ✦ MAX RANK REACHED ✦
                  </p>
                )}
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

            {/* Skills Radar Chart — geometrically correct pentagon */}
            <div className="bg-[#121212] border border-[#222222] rounded-[1.5rem] p-6 lg:p-8 flex-1 min-h-[300px] flex flex-col shadow-xl">
              <h3 className="font-headline font-bold text-sm tracking-widest uppercase text-white mb-1 border-b border-[#222] pb-4">Skills Radar</h3>
              <p className="text-[9px] text-[#64748b] font-label uppercase tracking-widest mt-3 mb-4">Based on tasks completed</p>

              {(() => {
                // ── Radar geometry constants ────────────────────────────────
                const CX = 165, CY = 160, R = 135;
                const scores = skillsData ?? Array.from({ length: 6 }).map((_, i) => ({ key: `EMPTY_${i}`, label: "-", score: 0 }));
                
                // Hexagon angles: start at top (-90°), step 60° clockwise
                const angles = scores.map((_, i) => (-90 + i * 60) * (Math.PI / 180));

                // Helper: get a point on the radar at a given fraction of R
                const pt = (angle: number, frac: number) => ({
                  x: CX + R * frac * Math.cos(angle),
                  y: CY + R * frac * Math.sin(angle),
                });

                // Concentric hexagon at fraction f
                const ring = (f: number) =>
                  angles.map(a => pt(a, f)).map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

                // Data polygon from skills radar scores (normalized so it expands dynamically)
                const maxScore = Math.max(...scores.map(s => s.score), 0.05);
                const anyData = scores.some(s => s.score > 0);
                
                // Minimum visible fraction so chart never collapses to a dot
                const dataPolygon = scores.map((s, i) => {
                  // Adjust shape to be larger by scaling relative to the max score (peaking at 90% of R)
                  const normalizedScore = anyData ? (s.score / maxScore) * 0.9 : 0;
                  const frac = Math.max(0.04, normalizedScore); 
                  return pt(angles[i], frac);
                });
                const dataPoints = dataPolygon.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

                return (
                  <div className="flex-1 flex items-center justify-center relative mt-2 mb-2 min-h-[280px]">
                    <svg viewBox="0 0 320 320" className="w-full h-full overflow-visible">
                      <defs>
                        <filter id="radarGlow" x="-30%" y="-30%" width="160%" height="160%">
                          <feGaussianBlur stdDeviation="3" result="blur" />
                          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
                        </filter>
                      </defs>

                      {/* Concentric rings */}
                      {[0.33, 0.66, 1].map(f => (
                        <polygon key={f} points={ring(f)}
                          fill="none" stroke="#1e1e1e" strokeWidth={f === 1 ? "1.2" : "0.8"} />
                      ))}

                      {/* Axis lines */}
                      {angles.map((a, i) => {
                        const outer = pt(a, 1);
                        return <line key={i} x1={CX} y1={CY} x2={outer.x} y2={outer.y} stroke="#1e1e1e" strokeWidth="0.8" />;
                      })}

                      {/* Data polygon */}
                      <polygon
                        points={dataPoints}
                        fill="rgba(204,255,0,0.1)"
                        stroke="#ccff00"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                        filter="url(#radarGlow)"
                      />

                      {/* Data vertex dots */}
                      {dataPolygon.map((p, i) => {
                        const active = scores[i].score > 0;
                        return (
                          <g key={i}>
                            <circle cx={p.x} cy={p.y} r="6" fill="#ccff00" fillOpacity={active ? "0.15" : "0.04"} filter="url(#radarGlow)" />
                            <circle cx={p.x} cy={p.y} r="3.2" fill={active ? "#ccff00" : "#333"} filter={active ? "url(#radarGlow)" : undefined} />
                            <circle cx={p.x} cy={p.y} r="1.2" fill="#000" />
                          </g>
                        );
                      })}

                      {/* Skill labels — on circumference outside R */}
                      {scores.map((skill, i) => {
                        const LABEL_R = R * 1.15;
                        const lx = CX + LABEL_R * Math.cos(angles[i]);
                        const ly = CY + LABEL_R * Math.sin(angles[i]);
                        const active = skill.score > 0;
                        const lines = skill.label.split("\n");
                        return (
                          <text
                            key={i}
                            x={lx}
                            y={ly}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fontSize="12.5"
                            fontWeight="600"
                            fontFamily="monospace"
                            letterSpacing="0.08em"
                            fill={active ? "#ccff00" : "#64748b"}
                            filter={active ? "url(#radarGlow)" : undefined}
                          >
                            {lines.map((line, li) => (
                              <tspan key={li} x={lx} dy={li === 0 ? (lines.length > 1 ? "-0.6em" : "0") : "1.3em"}>
                                {line.toUpperCase()}
                              </tspan>
                            ))}
                          </text>
                        );
                      })}
                    </svg>
                  </div>
                );
              })()}

              {/* Legend row */}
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
