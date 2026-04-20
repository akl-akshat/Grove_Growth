import React from "react";

export const RANKS = [
  { name: "Pioneer",   minXP: 0,     icon: "emoji_flags",     color: "text-slate-300",  border: "border-slate-500/40",  bg: "bg-slate-700/30",   glow: "" },
  { name: "Advocate",  minXP: 2000,  icon: "campaign",        color: "text-emerald-400", border: "border-emerald-500/40", bg: "bg-emerald-900/30", glow: "shadow-[0_0_16px_rgba(52,211,153,0.2)]" },
  { name: "Vanguard",  minXP: 5000,  icon: "shield",          color: "text-blue-400",   border: "border-blue-500/40",   bg: "bg-blue-900/30",    glow: "shadow-[0_0_16px_rgba(96,165,250,0.2)]" },
  { name: "Elite",     minXP: 15000, icon: "military_tech",   color: "text-purple-400", border: "border-purple-500/40", bg: "bg-purple-900/30",  glow: "shadow-[0_0_16px_rgba(192,132,252,0.2)]" },
  { name: "Visionary", minXP: 40000, icon: "flare",           color: "text-amber-400",  border: "border-amber-500/40",  bg: "bg-amber-900/30",   glow: "shadow-[0_0_16px_rgba(251,191,36,0.25)]" },
];

export const RANK_STYLES: Record<string, { text: string; border: string; bg: string }> = {
  Pioneer:   { text: "text-slate-300",  border: "border-slate-500/40",  bg: "bg-slate-700/30" },
  Advocate:  { text: "text-emerald-400", border: "border-emerald-500/40", bg: "bg-emerald-900/30" },
  Vanguard:  { text: "text-blue-400",   border: "border-blue-500/40",   bg: "bg-blue-900/30" },
  Elite:     { text: "text-purple-400", border: "border-purple-500/40", bg: "bg-purple-900/30" },
  Visionary: { text: "text-amber-400",  border: "border-amber-500/40",  bg: "bg-amber-900/30" },
};

export function RankLadderModal({ currentXP, currentRank, onClose }: { currentXP: number; currentRank: string; onClose: () => void }) {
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
