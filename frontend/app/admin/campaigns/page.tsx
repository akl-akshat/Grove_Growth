"use client";

import { useState } from "react";

const TASKS = [
  {
    id: 1,
    title: "Unboxing Reel (Instagram)",
    desc: "Record a high-quality unboxing video of the starter pack.",
    pts: 500,
    submission: { icon: "upload_file", label: "Video File" },
    deadline: "Jul 15, 2024",
    deadlineLabel: "12 Days Left",
    deadlineColor: "text-rose-400",
    capacity: { filled: 45, max: 50 },
    status: { label: "Active", cls: "bg-primary/10 text-primary border-primary/20" },
  },
  {
    id: 2,
    title: "Trustpilot Review Writing",
    desc: "Write an honest review about your experience.",
    pts: 250,
    submission: { icon: "link", label: "Public URL" },
    deadline: "Aug 20, 2024",
    deadlineLabel: "Open",
    deadlineColor: "text-slate-500",
    capacity: { filled: 12, max: 100 },
    status: { label: "Active", cls: "bg-primary/10 text-primary border-primary/20" },
  },
  {
    id: 3,
    title: "Sustainability Quiz",
    desc: "Complete the knowledge base quiz on brand values.",
    pts: 100,
    submission: { icon: "quiz", label: "In-App Form" },
    deadline: "Jul 01, 2024",
    deadlineLabel: "Finished",
    deadlineColor: "text-slate-500",
    capacity: { filled: 50, max: 50 },
    status: { label: "Closed", cls: "bg-white/5 text-slate-500 border-white/5" },
  },
  {
    id: 4,
    title: "Twitter Thread: Green Future",
    desc: "Create a 5-tweet thread about your sustainable habits.",
    pts: 400,
    submission: { icon: "link", label: "Post URL" },
    deadline: "Sep 15, 2024",
    deadlineLabel: "Upcoming",
    deadlineColor: "text-primary",
    capacity: { filled: 0, max: 150 },
    status: { label: "Draft", cls: "bg-orange-500/10 text-orange-500 border-orange-500/20" },
  },
];

export default function AdminCampaignsPage() {
  const [search, setSearch] = useState("");

  const filtered = TASKS.filter(
    (t) =>
      t.title.toLowerCase().includes(search.toLowerCase()) ||
      t.desc.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <main className="md:pl-64 min-h-screen">
      {/* Header */}
      <header className="p-8 lg:p-12">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div className="min-w-0">
            <h2 className="text-3xl lg:text-4xl font-extrabold text-white tracking-tight">Campaign Tasks</h2>
            <p className="text-slate-400 mt-1 text-lg">Manage tasks assigned to ambassadors under this campaign.</p>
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
              Create Task
            </button>
          </div>
        </div>

        {/* Campaign Summary Strip */}
        <div className="mt-8 p-6 bg-[#141414] border border-white/5 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6 overflow-hidden">
          <div className="flex items-center gap-4 lg:gap-6 min-w-0">
            <div className="h-12 w-12 flex-shrink-0 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
              <span className="material-symbols-outlined">rocket_launch</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-3">
                <h3 className="text-lg font-bold text-white truncate">Summer Referral Blast</h3>
                <span className="flex-shrink-0 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 text-[10px] font-bold uppercase tracking-wider border border-emerald-500/20">Active</span>
              </div>
              <p className="text-sm text-slate-400 truncate">EcoLife Essentials • Jun 01 - Aug 31</p>
            </div>
          </div>
          <div className="flex flex-col gap-2 w-full md:w-auto md:min-w-[300px]">
            <div className="flex justify-between text-xs font-bold uppercase tracking-widest">
              <span className="text-slate-500">Progress</span>
              <span className="text-primary">12 / 20 Tasks Completed</span>
            </div>
            <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden">
              <div className="h-full bg-primary rounded-full shadow-[0_0_15px_rgba(204,255,0,0.2)] transition-all" style={{ width: "60%" }} />
            </div>
          </div>
        </div>
      </header>

      {/* Task Table */}
      <section className="px-8 lg:px-12 pb-12 overflow-hidden">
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
                {filtered.map((task) => {
                  const pct = Math.round((task.capacity.filled / task.capacity.max) * 100);
                  return (
                    <tr key={task.id} className="group hover:bg-white/[0.03] transition-colors">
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
                            <div
                              className={`h-full rounded-full ${pct >= 100 ? "bg-slate-600" : pct >= 80 ? "bg-amber-500" : "bg-primary"}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-6">
                        <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase border whitespace-nowrap ${task.status.cls}`}>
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
          <p className="text-slate-500 text-sm font-medium">Showing {filtered.length} of 20 tasks</p>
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
