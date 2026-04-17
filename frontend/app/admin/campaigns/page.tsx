"use client";

import { useState } from "react";
import Link from "next/link";
import { useCampaigns, useTasks } from "@/hooks/useSupabase";
import type { Campaign, Task } from "@/types/api";

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "ACTIVE", label: "Active" },
  { key: "DRAFT", label: "Draft" },
  { key: "ENDED", label: "Ended" },
];

const STATUS_STYLES: Record<string, string> = {
  ACTIVE: "bg-primary/10 text-primary border-primary/20",
  DRAFT: "bg-orange-500/10 text-orange-500 border-orange-500/20",
  ENDED: "bg-white/5 text-slate-500 border-white/5",
};

const LEFT_BORDER: Record<string, string> = {
  ACTIVE: "border-l-primary",
  DRAFT: "border-l-orange-500",
  ENDED: "border-l-slate-700",
};

const SUB_ICONS: Record<string, string> = {
  FILE: "upload_file",
  URL: "link",
  FORM: "quiz",
};

export default function AdminCampaignsPage() {
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("all");

  const { data: campaigns, isLoading: cLoading } = useCampaigns(activeTab === "all" ? undefined : activeTab);
  const { data: tasks, isLoading: tLoading } = useTasks();

  const filteredTasks = (tasks ?? []).filter((t: Task) => {
    const matchSearch =
      !search ||
      t.title.toLowerCase().includes(search.toLowerCase()) ||
      (t.description ?? "").toLowerCase().includes(search.toLowerCase());
    const matchTab = activeTab === "all" || t.status === activeTab;
    return matchSearch && matchTab;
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
            <Link
              href="/admin/campaigns/new"
              className="flex items-center gap-2 bg-primary text-black px-6 py-3 rounded-xl font-bold hover:brightness-110 transition-all shadow-[0_0_15px_rgba(204,255,0,0.2)] whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[20px]">add_circle</span>
              Create Campaign
            </Link>
          </div>
        </div>

        {/* ═══ STATUS TABS ═══ */}
        <div className="mt-8 flex items-center gap-1 border-b border-[#222222]">
          {STATUS_TABS.map((tab) => (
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
                  {(campaigns ?? []).filter((c: Campaign) => c.status === tab.key).length}
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      {/* ═══ LOADING ═══ */}
      {(cLoading || tLoading) && (
        <div className="flex items-center justify-center py-16">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {/* ═══ CAMPAIGN OVERVIEW CARDS ═══ */}
      {campaigns && campaigns.length > 0 && (
        <section className="px-8 lg:px-12 pb-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {campaigns.map((c: Campaign) => {
              const taskCount = (tasks ?? []).filter((t: Task) => t.campaign_id === c.id).length;
              return (
                <div
                  key={c.id}
                  className={`group p-5 rounded-2xl border border-[#222222] bg-[#121212] hover:border-[#333333] transition-all duration-300 border-l-4 ${LEFT_BORDER[c.status] || "border-l-[#222222]"} block`}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Link href={`/admin/campaigns/${c.id}`} className="hover:text-primary transition-colors">
                          <h3 className="font-headline text-lg font-bold truncate">{c.title}</h3>
                        </Link>
                        <span className={`flex-shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${STATUS_STYLES[c.status] ?? STATUS_STYLES.DRAFT}`}>
                          {c.status}
                        </span>
                      </div>
                      <p className="text-sm text-slate-500 mt-0.5">{c.brand_name ?? ""}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-4">
                    <Link href={`/admin/campaigns/${c.id}`} className="flex items-center gap-2 hover:text-primary transition-colors">
                      <span className="material-symbols-outlined text-sm text-slate-500">task</span>
                      <span className="text-xs text-slate-400 font-label">{taskCount} tasks</span>
                    </Link>
                    <div className="flex items-center gap-3">
                      <Link
                        href={`/admin/campaigns/${c.id}/edit`}
                        className="px-3 py-1.5 rounded-lg border border-[#222] text-xs font-bold text-slate-400 hover:text-primary hover:border-primary/50 transition-colors flex items-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-[14px]">edit</span>
                        Edit
                      </Link>
                      <Link
                        href={`/admin/campaigns/${c.id}`}
                        className="material-symbols-outlined text-slate-600 hover:text-primary transition-colors"
                      >
                        arrow_forward
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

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
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredTasks.map((task: Task) => {
                  const enrolled = task.enrollment_count ?? 0;
                  const maxCap = task.max_capacity;
                  const pct = maxCap ? Math.round((enrolled / maxCap) * 100) : 0;
                  return (
                    <tr key={task.id} className={`group hover:bg-white/[0.03] transition-colors border-l-4 ${LEFT_BORDER[task.status] || "border-l-transparent"}`}>
                      <td className="px-6 py-6">
                        <div className="flex flex-col min-w-[200px]">
                          <span className="text-white font-bold text-base group-hover:text-primary transition-colors truncate">{task.title}</span>
                          <span className="text-slate-500 text-sm truncate max-w-xs">{task.campaign?.title ?? ""}</span>
                        </div>
                      </td>
                      <td className="px-6 py-6">
                        <div className="flex items-center gap-2 text-primary whitespace-nowrap">
                          <span className="material-symbols-outlined text-[18px]">workspace_premium</span>
                          <span className="font-bold">{task.points_reward} PTS + XP</span>
                        </div>
                      </td>
                      <td className="px-6 py-6">
                        <div className="flex items-center gap-2 text-slate-300 whitespace-nowrap">
                          <span className="material-symbols-outlined text-[18px]">{SUB_ICONS[task.submission_type] ?? "help"}</span>
                          <span className="text-sm">{task.submission_type}</span>
                        </div>
                      </td>
                      <td className="px-6 py-6">
                        <span className="text-slate-200 text-sm whitespace-nowrap">
                          {task.deadline ? new Date(task.deadline).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "No deadline"}
                        </span>
                      </td>
                      <td className="px-6 py-6">
                        <div className="flex flex-col gap-1 w-24">
                          <span className="text-[10px] font-bold text-slate-400">
                            {maxCap ? `${enrolled}/${maxCap}` : "∞"}
                          </span>
                          {maxCap && (
                            <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden">
                              <div className={`h-full rounded-full ${pct >= 100 ? "bg-slate-600" : pct >= 80 ? "bg-amber-500" : "bg-primary"}`} style={{ width: `${Math.min(pct, 100)}%` }} />
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-6">
                        <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase border whitespace-nowrap ${STATUS_STYLES[task.status] ?? STATUS_STYLES.DRAFT}`}>
                          {task.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </main>
  );
}
