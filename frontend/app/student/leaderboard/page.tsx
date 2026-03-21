import StudentSidebar from "@/components/navigation/StudentSidebar";

export const metadata = { title: "Leaderboard — Grove Growth" };

const PODIUM = [
  {
    rank: "02", name: "ARJUN_SHARMA", institution: "VANGUARD UNIVERSITY",
    pts: "8,420 PTS", borderColor: "border-slate-500/30", badgeBg: "bg-slate-500",
    badgeText: "2ND", order: "order-2 md:order-1", size: "w-28 h-28",
    cardBg: "bg-[#0c0c0c]", ptsStyle: "bg-slate-500/10 text-slate-300 border border-slate-500/20",
    rankOpacity: "text-slate-500", glow: "",
  },
  {
    rank: "01", name: "PRIYA_PATEL", institution: "METRO_TECH INSTITUTE",
    pts: "12,850 PTS", borderColor: "border-primary", badgeBg: "bg-primary",
    badgeText: "★", order: "order-1 md:order-2", size: "w-36 h-36",
    cardBg: "bg-[#222222]", ptsStyle: "bg-primary text-black",
    rankOpacity: "text-primary", glow: "border-2 border-primary shadow-[0_0_50px_rgba(204,255,0,0.15)] mb-4",
  },
  {
    rank: "03", name: "ROHAN_GUPTA", institution: "BEACON COLLEGE",
    pts: "7,110 PTS", borderColor: "border-[#cd7f32]/30", badgeBg: "bg-[#cd7f32]",
    badgeText: "3RD", order: "order-3", size: "w-28 h-28",
    cardBg: "bg-[#0c0c0c]", ptsStyle: "bg-[#cd7f32]/10 text-[#cd7f32] border border-[#cd7f32]/20",
    rankOpacity: "text-[#cd7f32]", glow: "",
  },
];

const NEARBY = [
  { rank: "39", name: "KABIR_MALHOTRA", pts: "1,380 PTS", you: false, ptsDiff: null },
  { rank: "40", name: "SANA_MIRZA", pts: "1,340 PTS", you: false, ptsDiff: null },
  { rank: "41", name: "ISHAN_REDDY", pts: "1,295 PTS", you: false, ptsDiff: "+45 PTS TO CLIMB" },
  { rank: "42", name: "PARSH_JAIN", pts: "1,250 PTS", you: true, ptsDiff: null },
  { rank: "43", name: "DIYA_KHANNA", pts: "1,210 PTS", you: false, ptsDiff: null },
  { rank: "44", name: "ARNAV_GUPTA", pts: "1,185 PTS", you: false, ptsDiff: null },
  { rank: "45", name: "RIYA_CHAWLA", pts: "1,150 PTS", you: false, ptsDiff: null },
];

const TABLE_ROWS = [
  { rank: "04", name: "VIKRAM_SINGH", institution: "VANGUARD UNIVERSITY", pts: "6,980 PTS" },
  { rank: "05", name: "MEERA_NAIR", institution: "HORIZON POLYTECH", pts: "6,520 PTS" },
  { rank: "06", name: "ADITYA_VARMA", institution: "BEACON COLLEGE", pts: "6,100 PTS" },
  { rank: "07", name: "SNEHA_RAO", institution: "SYNERGY ACADEMY", pts: "5,890 PTS" },
];

