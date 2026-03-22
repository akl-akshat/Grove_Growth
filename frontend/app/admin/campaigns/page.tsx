"use client";

import { useState } from "react";
import Link from "next/link";

/* ─── MOCK DATA ── */
const CAMPAIGNS = [
  { id: 1, name: "Summer Referral Blast", brand: "EcoLife Essentials", period: "Jun 01 - Aug 31", status: "active", ambassadors: 86, tasksTotal: 20, tasksCompleted: 12 },
  { id: 2, name: "Winter Fest Promotion", brand: "UrbanStyle Co", period: "Dec 01 - Dec 25", status: "active", ambassadors: 64, tasksTotal: 24, tasksCompleted: 18 },
  { id: 3, name: "Campus Ambassador V2", brand: "TechNova Labs", period: "Jan 15 - Feb 15", status: "draft", ambassadors: 0, tasksTotal: 8, tasksCompleted: 0 },
  { id: 4, name: "Neon Launch Viral", brand: "Neon Studios", period: "Nov 01 - Nov 07", status: "ended", ambassadors: 120, tasksTotal: 12, tasksCompleted: 12 },
];

const TASKS = [
  {
    id: 1, campaignId: 1, title: "Unboxing Reel (Instagram)", desc: "Record a high-quality unboxing video of the starter pack.",
    pts: 500, submission: { icon: "upload_file", label: "Video File" }, deadline: "Jul 15, 2024", deadlineLabel: "12 Days Left", deadlineColor: "text-rose-400",
    capacity: { filled: 45, max: 50 }, status: { label: "Active", key: "active" },
  },
  {
    id: 2, campaignId: 1, title: "Trustpilot Review Writing", desc: "Write an honest review about your experience.",
    pts: 250, submission: { icon: "link", label: "Public URL" }, deadline: "Aug 20, 2024", deadlineLabel: "Open", deadlineColor: "text-slate-500",
    capacity: { filled: 12, max: 100 }, status: { label: "Active", key: "active" },
  },
  {
    id: 3, campaignId: 4, title: "Sustainability Quiz", desc: "Complete the knowledge base quiz on brand values.",
    pts: 100, submission: { icon: "quiz", label: "In-App Form" }, deadline: "Jul 01, 2024", deadlineLabel: "Finished", deadlineColor: "text-slate-500",
    capacity: { filled: 50, max: 50 }, status: { label: "Closed", key: "ended" },
  },
  {
    id: 4, campaignId: 3, title: "Twitter Thread: Green Future", desc: "Create a 5-tweet thread about your sustainable habits.",
    pts: 400, submission: { icon: "link", label: "Post URL" }, deadline: "Sep 15, 2024", deadlineLabel: "Upcoming", deadlineColor: "text-primary",
    capacity: { filled: 0, max: 150 }, status: { label: "Draft", key: "draft" },
  },
];

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "draft", label: "Draft" },
  { key: "ended", label: "Ended" },
];

const STATUS_STYLES: Record<string, string> = {
  active: "bg-primary/10 text-primary border-primary/20",
  draft: "bg-orange-500/10 text-orange-500 border-orange-500/20",
  ended: "bg-white/5 text-slate-500 border-white/5",
};

const LEFT_BORDER_STYLES: Record<string, string> = {
  active: "border-l-primary",
  draft: "border-l-orange-500",
  ended: "border-l-slate-700",
};

