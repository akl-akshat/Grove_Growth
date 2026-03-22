"use client";

import { useState } from "react";
import Link from "next/link";

/* ─── MOCK DATA ── */
const COLLEGES = [
  { id: 1, name: "IIT Bombay", city: "Mumbai", ambassadors: 48, totalPts: 12400, topPerformer: "Arjun Mehta", activity: 92, status: "active", tasksCompleted: 186 },
  { id: 2, name: "BITS Pilani", city: "Pilani", ambassadors: 36, totalPts: 9200, topPerformer: "Ishaan Sharma", activity: 87, status: "active", tasksCompleted: 142 },
  { id: 3, name: "SRCC Delhi", city: "Delhi", ambassadors: 28, totalPts: 7800, topPerformer: "Priya Verma", activity: 74, status: "active", tasksCompleted: 98 },
  { id: 4, name: "IIT Delhi", city: "Delhi", ambassadors: 24, totalPts: 6400, topPerformer: "Karan Singh", activity: 71, status: "active", tasksCompleted: 84 },
  { id: 5, name: "DTU", city: "Delhi", ambassadors: 18, totalPts: 4200, topPerformer: "Ananya Verma", activity: 65, status: "active", tasksCompleted: 62 },
  { id: 6, name: "NIT Trichy", city: "Trichy", ambassadors: 12, totalPts: 2100, topPerformer: "Rahul Kumar", activity: 42, status: "inactive", tasksCompleted: 28 },
];

const TOP_PERFORMERS = [
  { rank: 1, name: "Arjun Mehta", college: "IIT Bombay", pts: "2,480", tasksCompleted: 24, status: "active" },
  { rank: 2, name: "Ishaan Sharma", college: "BITS Pilani", pts: "1,840", tasksCompleted: 18, status: "active" },
  { rank: 3, name: "Priya Verma", college: "SRCC Delhi", pts: "1,620", tasksCompleted: 15, status: "active" },
  { rank: 4, name: "Karan Singh", college: "IIT Delhi", pts: "1,440", tasksCompleted: 14, status: "active" },
  { rank: 5, name: "Ananya Verma", college: "DTU", pts: "1,280", tasksCompleted: 12, status: "active" },
];