export default function LeaderboardPage() {
  return (
    <div className="min-h-screen bg-[#080808] text-[#f5f6f8] font-body">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" />
      <StudentSidebar activeIcon="leaderboard" />

      {/* Top Bar */}
      <header className="fixed top-0 left-20 right-0 z-40 bg-[#080808]/90 backdrop-blur-xl flex justify-between items-center px-8 h-20 border-b border-[#222222]/50">
        <div />
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3 bg-[#121212] px-4 py-1.5 rounded-full border border-[#222222]/30">
            <span className="text-[0.7rem] font-label font-bold text-[#94a3b8] tracking-[0.15em] uppercase">1,250 PTS</span>
            <div className="w-px h-3.5 bg-[#222222]/50" />
            <span className="text-[0.7rem] font-label font-bold text-primary tracking-[0.15em] uppercase">LVL 24</span>
          </div>
          <button className="p-2.5 rounded-lg hover:bg-[#121212] hover:text-primary transition-all">
            <span className="material-symbols-outlined">notifications</span>
          </button>
          <div className="w-10 h-10 rounded-full border-2 border-primary shadow-[0_0_10px_rgba(204,255,0,0.2)] bg-[#1a1a1a] flex items-center justify-center text-primary font-bold">
            P
          </div>
        </div>
      </header>

      <main className="lg:ml-20 pt-28 pb-20 px-8 max-w-7xl mx-auto">

        {/* ── HEADING + FILTER ── */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-8 mb-16">
          <div>
            <h1 className="font-headline text-6xl font-black tracking-tighter mb-4 leading-none" style={{ textShadow: "0 0 10px rgba(204,255,0,0.3)" }}>
              LEADERBOARD
            </h1>
            <p className="text-[#94a3b8] font-medium text-lg max-w-xl">Tracking the architectural pulse of our elite student community.</p>
          </div>
          <div className="flex items-center gap-5">
            <div className="bg-[#121212] rounded-full p-1.5 border border-[#222222]/50 flex shadow-inner">
              <button className="px-8 py-2.5 rounded-full text-[0.75rem] font-bold font-label tracking-widest bg-primary text-black shadow-lg shadow-primary/20">
                OVERALL POINTS
              </button>
              <button className="px-8 py-2.5 rounded-full text-[0.75rem] font-bold font-label tracking-widest text-[#94a3b8] hover:text-white transition-colors">
                CAMPAIGN-SPECIFIC
              </button>
            </div>
          </div>
        </section>

        {/* ── PODIUM ── */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-8 items-end mb-20">
          {PODIUM.map((p) => (
            <div
              key={p.rank}
              className={`${p.order} ${p.cardBg} rounded-3xl p-10 border ${p.glow || `border-[#222222]/30`} flex flex-col items-center justify-center text-center relative overflow-hidden group hover:scale-[1.02] transition-all`}
            >
              <div className={`absolute top-6 left-6 ${p.rankOpacity} font-black text-5xl opacity-10 italic`}>{p.rank}</div>
              <div className={`${p.size} rounded-full border-4 ${p.borderColor} p-1.5 mb-8 relative`}>
                <div className="w-full h-full rounded-full bg-[#222222] flex items-center justify-center">
                  <span className="material-symbols-outlined text-primary text-3xl">person</span>
                </div>
                <div className={`absolute -bottom-1 -right-1 ${p.badgeBg} ${p.rank === "01" ? "text-black w-10 h-10 border-4 border-[#222222]" : "text-white w-7 h-7 border-2 border-[#0c0c0c]"} rounded-full flex items-center justify-center shadow-lg`}>
                  <span className={`${p.rank === "01" ? "material-symbols-outlined text-xl" : "text-[10px] font-black italic"}`}>
                    {p.rank === "01" ? "star" : p.badgeText}
                  </span>
                </div>
              </div>
              <h3 className={`${p.rank === "01" ? "text-3xl font-black" : "text-2xl font-bold"} mb-1 italic tracking-tighter`}>{p.name}</h3>
              <p className="text-[#94a3b8] text-[0.65rem] mb-6 uppercase tracking-[0.2em] font-label font-bold">{p.institution}</p>
              <div className={`${p.ptsStyle} px-6 py-2 rounded-xl ${p.rank === "01" ? "px-10 py-3 text-xl" : "text-base"} font-black tracking-tight`}>
                {p.pts}
              </div>
            </div>
          ))}
        </section>

        {/* ── YOUR POSITION ── */}
        <section className="mb-24">
          <div className="flex items-center justify-center gap-3 mb-8">
            <span className="material-symbols-outlined text-primary text-xl">location_on</span>
            <h2 className="text-xs font-bold font-label tracking-[0.3em] uppercase text-[#94a3b8]">YOUR_CURRENT_STANCE</h2>
          </div>
          <div className="max-w-4xl mx-auto">
            <div className="bg-[#0c0c0c] rounded-3xl border border-[#222222]/30 overflow-hidden shadow-2xl">
              {NEARBY.map((row) => (
                row.you ? (
                  <div key={row.rank} className="flex items-center justify-between p-8 px-10 bg-primary/5 border-y border-primary/20 relative z-10 shadow-[0_0_20px_rgba(204,255,0,0.1)]">
                    <div className="flex items-center gap-8">
                      <span className="text-3xl font-black text-primary italic w-8 text-center drop-shadow-[0_0_8px_rgba(204,255,0,0.4)]">{row.rank}</span>
                      <div className="w-16 h-16 rounded-full border-2 border-primary p-1 shadow-lg shadow-primary/10 bg-[#1a1a1a] flex items-center justify-center">
                        <span className="material-symbols-outlined text-primary text-2xl">person</span>
                      </div>
                      <div>
                        <span className="text-xl font-black italic block tracking-tight">{row.name}</span>
                        <span className="text-[0.7rem] text-[#94a3b8] uppercase tracking-[0.2em] font-label font-bold">SYNERGY ACADEMY</span>
                      </div>
                    </div>
                    <div className="text-right flex flex-col items-end gap-2">
                      <span className="text-3xl font-black tracking-tighter block text-primary leading-none">{row.pts}</span>
                      <span className="text-[0.6rem] bg-primary text-black font-black px-3 py-1 rounded-md uppercase tracking-widest">CURRENT_RANK</span>
                    </div>
                  </div>
                ) : (
                  <div key={row.rank} className="flex items-center justify-between p-5 px-10 opacity-30 hover:opacity-50 transition-opacity bg-[#080808]/20">
                    <div className="flex items-center gap-8">
                      <span className="text-sm font-black font-label italic w-6 text-center">{row.rank}</span>
                      <div className="w-10 h-10 rounded-full border border-[#222222]/50 bg-[#1a1a1a] flex items-center justify-center">
                        <span className="material-symbols-outlined text-sm text-[#94a3b8]">person</span>
                      </div>
                      <span className="text-sm font-semibold tracking-tight">{row.name}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-bold">{row.pts}</span>
                      {row.ptsDiff && <p className="text-[0.6rem] text-primary font-label uppercase font-bold tracking-widest mt-0.5">{row.ptsDiff}</p>}
                    </div>
                  </div>
                )
              ))}
            </div>
          </div>
        </section>

        {/* ── GLOBAL DIRECTORY TABLE ── */}
        <section>
          <div className="flex items-center justify-between mb-10 border-b border-[#222222]/20 pb-6">
            <div className="flex items-center gap-4">
              <span className="material-symbols-outlined text-slate-500 text-2xl">format_list_numbered</span>
              <h2 className="text-sm font-bold font-label tracking-[0.25em] uppercase text-[#94a3b8]">GLOBAL_DIRECTORY</h2>
            </div>
            <button className="text-[0.7rem] font-black font-label tracking-[0.15em] text-[#94a3b8] hover:text-primary transition-all flex items-center gap-3 uppercase group">
              VIEW FULL DIRECTORY
              <span className="material-symbols-outlined text-sm group-hover:translate-x-1 transition-transform">arrow_forward</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#222222]/30">
                  <th className="py-6 px-6 text-[0.7rem] font-bold font-label tracking-[0.2em] text-slate-500 uppercase">Rank</th>
                  <th className="py-6 px-6 text-[0.7rem] font-bold font-label tracking-[0.2em] text-slate-500 uppercase">Student</th>
                  <th className="py-6 px-6 text-[0.7rem] font-bold font-label tracking-[0.2em] text-slate-500 uppercase hidden md:table-cell">Institution</th>
                  <th className="py-6 px-6 text-[0.7rem] font-bold font-label tracking-[0.2em] text-slate-500 uppercase text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222222]/10">
                {TABLE_ROWS.map((r) => (
                  <tr key={r.rank} className="group hover:bg-[#121212]/50 transition-all cursor-pointer h-24">
                    <td className="py-4 px-6">
                      <span className="text-2xl font-black italic text-slate-600 group-hover:text-primary transition-colors">{r.rank}</span>
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-5">
                        <div className="w-12 h-12 rounded-full bg-[#121212] border border-[#222222]/30 flex items-center justify-center">
                          <span className="material-symbols-outlined text-[#94a3b8]">person</span>
                        </div>
                        <span className="font-bold text-base tracking-tight group-hover:italic group-hover:text-primary transition-all">{r.name}</span>
                      </div>
                    </td>
                    <td className="py-4 px-6 hidden md:table-cell">
                      <span className="text-[0.65rem] text-[#94a3b8] uppercase tracking-[0.15em] font-label font-bold">{r.institution}</span>
                    </td>
                    <td className="py-4 px-6 text-right">
                      <span className="text-base font-black group-hover:text-primary transition-colors tracking-tight">{r.pts}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Pagination */}
          <div className="mt-12 flex justify-center">
            <div className="flex items-center gap-2">
              {["<", "1", "2", "3", "...", "12", ">"].map((p, i) => (
                <button key={i} className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold border transition-all ${p === "1" ? "bg-primary text-black shadow-lg shadow-primary/20 border-primary" : "border-[#222222]/30 text-slate-500 hover:text-primary hover:border-primary"}`}>
                  {p === "<" ? <span className="material-symbols-outlined text-base">chevron_left</span> : p === ">" ? <span className="material-symbols-outlined text-base">chevron_right</span> : p}
                </button>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