export default function AdminCampaignsPage() {
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("all");

  const filteredCampaigns = CAMPAIGNS.filter(c =>
    activeTab === "all" || c.status === activeTab
  );

  const filteredTasks = TASKS.filter(t => {
    const matchesSearch = t.title.toLowerCase().includes(search.toLowerCase()) || t.desc.toLowerCase().includes(search.toLowerCase());
    const matchesTab = activeTab === "all" || t.status.key === activeTab;
    return matchesSearch && matchesTab;
  });

  return (
    <main className="min-h-screen min-w-0">
      {/* ═══ HEADER ═══ */}
      <header className="p-8 lg:p-12">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div className="min-w-0">
            <h2 className="text-3xl lg:text-4xl font-extrabold text-white tracking-tight">Campaigns</h2>
            <p className="text-slate-400 mt-1 text-lg">Manage campaigns and tasks assigned to ambassadors.</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative group">
              <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors">search</span>
              <input
                className="bg-[#141414] border border-white/5 text-sm rounded-xl pl-12 pr-6 py-3 w-full sm:w-64 focus:ring-1 focus:ring-primary focus:border-primary transition-all text-slate-200 placeholder:text-slate-500 outline-none"
                placeholder="Search tasks..."
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button className="flex items-center gap-2 bg-primary text-black px-6 py-3 rounded-xl font-bold hover:brightness-110 transition-all shadow-[0_0_15px_rgba(204,255,0,0.2)] whitespace-nowrap">
              <span className="material-symbols-outlined text-[20px]">add_circle</span>
              Create Campaign
            </button>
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
                  {CAMPAIGNS.filter(c => c.status === tab.key).length}
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      {/* ═══ CAMPAIGN OVERVIEW CARDS ═══ */}
      <section className="px-8 lg:px-12 pb-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredCampaigns.map(c => {
            const pct = c.tasksTotal > 0 ? Math.round((c.tasksCompleted / c.tasksTotal) * 100) : 0;
            return (
              <div
                key={c.id}
                className={`group p-5 rounded-2xl border border-[#222222] bg-[#121212] hover:border-[#333333] transition-all duration-300 border-l-4 ${LEFT_BORDER_STYLES[c.status] || "border-l-[#222222]"}`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-headline text-lg font-bold truncate">{c.name}</h3>
                      <span className={`flex-shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${STATUS_STYLES[c.status]}`}>
                        {c.status}
                      </span>
                    </div>
                    <p className="text-sm text-slate-500 mt-0.5">{c.brand} • {c.period}</p>
                  </div>
                  <Link href={`/admin/campaigns`} className="material-symbols-outlined text-slate-600 group-hover:text-primary transition-colors">
                    arrow_forward
                  </Link>
                </div>

                <div className="flex items-center gap-6 mt-4">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-sm text-slate-500">group</span>
                    <span className="text-xs text-slate-400 font-label">{c.ambassadors} ambassadors</span>
                  </div>
                  <div className="flex-1 flex items-center gap-3">
                    <div className="flex-1 h-1.5 bg-[#1a1a1a] rounded-full overflow-hidden">
                      <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="font-label text-[0.6rem] text-slate-400 tracking-widest whitespace-nowrap">{c.tasksCompleted}/{c.tasksTotal}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ═══ TASK TABLE ═══ */}
      <section className="px-8 lg:px-12 pb-12 overflow-hidden">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-label text-xs tracking-[0.2em] text-slate-500 uppercase font-bold">All Tasks</h3>
          <span className="font-label text-[0.6rem] text-slate-600 tracking-widest">{filteredTasks.length} RESULTS</span>
        </div>
        <div className="bg-[#141414]/30 border border-white/5 rounded-2xl overflow-hidden backdrop-blur-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="border-b border-white/5 bg-white/[0.02]">
                  <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500">Task Title</th>
                  <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500">Points</th>
                  <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500">Submission</th>
                  <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500">Deadline</th>
                  <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500">Capacity</th>
                  <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500">Status</th>
                  <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredTasks.map((task) => {
                  const pct = Math.round((task.capacity.filled / task.capacity.max) * 100);
                  return (
                    <tr key={task.id} className={`group hover:bg-white/[0.03] transition-colors border-l-4 ${LEFT_BORDER_STYLES[task.status.key] || "border-l-transparent"}`}>
                      <td className="px-6 py-6">
                        <div className="flex flex-col min-w-[200px]">
                          <span className="text-white font-bold text-base group-hover:text-primary transition-colors truncate">{task.title}</span>
                          <span className="text-slate-500 text-sm font-medium max-w-xs truncate">{task.desc}</span>
                        </div>
                      </td>
                      <td className="px-6 py-6">
                        <div className="flex items-center gap-2 text-primary whitespace-nowrap">
                          <span className="material-symbols-outlined text-[18px]">workspace_premium</span>
                          <span className="font-bold">{task.pts} XP</span>
                        </div>
                      </td>
                      <td className="px-6 py-6">
                        <div className="flex items-center gap-2 text-slate-300 whitespace-nowrap">
                          <span className="material-symbols-outlined text-[18px]">{task.submission.icon}</span>
                          <span className="text-sm">{task.submission.label}</span>
                        </div>
                      </td>
                      <td className="px-6 py-6">
                        <div className="flex flex-col whitespace-nowrap">
                          <span className="text-slate-200 text-sm">{task.deadline}</span>
                          <span className={`text-[10px] font-bold uppercase ${task.deadlineColor}`}>{task.deadlineLabel}</span>
                        </div>
                      </td>
                      <td className="px-6 py-6">
                        <div className="flex flex-col gap-1 w-24">
                          <div className="flex justify-between text-[10px] font-bold">
                            <span className="text-slate-400">{task.capacity.filled}/{task.capacity.max}</span>
                          </div>
                          <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden">
                            <div className={`h-full rounded-full ${pct >= 100 ? "bg-slate-600" : pct >= 80 ? "bg-amber-500" : "bg-primary"}`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-6">
                        <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase border whitespace-nowrap ${STATUS_STYLES[task.status.key]}`}>
                          {task.status.label}
                        </span>
                      </td>
                      <td className="px-6 py-6 text-right">
                        <button className="p-2 hover:bg-white/10 rounded-lg text-slate-400 transition-colors">
                          <span className="material-symbols-outlined">more_vert</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pagination */}
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-slate-500 text-sm font-medium">Showing {filteredTasks.length} of 20 tasks</p>
          <div className="flex gap-2">
            <button className="w-10 h-10 flex items-center justify-center rounded-xl bg-[#141414] border border-white/5 text-slate-400 hover:text-white hover:bg-white/5 transition-all">
              <span className="material-symbols-outlined">chevron_left</span>
            </button>
            <button className="w-10 h-10 flex items-center justify-center rounded-xl bg-primary text-black font-bold">1</button>
            <button className="w-10 h-10 flex items-center justify-center rounded-xl bg-[#141414] border border-white/5 text-slate-400 hover:text-white hover:bg-white/5 transition-all">2</button>
            <button className="w-10 h-10 flex items-center justify-center rounded-xl bg-[#141414] border border-white/5 text-slate-400 hover:text-white hover:bg-white/5 transition-all">3</button>
            <button className="w-10 h-10 flex items-center justify-center rounded-xl bg-[#141414] border border-white/5 text-slate-400 hover:text-white hover:bg-white/5 transition-all">
              <span className="material-symbols-outlined">chevron_right</span>
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