export default function BrandFamilyPage() {
  const [search, setSearch] = useState("");

  const filtered = COLLEGES.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    c.city.toLowerCase().includes(search.toLowerCase())
  );

  const totalAmbassadors = COLLEGES.reduce((s, c) => s + c.ambassadors, 0);
  const avgPts = Math.round(COLLEGES.reduce((s, c) => s + c.totalPts, 0) / COLLEGES.length);
  const activeCount = COLLEGES.filter(c => c.status === "active").length;

  return (
    <main className="min-h-screen min-w-0">
      {/* ═══ HEADER ═══ */}
      <header className="p-8 lg:p-12">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div>
            <h2 className="text-3xl lg:text-4xl font-extrabold text-white tracking-tight">Brand Family</h2>
            <p className="text-slate-400 mt-1 text-lg">Monitor colleges and ambassador performance across institutions.</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative group">
              <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors">search</span>
              <input
                className="bg-[#141414] border border-white/5 text-sm rounded-xl pl-12 pr-6 py-3 w-full sm:w-64 focus:ring-1 focus:ring-primary focus:border-primary transition-all text-slate-200 placeholder:text-slate-500 outline-none"
                placeholder="Search colleges..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button className="flex items-center gap-2 bg-primary text-black px-6 py-3 rounded-xl font-bold hover:brightness-110 transition-all shadow-[0_0_15px_rgba(204,255,0,0.2)] whitespace-nowrap">
              <span className="material-symbols-outlined text-[20px]">add_circle</span>
              Add College
            </button>
          </div>
        </div>

        {/* ═══ SUMMARY STRIP ═══ */}
        <div className="mt-8 flex items-center gap-8 py-3 border-y border-[#222222]/50 overflow-x-auto hide-scrollbar">
          <div className="flex items-center gap-3 whitespace-nowrap">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
              <span className="material-symbols-outlined text-lg">school</span>
            </div>
            <div>
              <p className="text-xl font-headline font-extrabold">{activeCount}</p>
              <p className="font-label text-[0.6rem] text-slate-500 tracking-widest uppercase">Active Colleges</p>
            </div>
          </div>
          <div className="w-[1px] h-10 bg-[#222222]" />
          <div className="flex items-center gap-3 whitespace-nowrap">
            <div className="w-10 h-10 rounded-xl bg-[#1a1a1a] flex items-center justify-center text-slate-400 border border-[#222222]">
              <span className="material-symbols-outlined text-lg">group</span>
            </div>
            <div>
              <p className="text-xl font-headline font-extrabold">{totalAmbassadors}</p>
              <p className="font-label text-[0.6rem] text-slate-500 tracking-widest uppercase">Total Ambassadors</p>
            </div>
          </div>
          <div className="w-[1px] h-10 bg-[#222222]" />
          <div className="flex items-center gap-3 whitespace-nowrap">
            <div className="w-10 h-10 rounded-xl bg-[#1a1a1a] flex items-center justify-center text-slate-400 border border-[#222222]">
              <span className="material-symbols-outlined text-lg">trending_up</span>
            </div>
            <div>
              <p className="text-xl font-headline font-extrabold">{avgPts.toLocaleString()}</p>
              <p className="font-label text-[0.6rem] text-slate-500 tracking-widest uppercase">Avg Points / College</p>
            </div>
          </div>
        </div>
      </header>

      {/* ═══ COLLEGE CARDS GRID ═══ */}
      <section className="px-8 lg:px-12 pb-10">
        <h3 className="font-label text-xs tracking-[0.2em] text-slate-500 uppercase font-bold mb-5">Institutions</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(c => (
            <div key={c.id} className="group p-5 rounded-2xl bg-[#121212] border border-[#222222] hover:border-[#333333] transition-all duration-300">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-headline text-lg font-bold">{c.name}</h4>
                    <span className={`w-2 h-2 rounded-full ${c.status === "active" ? "bg-primary shadow-[0_0_6px_rgba(204,255,0,0.6)]" : "bg-slate-600"}`} />
                  </div>
                  <p className="text-sm text-slate-500">{c.city}</p>
                </div>
                <span className="material-symbols-outlined text-slate-600 group-hover:text-primary transition-colors">arrow_forward</span>
              </div>

              {/* Activity bar */}
              <div className="mb-4">
                <div className="flex justify-between text-[0.6rem] font-label text-slate-500 tracking-widest mb-1">
                  <span>ACTIVITY</span>
                  <span className="text-slate-300">{c.activity}%</span>
                </div>
                <div className="h-1.5 bg-[#1a1a1a] rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all ${c.activity >= 80 ? "bg-primary" : c.activity >= 50 ? "bg-amber-500" : "bg-slate-600"}`} style={{ width: `${c.activity}%` }} />
                </div>
              </div>

              {/* Stats row */}
              <div className="flex items-center justify-between text-xs border-t border-[#222222] pt-3">
                <div className="flex items-center gap-1 text-slate-400">
                  <span className="material-symbols-outlined text-[14px]">group</span>
                  <span className="font-label">{c.ambassadors}</span>
                </div>
                <div className="flex items-center gap-1 text-slate-400">
                  <span className="material-symbols-outlined text-[14px]">task_alt</span>
                  <span className="font-label">{c.tasksCompleted} tasks</span>
                </div>
                <div className="flex items-center gap-1 text-primary">
                  <span className="material-symbols-outlined text-[14px]">emoji_events</span>
                  <span className="font-label text-[0.65rem] truncate max-w-[80px]">{c.topPerformer}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ═══ TOP PERFORMERS TABLE ═══ */}
      <section className="px-8 lg:px-12 pb-12">
        <h3 className="font-label text-xs tracking-[0.2em] text-slate-500 uppercase font-bold mb-5">Top Performers Across Colleges</h3>
        <div className="bg-[#141414]/30 border border-white/5 rounded-2xl overflow-hidden backdrop-blur-sm">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/5 bg-white/[0.02]">
                <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500 w-16">Rank</th>
                <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500">Name</th>
                <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500">College</th>
                <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500">Points</th>
                <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500">Tasks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {TOP_PERFORMERS.map(p => (
                <tr key={p.rank} className="group hover:bg-white/[0.03] transition-colors">
                  <td className="px-6 py-5">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-headline font-black italic ${
                      p.rank === 1 ? "bg-primary/10 border border-primary/20 text-primary" : "bg-[#1a1a1a] border border-[#222222] text-slate-400"
                    }`}>
                      {p.rank}
                    </div>
                  </td>
                  <td className="px-6 py-5">
                    <span className="text-white font-bold group-hover:text-primary transition-colors">{p.name}</span>
                  </td>
                  <td className="px-6 py-5">
                    <span className="text-slate-400 text-sm font-label">{p.college}</span>
                  </td>
                  <td className="px-6 py-5">
                    <span className="text-primary font-bold">{p.pts} <span className="text-[0.6rem] text-slate-600 font-label">PTS</span></span>
                  </td>
                  <td className="px-6 py-5">
                    <span className="text-slate-300 font-label">{p.tasksCompleted}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
