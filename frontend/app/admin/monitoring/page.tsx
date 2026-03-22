"use client";

import { useState } from "react";

/* ─── MOCK DATA ── */
const SUBMISSIONS = [
  { id: 1, student: "Arjun Mehta", college: "IIT Bombay", task: "Unboxing Reel", campaign: "Summer Referral Blast", type: "upload_file", time: "2 min ago", status: "pending" },
  { id: 2, student: "Ananya Verma", college: "DTU", task: "Trustpilot Review", campaign: "Summer Referral Blast", type: "link", time: "18 min ago", status: "pending" },
  { id: 3, student: "Karan Singh", college: "BITS Goa", task: "Campus Poster Design", campaign: "Winter Fest Promotion", type: "upload_file", time: "45 min ago", status: "pending" },
  { id: 4, student: "Priya Verma", college: "SRCC Delhi", task: "Social Media Story", campaign: "Summer Referral Blast", type: "upload_file", time: "1 hour ago", status: "pending" },
  { id: 5, student: "Rahul Sharma", college: "IIT Delhi", task: "Blog Post", campaign: "Campus Ambassador V2", type: "link", time: "2 hours ago", status: "approved" },
  { id: 6, student: "Sara Khan", college: "NIT Trichy", task: "Referral Milestone", campaign: "Summer Referral Blast", type: "link", time: "3 hours ago", status: "approved" },
  { id: 7, student: "Vikram Das", college: "BITS Pilani", task: "Event Photography", campaign: "Winter Fest Promotion", type: "upload_file", time: "4 hours ago", status: "rejected" },
];

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-500/10 text-amber-500 border-amber-500/20",
  approved: "bg-primary/10 text-primary border-primary/20",
  rejected: "bg-[#d53d18]/10 text-[#d53d18] border-[#d53d18]/20",
};

export default function AdminMonitoringPage() {
  const [activeTab, setActiveTab] = useState("all");
  const [search, setSearch] = useState("");

  const filtered = SUBMISSIONS.filter(s => {
    const matchesTab = activeTab === "all" || s.status === activeTab;
    const matchesSearch = s.student.toLowerCase().includes(search.toLowerCase()) ||
                         s.task.toLowerCase().includes(search.toLowerCase()) ||
                         s.college.toLowerCase().includes(search.toLowerCase());
    return matchesTab && matchesSearch;
  });

  const pendingCount = SUBMISSIONS.filter(s => s.status === "pending").length;

  return (
    <main className="min-h-screen min-w-0">
      {/* ═══ HEADER ═══ */}
      <header className="p-8 lg:p-12 pb-0">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-3xl lg:text-4xl font-extrabold text-white tracking-tight">Monitoring</h2>
              {pendingCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-500 text-[10px] font-black border border-amber-500/20">{pendingCount} pending</span>
              )}
            </div>
            <p className="text-slate-400 mt-1 text-lg">Review and verify ambassador submissions across campaigns.</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative group">
              <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors">search</span>
              <input
                className="bg-[#141414] border border-white/5 text-sm rounded-xl pl-12 pr-6 py-3 w-full sm:w-64 focus:ring-1 focus:ring-primary focus:border-primary transition-all text-slate-200 placeholder:text-slate-500 outline-none"
                placeholder="Search submissions..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* ═══ STATUS TABS ═══ */}
        <div className="mt-8 flex items-center gap-1 border-b border-[#222222]">
          {STATUS_TABS.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`font-label text-xs tracking-widest uppercase px-5 py-3 border-b-2 transition-all ${
                activeTab === tab.key
                  ? "text-primary border-primary font-bold"
                  : "text-slate-500 border-transparent hover:text-white hover:border-[#333333]"
              }`}
            >
              {tab.label}
              {tab.key !== "all" && (
                <span className="ml-2 text-[0.6rem] text-slate-600">
                  {SUBMISSIONS.filter(s => s.status === tab.key).length}
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      {/* ═══ SUBMISSIONS LIST ═══ */}
      <section className="p-8 lg:px-12">
        <div className="space-y-3">
          {filtered.map(s => (
            <div
              key={s.id}
              className={`group flex items-center justify-between p-5 rounded-2xl border transition-all duration-300 border-l-4 ${
                s.status === "pending"
                  ? "border-[#222222] bg-[#121212] hover:border-[#333333] border-l-amber-500"
                  : s.status === "approved"
                  ? "border-[#222222] bg-[#121212] hover:border-[#333333] border-l-primary"
                  : "border-[#222222] bg-[#121212] hover:border-[#333333] border-l-[#d53d18]"
              }`}
            >
              <div className="flex items-center gap-4 flex-1 min-w-0">
                {/* Type icon */}
                <div className="w-10 h-10 rounded-xl bg-[#1a1a1a] border border-[#222222] flex items-center justify-center flex-shrink-0">
                  <span className="material-symbols-outlined text-slate-400">{s.type}</span>
                </div>

                {/* Content */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-3 flex-wrap">
                    <h4 className="font-bold text-sm text-white group-hover:text-primary transition-colors">{s.student}</h4>
                    <span className="font-label text-[0.6rem] text-slate-600 tracking-widest uppercase">{s.college}</span>
                  </div>
                  <p className="text-sm text-slate-500 mt-0.5 truncate">
                    <span className="text-slate-300">{s.task}</span> • {s.campaign}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 flex-shrink-0">
                <span className="font-label text-[0.6rem] text-slate-600 tracking-widest hidden sm:block">{s.time}</span>

                {/* Status pill */}
                <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase border whitespace-nowrap ${STATUS_STYLES[s.status]}`}>
                  {s.status}
                </span>

                {/* Actions for pending */}
                {s.status === "pending" && (
                  <div className="flex items-center gap-2">
                    <button className="w-8 h-8 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary flex items-center justify-center transition-colors" title="Approve">
                      <span className="material-symbols-outlined text-[18px]">check</span>
                    </button>
                    <button className="w-8 h-8 rounded-lg bg-[#1a1a1a] hover:bg-[#222222] text-slate-400 flex items-center justify-center transition-colors" title="Reject">
                      <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {filtered.length === 0 && (
          <div className="text-center py-20">
            <span className="material-symbols-outlined text-4xl text-slate-700 mb-3 block">fact_check</span>
            <p className="text-slate-500 font-label text-sm tracking-widest">No submissions in this category</p>
          </div>
        )}

        {/* Pagination placeholder */}
        <div className="mt-8 flex items-center justify-between">
          <p className="text-slate-500 text-sm font-medium">Showing {filtered.length} submissions</p>
          <div className="flex gap-2">
            <button className="w-10 h-10 flex items-center justify-center rounded-xl bg-[#141414] border border-white/5 text-slate-400 hover:text-white hover:bg-white/5 transition-all">
              <span className="material-symbols-outlined">chevron_left</span>
            </button>
            <button className="w-10 h-10 flex items-center justify-center rounded-xl bg-primary text-black font-bold">1</button>
            <button className="w-10 h-10 flex items-center justify-center rounded-xl bg-[#141414] border border-white/5 text-slate-400 hover:text-white hover:bg-white/5 transition-all">
              <span className="material-symbols-outlined">chevron_right</span>
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
